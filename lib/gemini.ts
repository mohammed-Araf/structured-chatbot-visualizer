import type { FallbackReason, KeyAttempt, ModelId } from './types';

/**
 * Minimal server-side client for the Google Gemini API (Generative Language
 * REST API v1beta). API keys never leave the server.
 *
 * Multiple keys from different Google accounts / projects are supported:
 * set GEMINI_API_KEYS to a comma-separated list (GEMINI_API_KEY still works
 * for a single key). Keys are tried in order; ANY failure on one key (quota,
 * rate limit, invalid key, overloaded, timeout, network, model error) moves
 * on to the next key. If every key fails, the per-key results are reported
 * back to the UI so the chat box can show exactly what happened.
 */

export function getModelNames(): { flash: string; pro: string } {
  // Defaults are models that Google's FREE tier lets a project test today:
  //   Flash lane: gemini-3.5-flash-lite (15 RPM / 500 RPD, fast)
  //   Pro lane:   gemini-4-hydrogen     (5 RPM / 20 RPD, frontier model)
  // (gemini-2.5-* now return 404 for new keys, and gemini-pro-latest has ZERO
  // free-tier quota — set GEMINI_PRO_MODEL=gemini-pro-latest once billing is on.)
  return {
    flash: process.env.GEMINI_FLASH_MODEL?.trim() || 'gemini-3.5-flash-lite',
    pro: process.env.GEMINI_PRO_MODEL?.trim() || 'gemini-4-hydrogen',
  };
}

/**
 * Optional fallback model for the Pro lane. The frontier model (gemini-4-hydrogen
 * on the free tier) is great when it responds quickly, but its free-tier latency
 * swings from ~4 s to 55 s+. If it errors, is overloaded or misses the primary
 * timeout, the Pro lane transparently falls back to this fast model and the UI
 * shows the exact model that actually answered.
 *   unset            → default 'gemini-3.5-flash-lite'
 *   off | none | ""  → no fallback model (primary only + key loop)
 */
export function getProFallbackModel(): string | null {
  const raw = process.env.GEMINI_PRO_FALLBACK_MODEL;
  if (raw === undefined) return 'gemini-3.5-flash-lite';
  const v = raw.trim();
  if (!v || ['off', 'none', 'false'].includes(v.toLowerCase())) return null;
  return v;
}

function envMs(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 500 ? Math.floor(n) : fallback;
}

/**
 * Thinking level for the generation call. Gemini 4 Hydrogen thinks before it
 * answers (thinking tokens are billed as output) and on its default level a
 * complex answer can take 15–45 s. "low" keeps the Pro lane interactive
 * (typically 3–10 s) while still allowing a few hundred thinking tokens.
 * Set GEMINI_THINKING_LEVEL=default to omit the parameter (slowest), or
 * low | medium | high. Note: older "thinkingBudget" is rejected by the
 * flash-lite models, so we use thinkingLevel for both lanes.
 */
function thinkingConfig(): Record<string, unknown> | null {
  const raw = (process.env.GEMINI_THINKING_LEVEL ?? 'low').trim().toLowerCase();
  if (raw === 'default' || raw === 'off' || raw === 'none') return null;
  if (raw === 'low' || raw === 'medium' || raw === 'high') return { thinkingLevel: raw };
  return { thinkingLevel: 'low' };
}

/**
 * Ordered, de-duplicated pool of API keys. `GEMINI_API_KEYS` (comma / newline /
 * semicolon separated, for keys from different accounts) comes first, then the
 * legacy single `GEMINI_API_KEY` if it is different.
 */
export function getApiKeys(): string[] {
  const keys: string[] = [];
  const add = (raw: string | undefined) => {
    const k = raw?.trim();
    if (k && !keys.includes(k)) keys.push(k);
  };
  for (const part of (process.env.GEMINI_API_KEYS ?? '').split(/[,\n;]+/)) add(part);
  add(process.env.GEMINI_API_KEY);
  return keys;
}

export function getApiKeyCount(): number {
  return getApiKeys().length;
}

export function isKeyConfigured(): boolean {
  return getApiKeys().length > 0;
}

export type GeminiResult =
  | {
      ok: true;
      text: string;
      inputTokens: number;
      outputTokens: number;
      model: string;
      httpStatus: number;
      /** 1-based index of the key that succeeded */
      keyIndex: number;
      keyCount: number;
      /** Failed attempts (key + model) before this success (empty if the first attempt worked) */
      attempts: KeyAttempt[];
      /** Set when the Pro lane's primary model failed and a fallback model answered instead */
      fallbackFrom?: string;
    }
  | {
      ok: false;
      reason: FallbackReason;
      detail: string;
      httpStatus?: number;
      keyCount: number;
      /** One entry per key tried (all of them when every key fails) */
      attempts: KeyAttempt[];
    };

type SingleKeyResult =
  | { ok: true; text: string; inputTokens: number; outputTokens: number; model: string; httpStatus: number }
  | { ok: false; reason: FallbackReason; detail: string; httpStatus?: number };

export { FALLBACK_LABEL } from './router';

