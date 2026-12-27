import { getTable } from './data';
import { callGemini, FALLBACK_LABEL, getModelNames, getProFallbackModel } from './gemini';
import { parseIntent } from './intent';
import { buildContext, estimateTokens, redactForExternal } from './redact';
import { computeCost, PRICING, routeModel } from './router';
import { ROLES, evaluateRbac, permissionPolicyText } from './rbac';
import { simulateAnswer } from './simulate';
import type {
  AuditEntry,
  AuditOutcome,
  FetchedTable,
  ModelId,
  PipelineResult,
  RoleId,
  Usage,
} from './types';

const SYSTEM_PROMPT = `You are "Lumora Assist", the internal AI assistant of Lumora Living Inc. (a fictional demo company; all data is synthetic; currency is USD unless stated).
Follow these rules strictly:
1. For any question about the company, use ONLY the COMPANY CONTEXT rows supplied in the user message. Never invent rows, numbers, names or emails.
2. If a value is missing from the context (for example a column withheld by RBAC or a value masked as [REDACTED:*]), say it is not available to this role. Never guess or reconstruct redacted PII.
3. Be concise and direct: 2–6 short sentences or a compact bulleted list. Quote the specific values (and row IDs when helpful).
4. If the context is a ROLE ACCESS POLICY block (the user asked what they can access), explain the session role's own permissions from that block in plain language: which tables, row scopes and column limits apply to their role, what is blocked, and that PII is masked before reaching you. Do not invent extra access and do not list data rows (none were retrieved).
5. If no context is supplied at all, answer the question briefly and generally; do not claim any company facts.`;

function buildUserPrompt(opts: {
  roleLabel: string;
  personaName: string;
  personaTitle: string;
  prompt: string;
  context: string;
}): string {
  const contextBlock = opts.context
    ? opts.context
    : 'COMPANY CONTEXT: (none — no database rows were retrieved for this question)';
  return `QUESTION (asked by ${opts.roleLabel} — ${opts.personaName}, ${opts.personaTitle}):
${opts.prompt}

${contextBlock}`;
}

function buildDenialMessage(opts: {
  deniedTable: string;
  requestedLabel: string;
  policyText: string;
  reason: string;
  deniedAt: string;
  requestedCount: number;
}): string {
  return [
    '🚫 Access denied at the API Gateway',
    '',
    `Request: “${opts.requestedLabel}” on table ${opts.deniedTable}`,
    `Rule: ${opts.policyText}`,
    `Why: ${opts.reason}`,
    '',
    'The request was blocked before any database read. No rows were fetched, no PII left the building, and Gemini was never called. Cost: $0.00.',
  ].join('\n');
}

