'use client';

import type { ReactNode } from 'react';
import { clamp, fmtCost, fmtInt, prettyModelName } from '@/lib/format';
import { rolePersona, ROLES } from '@/lib/rbac';
import { FALLBACK_LABEL } from '@/lib/router';
import type { HealthResult, ModelId, PipelineResult, RoleId } from '@/lib/types';
import { MACHINES, type Rect } from '@/lib/world';

// ---------------------------------------------------------------------------
// Shell
// ---------------------------------------------------------------------------

function MachineShell({
  rect,
  tone,
  active = false,
  dimmed = false,
  className = '',
  children,
}: {
  rect: Rect;
  tone: string;
  active?: boolean;
  dimmed?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`machine ${className} ${active ? 'active' : ''} ${dimmed ? 'dimmed' : ''}`}
      style={{
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: rect.h,
        ['--tone' as string]: tone,
      }}
    >
      {children}
      <div className="rivets">
        <i />
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Chat machine (the UI's origin on the canvas)
// ---------------------------------------------------------------------------

export function ChatMachine({ role, active, status }: { role: RoleId; active: boolean; status: string }) {
  const meta = ROLES[role];
  const persona = rolePersona(role);
  return (
    <MachineShell rect={MACHINES.chat} tone={meta.color} active={active}>
      <div className="machine-head">
        <span className="machine-icon">💬</span>
        <div className="machine-titles">
          <div className="machine-title">Chat UI</div>
          <div className="machine-sub">role-scoped session</div>
        </div>
        <span className="machine-tag">UI</span>
      </div>
      <div className="machine-body">
        <div className="gate-row pass">
          <span className="dot ok" />
          <span className="grow">
            {meta.icon} {meta.label} session · {persona.name}
          </span>
        </div>
        <div className="machine-kv">
          Each role keeps its <b>own chat history, cookie & permissions</b>. Switching role switches session — you can
          never carry one role’s access into another.
        </div>
        <div className="gate-row">
          <span className={`dot ${active ? 'spin' : 'idle'}`} />
          <span className="grow">{status}</span>
        </div>
      </div>
      <div className="belt" />
    </MachineShell>
  );
}

// ---------------------------------------------------------------------------
// API gateway
// ---------------------------------------------------------------------------

export type GatewayPhase = 'idle' | 'auth' | 'rbac' | 'verdict' | 'allowed' | 'denied';

export function GatewayMachine({ phase, result, role }: { phase: GatewayPhase; result: PipelineResult | null; role: RoleId }) {
  const meta = ROLES[role];
  const persona = result?.persona ?? rolePersona(role);
  const active = phase === 'auth' || phase === 'rbac' || phase === 'verdict';
  const past = phase === 'verdict' || phase === 'allowed' || phase === 'denied';

  const checks = result?.rbac.checks ?? [];
  const deniedCheck = checks.find((c) => !c.allowed);
  const firstCheck = checks[0];
  const isGeneral = result ? result.intent.kind === 'general' : false;
  const isPermissions = result ? result.intent.kind === 'permissions' : false;

  // Gate 1 — session authentication
  let authDot = 'idle';
  let authText = 'waiting for a prompt packet';
  let authCls = '';
  if (phase === 'auth') {
    authDot = 'spin';
    authText = 'checking signed httpOnly session cookie…';
    authCls = 'busy';
  } else if (past) {
    authDot = 'ok';
    authText = `session OK · ${meta.label} · ${persona.name} (${persona.employeeId})`;
    authCls = 'pass';
  }

  // Gate 2 — RBAC
  let rbacDot = 'idle';
  let rbacText = 'waiting';
  let rbacCls = '';
  if (phase === 'auth') {
    rbacText = 'queued behind auth';
  } else if (phase === 'rbac') {
    rbacDot = 'spin';
    rbacText = 'checking role → table → row scope → columns…';
    rbacCls = 'busy';
  } else if (past && result) {
    if (deniedCheck) {
      rbacDot = 'deny';
      rbacText = `DENIED · ${deniedCheck.policyText}`;
      rbacCls = 'fail';
    } else if (isPermissions) {
      rbacDot = 'ok';
      rbacText = 'own access lookup — answering from the RBAC matrix (no table rows)';
      rbacCls = 'pass';
    } else if (isGeneral) {
      rbacDot = 'ok';
      rbacText = 'no table requested — RBAC not needed';
      rbacCls = 'pass';
    } else if (firstCheck) {
      rbacDot = 'ok';
      rbacText = `ALLOWED · ${firstCheck.policyText}`;
      rbacCls = 'pass';
    }
  }

  let note: ReactNode = null;
  if (past && result) {
    if (deniedCheck) {
      note = (
        <>
          Requested “<b>{deniedCheck.requestedLabel}</b>” → {deniedCheck.requestedCount} row(s) matched, <b>0 permitted</b> ·{' '}
          {deniedCheck.deniedAt === 'table' ? 'table-level block' : 'row-level block'} · no DB read
        </>
      );
    } else if (firstCheck) {
      note = (
        <>
          Requested “<b>{firstCheck.requestedLabel}</b>” → <b>{firstCheck.permittedCount} row(s)</b> returned ·{' '}
          {firstCheck.permittedColumns.length}/{firstCheck.colLetters.length} columns permitted
          {firstCheck.hiddenColumns.length > 0 ? ` · ${firstCheck.hiddenColumns.length} column(s) blocked` : ''}
        </>
      );
    } else if (isPermissions) {
      note = (
        <>
          No company rows requested — attaching <b>your role’s access policy</b> from the RBAC matrix instead.
        </>
      );
    } else {
      note = (
        <>
          No company rows requested — prompt continues as a <b>general question</b>.
        </>
      );
    }
  }

  const showStamp = past && result;
  const allowedStamp = !result?.denied;

  return (
    <MachineShell rect={MACHINES.gateway} tone="#ffcf33" active={active}>
      <div className="machine-head">
        <span className="machine-icon">🛂</span>
        <div className="machine-titles">
          <div className="machine-title">API Gateway</div>
          <div className="machine-sub">1 · session auth &nbsp;+&nbsp; 2 · RBAC policy</div>
        </div>
        <span className="machine-tag">GATEWAY</span>
      </div>
      <div className="machine-body">
        <div className={`gate-row ${authCls}`}>
          <span className={`dot ${authDot}`} />
          <span className="grow">{authText}</span>
        </div>
        <div className={`gate-row ${rbacCls}`}>
          <span className={`dot ${rbacDot}`} />
          <span className="grow">{rbacText}</span>
        </div>
        {note ? <div className="machine-kv">{note}</div> : null}
      </div>
      <div className="belt" />
      {showStamp ? (
        allowedStamp ? (
          <div className="stamp ok">AUTHORIZED ✓</div>
        ) : (
          <div className="stamp deny">DENIED ⛔</div>
        )
      ) : null}
    </MachineShell>
  );
}

// ---------------------------------------------------------------------------
// Context builder (DB retrieval + PII redaction)
// ---------------------------------------------------------------------------

export type ContextPhase = 'idle' | 'querying' | 'waiting' | 'receiving' | 'pass' | 'redacting' | 'sending' | 'done';

export function ContextMachine({
  phase,
  result,
  activeTableLabel,
}: {
  phase: ContextPhase;
  result: PipelineResult | null;
  activeTableLabel: string | null;
}) {
  const active = phase === 'querying' || phase === 'waiting' || phase === 'receiving' || phase === 'redacting' || phase === 'sending';
  const checks = result?.rbac.checks ?? [];
  const rowCount = checks.reduce((s, c) => s + c.permittedCount, 0);
  const hiddenCols = checks.reduce((s, c) => s + c.hiddenColumns.length, 0);
  const redactionCount = result?.redactions?.reduce((s, r) => s + r.count, 0) ?? 0;
  const tableText = activeTableLabel ?? 'the table';

  // DB row
  let dbDot = 'idle';
  let dbText = 'waiting for an authorized query';
  let dbCls = '';
  if (phase === 'querying') {
    dbDot = 'spin';
    dbText = `sending query packet → ${tableText}`;
    dbCls = 'busy';
  } else if (phase === 'waiting') {
    dbDot = 'spin';
    dbText = `waiting for ${tableText} rows…`;
    dbCls = 'busy';
  } else if (phase === 'receiving') {
    dbDot = 'spin';
    dbText = 'receiving data packet from the database…';
    dbCls = 'busy';
  } else if (phase === 'pass') {
    dbDot = 'ok';
    dbText =
      result?.intent.kind === 'permissions'
        ? 'no table read — role access policy attached from the RBAC matrix'
        : 'no retrieval needed (general question)';
    dbCls = 'pass';
  } else if (phase === 'redacting' || phase === 'sending' || phase === 'done') {
    dbDot = 'ok';
    dbText = `${rowCount} row(s) fetched${hiddenCols > 0 ? ` · ${hiddenCols} column(s) blocked by RBAC` : ''}`;
    dbCls = 'pass';
  }

  // PII row
  let piiDot = 'idle';
  let piiText = 'PII redaction — waiting for rows';
  let piiCls = '';
  if (phase === 'redacting') {
    piiDot = 'spin';
    piiText = 'masking PII before anything leaves our servers…';
    piiCls = 'busy';
  } else if (phase === 'sending' || phase === 'done') {
    if (redactionCount > 0) {
      piiDot = 'ok';
      piiText = `${redactionCount} PII value(s) masked into tokens`;
      piiCls = 'pass';
    } else {
      piiDot = 'ok';
      piiText =
        rowCount > 0
          ? 'no PII columns in the permitted rows (0 masked)'
          : result?.intent.kind === 'permissions'
            ? 'no rows attached — only the access policy text is sent (0 PII)'
            : 'nothing to redact';
      piiCls = 'pass';
    }
  }

  const showRedactions = (phase === 'redacting' || phase === 'sending' || phase === 'done') && result;
  const multiFetched = checks.filter((c) => c.allowed && c.permittedCount > 0).length > 1;

  return (
    <MachineShell rect={MACHINES.context} tone="#8fd3ff" active={active}>
      <div className="machine-head">
        <span className="machine-icon">🧼</span>
        <div className="machine-titles">
          <div className="machine-title">Context Builder</div>
          <div className="machine-sub">DB retrieval + PII redaction</div>
        </div>
        <span className="machine-tag">PRIVATE</span>
      </div>
      <div className="machine-body">
        <div className={`gate-row ${dbCls}`}>
          <span className={`dot ${dbDot}`} />
          <span className="grow">{dbText}</span>
        </div>
        <div className={`gate-row ${piiCls}`}>
          <span className={`dot ${piiDot}`} />
          <span className="grow">{piiText}</span>
        </div>
        {showRedactions && redactionCount > 0 ? (
          <div className="redact-demo">
            <span className="raw">
              {result!.redactions![0].label} ×{result!.redactions![0].count}
            </span>
            <span>→</span>
            <span className="masked">{result!.redactions![0].token}</span>
            {result!.redactions!.length > 1 ? (
              <span style={{ color: 'var(--ink-soft)' }}>+{result!.redactions!.length - 1} more</span>
            ) : null}
          </div>
        ) : showRedactions && rowCount > 0 ? (
          <div className="redact-demo">
            <span>no PII columns in the permitted rows</span>
          </div>
        ) : null}
        {multiFetched ? (
          <div className="machine-kv">
            Sequential fetch across <b>{checks.filter((c) => c.allowed).map((c) => c.tableLabel).join(' → ')}</b>
          </div>
        ) : null}
      </div>
      <div className="belt" />
    </MachineShell>
  );
}

// ---------------------------------------------------------------------------
// Model router
// ---------------------------------------------------------------------------

export type RouterPhase = 'idle' | 'receiving' | 'deciding' | 'decided' | 'blocked';

export function RouterMachine({ phase, result, progress }: { phase: RouterPhase; result: PipelineResult | null; progress: number }) {
  const routing = result?.routing;
  const active = phase === 'receiving' || phase === 'deciding';
  const score = routing?.score ?? 0;
  const displayScore =
    phase === 'deciding' ? score * (1 - Math.pow(1 - Math.min(1, progress * 1.45), 3)) : phase === 'decided' ? score : 0;
  const markerLeft = clamp(((displayScore + 2) / 8) * 100, 0, 100);
  const showDecision = phase === 'decided' || (phase === 'deciding' && progress > 0.55);
  const model = result?.model;

  return (
    <MachineShell rect={MACHINES.router} tone="#ffb067" active={active}>
      <div className="machine-head">
        <span className="machine-icon">🧭</span>
        <div className="machine-titles">
          <div className="machine-title">Model Router</div>
          <div className="machine-sub">complexity score → Flash or Pro</div>
        </div>
        <span className="machine-tag">ROUTER</span>
      </div>
      <div className="machine-body">
        {phase === 'blocked' ? (
          <div className="machine-kv">
            Not reached — the request was <b>blocked at the gateway</b>, so no model was selected and no tokens were spent.
          </div>
        ) : (
          <>
            <div className="gauge-wrap">
              <div className="gauge-track">
                <div className="gauge-marker" style={{ left: `${markerLeft}%` }} />
                <div className="gauge-thresh" style={{ left: '50%' }} />
              </div>
              <div className="gauge-labels">
                <span>simple → ⚡ FLASH LANE</span>
                <span>threshold {routing?.threshold ?? 2}</span>
                <span>complex → 🧠 PRO LANE</span>
              </div>
            </div>
            {showDecision && model ? (
              <span className={`decision-chip ${model}`}>
                {model === 'pro' ? '🧠 Pro lane' : '⚡ Flash lane'}
                <span className="mono-chip">score {routing?.score ?? 0}</span>
              </span>
            ) : (
              <div className="gate-row">
                <span className={`dot ${phase === 'deciding' ? 'spin' : 'idle'}`} />
                <span className="grow">
                  {phase === 'deciding' ? 'weighing prompt complexity signals…' : phase === 'receiving' ? 'receiving redacted context…' : 'idle — waiting for context packet'}
                </span>
              </div>
            )}
            {routing && (phase === 'deciding' ? progress > 0.3 : phase === 'decided') ? (
              <div className="machine-kv" style={{ WebkitLineClamp: 3 }}>
                {routing.reasons.slice(-3).map((r, i) => (
                  <div key={i}>• {r}</div>
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>
      <div className="belt" />
    </MachineShell>
  );
}

// ---------------------------------------------------------------------------
// External Gemini machines
// ---------------------------------------------------------------------------

export type ModelPhase = 'idle' | 'incoming' | 'thinking' | 'replied' | 'sent';

export function ModelMachine({
  lane,
  phase,
  result,
  health,
  dimmed,
}: {
  lane: ModelId;
  phase: ModelPhase;
  result: PipelineResult | null;
  health: HealthResult | null;
  dimmed: boolean;
}) {
  const rect = MACHINES[lane];
  const modelName = health ? (lane === 'flash' ? health.flashModel : health.proModel) : lane === 'flash' ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen';
  const title = prettyModelName(modelName);
  const matched = Boolean(result && !result.denied && result.model === lane);
  const active = phase !== 'idle';
  const live = Boolean(result?.live);
  const usage = matched && result?.usage ? result.usage : null;

  let dot = 'idle';
  let text = 'idle — waiting for routed calls';
  let rowCls = '';
  if (phase === 'incoming') {
    dot = 'spin';
    text = 'receiving request across the internet…';
    rowCls = 'busy';
  } else if (phase === 'thinking') {
    dot = 'spin';
    text = live ? 'generating answer…' : 'live call failed → simulating locally…';
    rowCls = 'busy';
  } else if (phase === 'replied') {
    dot = live ? 'ok' : 'warn';
    text = live ? 'replied ✓ live response' : 'no live reply — simulation prepared';
    rowCls = live ? 'pass' : 'busy';
  } else if (phase === 'sent') {
    dot = live ? 'ok' : 'warn';
    text = live ? 'completion sent back to the UI ✓' : 'SIMULATED completion sent back to the UI';
    rowCls = live ? 'pass' : 'busy';
  }

  let pill = (
    <span className={`live-pill ${health?.keyConfigured ? 'live' : 'sim'}`}>
      {health?.keyConfigured
        ? health.keyCount > 1
          ? `${health.keyCount} KEYS · FAILOVER`
          : 'KEY CONFIGURED'
        : 'NO KEY · SIM'}
    </span>
  );
  if (matched && (phase === 'thinking' || phase === 'replied' || phase === 'sent')) {
    pill = live ? (
      <span className="live-pill live">
        ● LIVE{result?.laneFallback ? ' ↪ FALLBACK' : ''} GEMINI
        {result?.keyCount && result.keyCount > 1 && result.keyIndex ? ` · KEY ${result.keyIndex}/${result.keyCount}` : ''}
      </span>
    ) : (
      <span className="live-pill sim">◐ SIMULATED</span>
    );
  }

  return (
    <div
      className={`machine model-ext ${active ? 'active' : ''} ${dimmed ? 'dimmed' : ''}`}
      style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}
    >
      <div className="machine-head">
        <span className="google-badge">
          <i>G</i>
        </span>
        <div className="machine-titles">
          <div className="machine-title">{title}</div>
          <div className="machine-sub">{lane === 'flash' ? 'flash lane · cheap + fast' : 'pro lane · frontier model'}</div>
        </div>
      </div>
      <div className="machine-body">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span className="mono-chip">{modelName}</span>
          {pill}
        </div>
        <div className={`gate-row ${rowCls}`}>
          <span className={`dot ${dot}`} />
          <span className="grow">
            {text}
            {phase === 'thinking' && live ? <span className="thinking-dots" /> : null}
          </span>
        </div>
        {matched && (phase === 'replied' || phase === 'sent') && usage ? (
          <div className="machine-kv">
            {result?.laneFallback ? (
              <>
                ↪ fallback <b>{result.modelName}</b> answered ·{' '}
              </>
            ) : null}
            <b>{fmtInt(usage.inputTokens)}</b> in / <b>{fmtInt(usage.outputTokens)}</b> out
            {result?.cost != null ? ` · cost ${fmtCost(result.cost)}` : ''}
            {!live && result?.fallbackReason ? ` · ${FALLBACK_LABEL[result.fallbackReason]}` : ''}
          </div>
        ) : (
          <div className="machine-kv">Outside our infrastructure — reached over the public internet. {lane === 'pro' ? 'Pro lane: premium model, ~5× Flash’s input price.' : 'Flash lane: cheap, fast, high free-tier limits.'}</div>
        )}
      </div>
      <div className="rivets">
        <i />
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}
