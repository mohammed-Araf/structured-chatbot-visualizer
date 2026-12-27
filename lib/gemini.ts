import type { FallbackReason, ModelId } from './types';

/**
 * Minimal server-side client for the Google Gemini API (Generative Language
 * REST API v1beta). The API key never leaves the server.
 */

export function getModelNames(): { flash: string; pro: string } {
  // Defaults are models that Google's FREE tier lets this project test today:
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

export function isKeyConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

export type GeminiResult =
  | {
      ok: true;
      text: string;
      inputTokens: number;
      outputTokens: number;
      model: string;
      httpStatus: number;
    }
  | {
      ok: false;
      reason: FallbackReason;
      detail: string;
      httpStatus?: number;
    };

export { FALLBACK_LABEL } from './router';

/** Keep upstream error text short and single-line for the UI and audit log. */
function compactDetail(text: string, max = 240): string {
  const oneLine = text.replace(/\s+/g, ' ').trim();
  if (oneLine.length <= max) return oneLine;
  return `${oneLine.slice(0, max - 1)}…`;
}

export async function callGemini(opts: {
  model: ModelId;
  system: string;
  user: string;
  timeoutMs?: number;
}): Promise<GeminiResult> {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    return {
      ok: false,
      reason: 'missing_key',
      detail: 'GEMINI_API_KEY is not configured on the server.',
    };
  }

  const names = getModelNames();
  const modelName = opts.model === 'pro' ? names.pro : names.flash;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), opts.timeoutMs ?? 40000);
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
      ? { ok: false, reason: 'timeout', detail: `No response from Gemini within ${Math.round((opts.timeoutMs ?? 40000) / 1000)}s.` }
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