export async function runPipeline(role: RoleId, rawPrompt: string): Promise<PipelineResult> {
  const prompt = rawPrompt.trim();
  const meta = ROLES[role];
  const { intent, persona } = parseIntent(prompt, role);
  const names = getModelNames();
  const audit: AuditEntry[] = [];
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  const addAudit = (action: string, detail: string, outcome: AuditOutcome) => {
    audit.push({
      id: crypto.randomUUID(),
      ts: new Date().toISOString(),
      actor: role,
      actorName: meta.label,
      action,
      detail,
      outcome,
    });
  };

  addAudit('SESSION_VERIFIED', `Signed httpOnly session cookie verified — role=${meta.label}, persona=${persona.name} (${persona.employeeId})`, 'ok');
  addAudit(
    'INTENT',
    intent.kind === 'data'
      ? `Prompt parsed → ${intent.description}`
      : intent.kind === 'permissions'
        ? 'Permission question → explain the session role’s own RBAC access (no table rows requested)'
        : 'No company data requested → general question',
    'info',
  );

  // --- Gateway: RBAC -------------------------------------------------------
  const rbac = evaluateRbac(role, persona, intent);
  if (intent.kind === 'data') {
    for (const check of rbac.checks) {
      addAudit(
        'RBAC_CHECK',
        `${check.allowed ? 'ALLOW' : 'DENY'} · ${check.policyText} · requested “${check.requestedLabel}” → ${check.requestedCount} row(s) matched, ${check.permittedCount} permitted${check.hiddenColumns.length ? `, hidden columns: ${check.hiddenColumns.map((c) => `${c.colLetter} ${c.label}`).join(', ')}` : ''}${check.allowed ? '' : ` · ${check.reason}`}`,
        check.allowed ? 'ok' : 'deny',
      );
    }
  } else if (intent.kind === 'permissions') {
    addAudit('RBAC_CHECK', 'Own access policy lookup — allowed for the session role; no table rows requested, no denial possible', 'ok');
  } else {
    addAudit('RBAC_CHECK', 'Skipped — the question does not ask for database rows', 'ok');
  }

  const baseIntent = {
    kind: intent.kind,
    description: intent.description,
    tables: intent.tables,
    requestedLabel: intent.rowRequest?.label ?? '—',
  };

  if (!rbac.allowed) {
    const denied = rbac.checks.find((c) => !c.allowed)!;
    addAudit('REQUEST_BLOCKED', `Blocked at gateway before any database read — ${denied.reason}`, 'deny');
    addAudit('RESPONSE', 'Denial packet returned to the chat UI. No model call, no tokens, $0.00 cost.', 'info');
    const answer = buildDenialMessage({
      deniedTable: denied.tableLabel,
      requestedLabel: denied.requestedLabel,
      policyText: denied.policyText,
      reason: denied.reason,
      deniedAt: denied.deniedAt ?? 'row',
      requestedCount: denied.requestedCount,
    });
    return {
      id,
      createdAt,
      role,
      persona,
      prompt,
      intent: baseIntent,
      rbac,
      denied: true,
      answer,
      audit,
    };
  }

  // --- Database read (only permitted rows/columns) --------------------------
  const fetched: FetchedTable[] = [];
  for (const check of rbac.checks) {
    if (!check.allowed) continue;
    const table = getTable(check.table);
    addAudit(
      'DB_FETCH',
      `${check.tableLabel}: read ${check.permittedCount} row(s) [sheet rows ${check.requestedRowNumbers.join(', ') || '—'}], ${check.permittedColumns.length}/${table.columns.length} columns${check.hiddenColumns.length ? `; column-level blocks: ${check.hiddenColumns.map((c) => `${c.colLetter} ${c.label}`).join(', ')}` : ''}`,
      'ok',
    );
    fetched.push({
      table: check.table,
      label: check.tableLabel,
      columns: check.permittedColumns.map((key) => {
        const def = table.columns.find((c) => c.key === key)!;
        return { key, label: def.label };
      }),
      rows: check.rows,
    });
  }

  // --- PII redaction before anything leaves our infrastructure ---------------
  const redaction = redactForExternal(rbac.checks);
  if (redaction.totalRedacted > 0) {
    const summary = redaction.redactions.map((r) => `${r.table}.${r.label} ×${r.count}`).join(', ');
    addAudit('PII_REDACT', `Masked ${redaction.totalRedacted} PII value(s) before external transfer: ${summary}`, 'ok');
  } else if (intent.kind === 'data') {
    addAudit('PII_REDACT', 'No PII columns present in the permitted rows — 0 values needed masking', 'ok');
  } else if (intent.kind === 'permissions') {
    addAudit('PII_REDACT', 'No rows attached — only the policy text is sent externally (0 PII values)', 'ok');
  }

  const rowCount = redaction.tables.reduce((s, t) => s + t.rows.length, 0);
  let context = buildContext(redaction.tables, {
    roleLabel: meta.label,
    persona,
    policyNote: rbac.checks.length ? rbac.checks.map((c) => c.policyText).join(' | ') : 'no rows requested',
  });
  if (intent.kind === 'permissions') {
    // No table rows: the "context" is the session role's own RBAC matrix.
    const policy = permissionPolicyText(role);
    context = policy.text;
    addAudit(
      'POLICY_LOOKUP',
      `Loaded RBAC policy for ${meta.label}: ${policy.readableTables} readable table(s), ${policy.blockedTables} blocked table(s)${policy.columnBlocked.length ? `, column blocks: ${policy.columnBlocked.join('; ')}` : ''} — no database rows were read`,
      'ok',
    );
  }

  // --- Model router ----------------------------------------------------------
  const routing = routeModel(prompt, intent, rowCount);
  addAudit('MODEL_ROUTE', `${routing.reasons.join(' · ')}`, 'info');

  // --- External Gemini API call (with transparent fallback) ------------------
  const userPrompt = buildUserPrompt({
    roleLabel: meta.label,
    personaName: persona.name,
    personaTitle: persona.title,
    prompt,
    context,
  });

  const model: ModelId = routing.model;
  const primaryModel = model === 'pro' ? names.pro : names.flash;
  const result = await callGemini({ model, system: SYSTEM_PROMPT, user: userPrompt });
  // The exact model that produced the answer (may be the Pro-lane fallback model).
  const modelName = result.ok ? result.model : primaryModel;
  const keyCount = result.keyCount;
  const keyAttempts = result.attempts;

  // Record every failed attempt (key + model + reason) before the loop moved on,
  // or all of them when nothing worked. Mirror the loop's routing decision so the
  // "next step" in the audit is accurate:
  //   - key-level error, or any error on the last model in the chain → next key
  //   - model-level error on a non-final model (Pro primary) → switch model
  const proFallbackModel = model === 'pro' ? getProFallbackModel() : null;
  const modelChain =
    model === 'pro' && proFallbackModel && proFallbackModel !== primaryModel
      ? [primaryModel, proFallbackModel]
      : [primaryModel];
  const lastModelInChain = modelChain[modelChain.length - 1];
  result.attempts.forEach((a, idx) => {
    const keyLevel =
      a.reason === 'quota_exceeded' || a.reason === 'rate_limited' || a.reason === 'auth_error' || a.reason === 'network_error';
    const attemptModel = a.model ?? primaryModel;
    const isLastModel = attemptModel === lastModelInChain;
    const isLastAttempt = idx === result.attempts.length - 1;
    const nextStep =
      isLastAttempt && !result.ok ? 'no options left' : keyLevel || isLastModel ? 'trying next key' : 'switching model';
    addAudit(
      'GEMINI_KEY_FAIL',
      `Key #${a.index}/${keyCount}${a.model ? ` · ${a.model}` : ''} failed (${a.reason ? FALLBACK_LABEL[a.reason] : 'error'})${a.detail ? ` — ${a.detail}` : ''} → ${nextStep}`,
      'warn',
    );
  });

  let answer: string;
  let live: boolean;
  let fallbackReason: PipelineResult['fallbackReason'];
  let fallbackDetail: PipelineResult['fallbackDetail'];
  let inputTokens: number;
  let outputTokens: number;
  let estimated = false;

  if (result.ok) {
    live = true;
    answer = result.text;
    if (result.inputTokens > 0 || result.outputTokens > 0) {
      inputTokens = result.inputTokens || estimateTokens(SYSTEM_PROMPT + userPrompt);
      outputTokens = result.outputTokens || estimateTokens(result.text);
    } else {
      inputTokens = estimateTokens(SYSTEM_PROMPT + userPrompt);
      outputTokens = estimateTokens(result.text);
      estimated = true;
    }
    const keyLabel =
      keyCount > 1 ? ` via key #${result.keyIndex}/${keyCount}${result.keyIndex > 1 ? ' (automatic failover)' : ''}` : '';
    const fallbackLabel = result.fallbackFrom
      ? ` as the Pro-lane fallback (primary ${result.fallbackFrom} failed)`
      : '';
    addAudit(
      'GEMINI_CALL',
      `LIVE call to ${result.model}${fallbackLabel}${keyLabel} succeeded (HTTP ${result.httpStatus}) — ${inputTokens} input tokens, ${outputTokens} output tokens${estimated ? ' (token counts partly estimated)' : ''}`,
      'ok',
    );
  } else {
    live = false;
    fallbackReason = result.reason;
    fallbackDetail =
      result.attempts.length > 1
        ? `All ${result.attempts.length} attempts failed — ${result.attempts
            .map(
              (a) =>
                `key #${a.index}${a.model ? ` (${a.model})` : ''}: ${a.reason ? FALLBACK_LABEL[a.reason] : 'error'}${a.detail ? ` (${a.detail})` : ''}`,
            )
            .join(' | ')}`
        : result.detail;
    answer = simulateAnswer({ model, reason: result.reason, prompt, intent, persona, role, tables: redaction.tables });
    inputTokens = estimateTokens(SYSTEM_PROMPT + userPrompt);
    outputTokens = estimateTokens(answer);
    estimated = true;
    if (result.attempts.length > 1) {
      const perAttempt = result.attempts
        .map((a) => `#${a.index}${a.model ? ` ${a.model}` : ''} ${a.reason ? FALLBACK_LABEL[a.reason] : 'error'}`)
        .join('; ');
      addAudit(
        'GEMINI_FALLBACK',
        `All ${result.attempts.length} attempts failed (${perAttempt}) — using transparent local simulation; per-attempt results shown in the chat box`,
        'warn',
      );
    } else {
      addAudit(
        'GEMINI_FALLBACK',
        `${FALLBACK_LABEL[result.reason]} — ${result.detail} → using transparent local simulation; UI labelled SIMULATED`,
        'warn',
      );
    }
  }

  const usage: Usage = {
    inputTokens,
    outputTokens,
    totalTokens: inputTokens + outputTokens,
    estimated,
  };
  // Price the tokens at the model that actually answered: the Flash-lane model
  // uses Flash prices; the Pro-lane primary (and any other premium fallback)
  // uses Pro prices. The baseline is always the Pro-lane primary's price list.
  const actualPricingLane: ModelId = modelName === names.flash ? 'flash' : 'pro';
  const { cost, baselineProCost, savings } = computeCost(actualPricingLane, inputTokens, outputTokens);
  addAudit(
    'COST',
    `${modelName} · ${usage.totalTokens} tokens · actual $${cost.toFixed(6)} vs always-Pro-lane $${baselineProCost.toFixed(6)} → saved $${savings.toFixed(6)}`,
    'info',
  );
  addAudit('RESPONSE', `Response delivered to the chat UI (${live ? 'live Gemini' : `simulated fallback: ${fallbackReason}`})`, live ? 'ok' : 'warn');

  return {
    id,
    createdAt,
    role,
    persona,
    prompt,
    intent: baseIntent,
    rbac,
    denied: false,
    answer,
    model,
    modelName,
    routing,
    live,
    fallbackReason,
    fallbackDetail,
    usage,
    cost,
    baselineProCost,
    savings,
    pricing: PRICING,
    keyIndex: result.ok ? result.keyIndex : undefined,
    keyCount,
    keyAttempts,
    laneFallback: Boolean(result.ok && result.fallbackFrom),
    fallbackFromModel: result.ok ? result.fallbackFrom : undefined,
    redactions: redaction.redactions,
    redactedContext: context,
    fetched,
    audit,
  };
}