/** Keep upstream error text short and single-line for the UI and audit log. */
function compactDetail(text: string, max = 240): string {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  if (oneLine.length <= max) return oneLine;
  return `${oneLine.slice(0, max - 1)}…`;
}

async function callSingleKey(
  key: string,
  opts: { modelName: string; system: string; user: string; timeoutMs: number },
): Promise<SingleKeyResult> {
  const modelName = opts.modelName;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), opts.timeoutMs);
  const thinking = thinkingConfig();
  const generationConfig: Record<string, unknown> = {
    temperature: 0.3,
    // Enough room for thinking tokens + the answer on reasoning models.
    maxOutputTokens: 4096,
    topP: 0.9,
  };
  if (thinking) generationConfig.thinkingConfig = thinking;

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: opts.system }] },
        contents: [{ role: 'user', parts: [{ text: opts.user }] }],
        generationConfig,
      }),
      signal: controller.signal,
      cache: 'no-store',
    });
  } catch (err) {
    clearTimeout(timeout);
    const isAbort = err instanceof DOMException && err.name === 'AbortError';
    return isAbort
      ? { ok: false, reason: 'timeout', detail: `No response from Gemini within ${Math.round(opts.timeoutMs / 1000)}s.` }
      : { ok: false, reason: 'network_error', detail: `Network error contacting Gemini: ${err instanceof Error ? err.message : String(err)}` };
  }
  clearTimeout(timeout);

  if (!res.ok) {
    let bodyText = '';
    try {
      bodyText = await res.text();
    } catch {
      bodyText = '';
    }
    let apiMessage = '';
    let apiStatus = '';
    try {
      const parsed = JSON.parse(bodyText);
      apiMessage = parsed?.error?.message ?? '';
      apiStatus = parsed?.error?.status ?? '';
    } catch {
      apiMessage = bodyText.slice(0, 200);
    }
    const combined = `${apiStatus} ${apiMessage}`.toLowerCase();
    const prefix = `Gemini HTTP ${res.status}${apiStatus ? ` ${apiStatus}` : ''}: `;
    const msg = compactDetail(apiMessage);

    if (res.status === 429 || combined.includes('resource_exhausted')) {
      // 429 covers both per-minute rate limits and exhausted quota/billing.
      const quotaLike = /quota|billing|plan|daily|exceeded your current quota/.test(combined);
      return {
        ok: false,
        reason: quotaLike ? 'quota_exceeded' : 'rate_limited',
        detail: `${prefix}${msg || 'rate limit or quota exceeded'}`,
        httpStatus: res.status,
      };
    }
    if (res.status === 401 || res.status === 403 || combined.includes('api_key_invalid') || combined.includes('api key not valid')) {
      return {
        ok: false,
        reason: 'auth_error',
        detail: `${prefix}${msg || 'invalid API key'}`,
        httpStatus: res.status,
      };
    }
    if (res.status === 502 || res.status === 503 || res.status === 504 || combined.includes('unavailable') || combined.includes('overloaded')) {
      return {
        ok: false,
        reason: 'overloaded',
        detail: `${prefix}${msg || 'model temporarily overloaded'}`,
        httpStatus: res.status,
      };
    }
    return {
      ok: false,
      reason: 'model_error',
      detail: `${prefix}${msg || 'request failed'}`,
      httpStatus: res.status,
    };
  }

  let data: GeminiResponse;
  try {
    data = (await res.json()) as GeminiResponse;
  } catch {
    return { ok: false, reason: 'model_error', detail: 'Gemini returned a response that was not valid JSON.', httpStatus: res.status };
  }

  const text = (data.candidates?.[0]?.content?.parts ?? [])
    .map((p) => p.text ?? '')
    .join('')
    .trim();

  if (!text) {
    const block = data.promptFeedback?.blockReason;
    const finish = data.candidates?.[0]?.finishReason;
    return {
      ok: false,
      reason: 'model_error',
      detail: `Gemini returned no text${block ? ` (blocked: ${block})` : ''}${finish ? ` (finishReason: ${finish})` : ''}.`,
      httpStatus: res.status,
    };
  }

  // Thinking models bill their reasoning tokens as output tokens.
  const thoughts = data.usageMetadata?.thoughtsTokenCount ?? 0;
  return {
    ok: true,
    text,
    inputTokens: data.usageMetadata?.promptTokenCount ?? 0,
    outputTokens: (data.usageMetadata?.candidatesTokenCount ?? 0) + thoughts,
    model: modelName,
    httpStatus: res.status,
  };
}

/** Errors caused by the key/account → rotate to the next key with the same model. */
function isKeyLevelError(reason: FallbackReason): boolean {
  return reason === 'quota_exceeded' || reason === 'rate_limited' || reason === 'auth_error' || reason === 'network_error';
}

