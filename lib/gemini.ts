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
      /** Keys that failed before this one succeeded (empty if the first key worked) */
      attempts: KeyAttempt[];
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
  opts: { model: ModelId; system: string; user: string; timeoutMs: number },
): Promise<SingleKeyResult> {
  const names = getModelNames();
  const modelName = opts.model === 'pro' ? names.pro : names.flash;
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

/**
 * Call Gemini, looping through the key pool until one succeeds. Every failure
 * is recorded per key; the caller receives the full attempt list either way.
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

  // With several keys, keep each attempt short enough that trying all of them
  // stays inside the function timeout (60 s); a single key keeps the full 40 s.
  const perKeyTimeoutMs =
    opts.timeoutMs ?? (keyCount > 1 ? Math.max(12000, Math.min(30000, Math.floor(50000 / keyCount))) : 40000);

  const attempts: KeyAttempt[] = [];
  for (let i = 0; i < keys.length; i++) {
    const r = await callSingleKey(keys[i], { model: opts.model, system: opts.system, user: opts.user, timeoutMs: perKeyTimeoutMs });
    if (r.ok) {
      return {
        ok: true,
        text: r.text,
        inputTokens: r.inputTokens,
        outputTokens: r.outputTokens,
        model: r.model,
        httpStatus: r.httpStatus,
        keyIndex: i + 1,
        keyCount,
        attempts,
      };
    }
    attempts.push({ index: i + 1, ok: false, reason: r.reason, detail: r.detail });
    // Any error on this key → continue the loop with the next key.
  }

  const last = attempts[attempts.length - 1];
  return {
    ok: false,
    // With multiple keys, prefer a quota/auth reason if any key reported one,
    // otherwise the last failure; the chat box always lists every attempt.
    reason: attempts.find((a) => a.reason === 'quota_exceeded')?.reason ?? last.reason ?? 'model_error',
    detail: last.detail ?? 'All Gemini API keys failed.',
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
