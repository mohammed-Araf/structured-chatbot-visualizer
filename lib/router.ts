import type { FallbackReason, ParsedIntent, ModelId, PricingTable, RouteDecision, RouteSignal } from './types';

export const FALLBACK_LABEL: Record<FallbackReason, string> = {
  missing_key: 'GEMINI_API_KEY not set',
  quota_exceeded: 'Gemini quota exceeded',
  rate_limited: 'Gemini rate limit hit',
  auth_error: 'Gemini rejected the API key',
  timeout: 'Gemini request timed out',
  network_error: 'Could not reach Gemini',
  overloaded: 'Gemini is overloaded (high demand)',
  model_error: 'Gemini returned an error',
};

/**
 * Gemini API list prices (USD per 1M tokens, standard paid tier, text).
 * Checked against https://ai.google.dev/gemini-api/docs/pricing (Dec 2026):
 *   - Flash lane default `gemini-3.5-flash-lite`: $0.30 in / $2.50 out
 *   - Pro lane default `gemini-4-hydrogen` (the strongest model Google's FREE
 *     tier lets this project test): $1.50 in / $7.50 out
 *   - Optional literal Pro model `gemini-pro-latest` (Gemini 3.1 Pro, NOT on the
 *     free tier): $2.00 in / $12.00 out for prompts ≤ 200k
 * The Flash lane is much cheaper than the Pro lane — that gap is the whole
 * point of routing simple prompts to Flash and only complex ones to Pro.
 * Update these if Google changes pricing or you change the default models.
 */
export const PRICING: PricingTable = {
  flashIn: 0.3,
  flashOut: 2.5,
  proIn: 1.5,
  proOut: 7.5,
};

export const ROUTE_THRESHOLD = 2;

const ANALYTICAL_TERMS: { re: RegExp; label: string }[] = [
  { re: /\banaly[sz]e\b|\banalysis\b/, label: 'analyze' },
  { re: /\bcompare\b|\bcomparison\b|\bcontrast\b|\bversus\b|\bvs\.?\b/, label: 'compare' },
  { re: /\bwhy\b|\bexplain\b|\breason(s|ing)?\b/, label: 'explain why' },
  { re: /\bevaluate\b|\bassess\b|\bevaluation\b/, label: 'evaluate' },
  { re: /\brecommend\w*\b|\bsuggest\w*\b|\badvice\b/, label: 'recommend' },
  { re: /\bstrategy\b|\bstrategic\b/, label: 'strategy' },
  { re: /\bforecast\w*\b|\bpredict\w*\b|\bprojection\b/, label: 'forecast' },
  { re: /\bbreakdown\b|\bbreak down\b/, label: 'breakdown' },
  { re: /\bimpact\b|\bimplication\w*\b/, label: 'impact' },
  { re: /\bsummari[sz]e\b|\bsummary\b|\binsights?\b/, label: 'summarize' },
  { re: /\btrends?\b|\bpatterns?\b|\bcorrelat\w*\b/, label: 'trends' },
  { re: /\bpros and cons\b|\btrade-?offs?\b/, label: 'trade-offs' },
  { re: /\boptimi[sz]\w*\b|\bplan\b|\broadmap\b/, label: 'plan/optimize' },
  { re: /\bdeep dive\b|\bstep[- ]by[- ]step\b|\bthorough\w*\b|\bdetailed\b|\bin[- ]depth\b/, label: 'detailed' },
];

/**
 * Deterministic, explainable router. No LLM call is needed to choose the
 * model, so the routing decision and its reasons can be shown and audited.
 */
export function routeModel(prompt: string, intent: ParsedIntent, contextRowCount: number): RouteDecision {
  const text = prompt.toLowerCase().replace(/\s+/g, ' ').trim();
  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const signals: RouteSignal[] = [];

  if (wordCount > 45) signals.push({ label: `long prompt (${wordCount} words > 45)`, points: 2 });
  else if (wordCount > 28) signals.push({ label: `moderately long prompt (${wordCount} words)`, points: 1 });

  const hits: string[] = [];
  for (const term of ANALYTICAL_TERMS) {
    if (term.re.test(text) && !hits.includes(term.label)) hits.push(term.label);
  }
  if (hits.length > 0) {
    signals.push({ label: `analytical language: ${hits.map((h) => `“${h}”`).join(', ')}`, points: Math.min(3, hits.length) });
  }

  const questionMarks = (text.match(/\?/g) ?? []).length;
  const multiAsk = questionMarks > 1 || /\b(and also|also|then)\b.*\b(and|then)\b/.test(text) || /\b1[.)].*\b2[.)]/.test(text);
  if (multiAsk) signals.push({ label: 'multiple asks in one prompt', points: 1 });

  if (contextRowCount > 20) signals.push({ label: `large context (${contextRowCount} rows > 20)`, points: 1 });
  else if (contextRowCount > 8) signals.push({ label: `multi-row context (${contextRowCount} rows)`, points: 0 });

  if (intent.kind === 'data' && (intent.tables.includes('finance_ledger') || intent.tables.includes('strategy_docs')) && hits.length > 0) {
    signals.push({ label: 'quantitative/strategy dataset combined with analysis', points: 1 });
  }

  if (wordCount <= 10 && hits.length === 0) signals.push({ label: `short, simple prompt (${wordCount} words)`, points: -1 });

  const score = signals.reduce((sum, s) => sum + s.points, 0);
  const model: ModelId = score >= ROUTE_THRESHOLD ? 'pro' : 'flash';

  const reasons: string[] = [];
  for (const s of signals) {
    if (s.points === 0) continue;
    reasons.push(`${s.points > 0 ? '+' : ''}${s.points} · ${s.label}`);
  }
  if (reasons.length === 0) reasons.push('+0 · no complexity signals — simple lookup / short generation');
  reasons.push(
    `Complexity score ${score} vs threshold ${ROUTE_THRESHOLD} → ${model === 'pro' ? 'complex prompt → Pro lane' : 'simple prompt → Flash lane'}`,
  );

  return { model, score, threshold: ROUTE_THRESHOLD, signals, reasons, wordCount };
}

export interface CostBreakdown {
  cost: number;
  baselineProCost: number;
  savings: number;
}

export function computeCost(model: ModelId, inputTokens: number, outputTokens: number): CostBreakdown {
  const flash = (inputTokens / 1_000_000) * PRICING.flashIn + (outputTokens / 1_000_000) * PRICING.flashOut;
  const pro = (inputTokens / 1_000_000) * PRICING.proIn + (outputTokens / 1_000_000) * PRICING.proOut;
  const actual = model === 'pro' ? pro : flash;
  const savings = Math.max(0, pro - actual);
  return {
    cost: round6(actual),
    baselineProCost: round6(pro),
    savings: round6(savings),
  };
}

function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

export function modelLabel(model: ModelId, names: { flash: string; pro: string }): string {
  const pretty = model === 'pro' ? 'Gemini Pro' : 'Gemini Flash';
  return `${pretty} · ${model === 'pro' ? names.pro : names.flash}`;
}