/**
 * Call Gemini with a bounded, free-tier-friendly strategy:
 *
 *   - Pro lane tries its primary model (gemini-4-hydrogen) first, with a short
 *     per-attempt cap (GEMINI_PRO_TIMEOUT_MS, default 10 s). Free-tier latency of
 *     that reasoning model swings from ~4 s to 55 s+, so waiting longer than
 *     that just makes the demo feel stuck.
 *   - KEY-level errors (quota, rate limit, invalid key, network) → next API key
 *     in the pool, same model. Each account/project has its own quota.
 *   - MODEL-level errors (timeout, overloaded, model error) on the primary →
 *     next model in the lane's chain: for the Pro lane that is the fast fallback
 *     model (GEMINI_PRO_FALLBACK_MODEL, default gemini-3.5-flash-lite), starting
 *     again from key #1 — its quotas are separate, and the UI reports the exact
 *     model that actually answered.
 *   - On the LAST model in the chain, every error rotates to the next key
 *     (a transient 503 / timeout can clear on another account/project); the
 *     Flash lane is a single-model chain, so it is simply "any error → next key".
 *   - The whole loop stays inside GEMINI_TOTAL_BUDGET_MS (default 34 s), which
 *     keeps Vercel's free Hobby plan (60 s function limit) and the browser
 *     waiting state comfortable even when every key/model fails.
 *
 * Every failed attempt is recorded with its key number, model and reason; if
 * all attempts fail the chat box lists each one and a simulated answer is shown.
 */
export async function callGemini(opts: {
  model: ModelId;
  system: string;
  user: string;
  timeoutMs?: number;
}): Promise<GeminiResult> {
  const keys = getApiKeys();
  const keyCount = keys.length;
  if (keyCount === 0) {
    return {
      ok: false,
      reason: 'missing_key',
      detail: 'No Gemini API key is configured on the server (set GEMINI_API_KEYS or GEMINI_API_KEY).',
      keyCount: 0,
      attempts: [],
    };
  }

  const names = getModelNames();
  const primaryModel = opts.model === 'pro' ? names.pro : names.flash;
  const proFallback = opts.model === 'pro' ? getProFallbackModel() : null;
  const targets: string[] =
    opts.model === 'pro' && proFallback && proFallback !== primaryModel ? [primaryModel, proFallback] : [primaryModel];

  const totalBudgetMs = envMs('GEMINI_TOTAL_BUDGET_MS', 34000);
  const primaryCapMs =
    opts.model === 'pro' ? envMs('GEMINI_PRO_TIMEOUT_MS', 10000) : envMs('GEMINI_FLASH_TIMEOUT_MS', 30000);
  const fallbackCapMs = envMs('GEMINI_PRO_FALLBACK_TIMEOUT_MS', 15000);
  const startedAt = Date.now();

  const attempts: KeyAttempt[] = [];
  let modelIdx = 0;
  let keyIdx = 0;
  let lastHttpStatus: number | undefined;

  while (modelIdx < targets.length) {
    const remaining = totalBudgetMs - (Date.now() - startedAt);
    if (remaining <= 500) break;
    const modelName = targets[modelIdx];
    const key = keys[keyIdx];
    const cap = modelIdx === 0 ? primaryCapMs : fallbackCapMs;
    const timeoutMs = opts.timeoutMs ?? Math.max(2500, Math.min(cap, remaining));

    const r = await callSingleKey(key, { modelName, system: opts.system, user: opts.user, timeoutMs });
    if (r.ok) {
      return {
        ok: true,
        text: r.text,
        inputTokens: r.inputTokens,
        outputTokens: r.outputTokens,
        model: r.model,
        httpStatus: r.httpStatus,
        keyIndex: keyIdx + 1,
        keyCount,
        attempts,
        fallbackFrom: modelIdx > 0 ? primaryModel : undefined,
      };
    }
    lastHttpStatus = r.httpStatus;
    attempts.push({ index: keyIdx + 1, ok: false, reason: r.reason, detail: r.detail, model: modelName });

    const isLastModel = modelIdx === targets.length - 1;
    if (isKeyLevelError(r.reason) || isLastModel) {
      // Key/account problem → next key, same model. On the LAST model of the
      // chain we also rotate keys for model-level errors (overloaded/timeout):
      // a transient 503 can clear on another account/project, and for the Flash
      // lane (single model) this is exactly "any error → next key".
      keyIdx += 1;
      if (keyIdx >= keys.length) {
        // Every key failed on this model → move to the next model (separate quotas).
        modelIdx += 1;
        keyIdx = 0;
      }
    } else {
      // Primary model problem (timeout / overloaded / model error) → another key
      // would hit the same slow or broken frontier model, so switch to the
      // fallback model instead (starting again from key #1).
      modelIdx += 1;
      keyIdx = 0;
    }
  }

  const last = attempts[attempts.length - 1];
  return {
    ok: false,
    // Prefer a quota reason when any key reported one; otherwise the last failure.
    // The chat box always lists every attempt with its key and model.
    reason: attempts.find((a) => a.reason === 'quota_exceeded')?.reason ?? last?.reason ?? 'model_error',
    detail: last?.detail ?? 'All Gemini attempts failed.',
    httpStatus: lastHttpStatus,
    keyCount,
    attempts,
  };
}

interface GeminiResponse {
  candidates?: {
    content?: { parts?: { text?: string }[] };
    finishReason?: string;
  }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
    thoughtsTokenCount?: number;
    totalTokenCount?: number;
  };
}
