'use client';

import { DATASET_STATS, TABLE_ORDER, getTable } from '@/lib/data';
import { fmtCost, fmtInt, fmtTime } from '@/lib/format';
import { ROLES, policySummary } from '@/lib/rbac';
import type { HealthResult, RoleId, RoleSession, TableId } from '@/lib/types';

export type PanelTab = 'audit' | 'usage' | 'database';

interface SidePanelProps {
  open: boolean;
  tab: PanelTab;
  onTab: (tab: PanelTab) => void;
  onClose: () => void;
  session: RoleSession;
  role: RoleId;
  health: HealthResult | null;
  onFocusTable: (id: TableId) => void;
}

export function SidePanel({ open, tab, onTab, onClose, session, role, health, onFocusTable }: SidePanelProps) {
  if (!open) return null;
  const meta = ROLES[role];
  const deniedCount = session.audit.filter((a) => a.action === 'REQUEST_BLOCKED').length;
  const perm = policySummary(role);
  const permByTable = new Map(perm.map((p) => [p.table, p]));
  const lastAssistant = [...session.messages].reverse().find((m) => m.role === 'assistant' && m.result);
  const last = lastAssistant?.result ?? null;

  return (
    <aside className="card side-panel" aria-label="Audit, usage and database panel">
      <div className="side-tabs">
        <button className={`side-tab ${tab === 'audit' ? 'active' : ''}`} onClick={() => onTab('audit')}>
          📜 Audit <span className="count-badge">{session.audit.length}</span>
        </button>
        <button className={`side-tab ${tab === 'usage' ? 'active' : ''}`} onClick={() => onTab('usage')}>
          📊 Usage
        </button>
        <button className={`side-tab ${tab === 'database' ? 'active' : ''}`} onClick={() => onTab('database')}>
          🗄️ Database
        </button>
        <button className="side-tab" onClick={onClose} title="Close panel" style={{ flex: '0 0 46px' }}>
          ✕
        </button>
      </div>

      <div className="side-body">
        {tab === 'audit' ? (
          <>
            <div className="panel-note">
              Immutable-style audit trail for the <b>{meta.label}</b> session only. Every auth, RBAC decision, DB read,
              redaction, route, model call and fallback is recorded here.
            </div>
            {session.audit.length === 0 ? (
              <div className="empty-state">No audit entries yet for {meta.label}. Send a prompt to generate them.</div>
            ) : (
              [...session.audit].reverse().map((a) => (
                <div key={a.id} className={`audit-item ${a.outcome}`}>
                  <div className="audit-head">
                    <span className="audit-actor">
                      {ROLES[a.actor].icon} {a.actorName}
                    </span>
                    <span className="audit-action">{a.action}</span>
                    <span className="audit-time">{fmtTime(a.ts)}</span>
                  </div>
                  <div className="audit-detail">{a.detail}</div>
                </div>
              ))
            )}
          </>
        ) : null}

        {tab === 'usage' ? (
          <>
            <div className="panel-note">
              Live numbers for the <b>{meta.label}</b> session. <b>Savings</b> = what the same tokens would have cost on
              the Pro-lane model minus what we actually paid.
            </div>
            <div className="stat-grid">
              <div className="stat-card highlight wide">
                <div className="stat-label">Cumulative savings vs always-Pro lane</div>
                <div className="stat-value">{fmtCost(session.totalSavings)}</div>
                <div className="stat-note">
                  Always-Pro-lane baseline {fmtCost(session.totalProBaseline)} · actually paid {fmtCost(session.totalCost)}
                </div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Requests</div>
                <div className="stat-value">{session.requestCount}</div>
                <div className="stat-note">{deniedCount} denied at gateway · $0 spent on denials</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">PII values masked</div>
                <div className="stat-value">{fmtInt(session.totalRedacted)}</div>
                <div className="stat-note">before any external transfer</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Live Gemini calls</div>
                <div className="stat-value">{session.liveCalls}</div>
                <div className="stat-note">real API responses</div>
              </div>
              <div className="stat-card warncard">
                <div className="stat-label">Simulated fallbacks</div>
                <div className="stat-value">{session.simulatedCalls}</div>
                <div className="stat-note">labelled SIMULATED in chat</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Total cost paid</div>
                <div className="stat-value">{fmtCost(session.totalCost)}</div>
                <div className="stat-note">sum of Gemini token costs</div>
              </div>
              <div className="stat-card">
                <div className="stat-label">Always-Pro lane baseline</div>
                <div className="stat-value">{fmtCost(session.totalProBaseline)}</div>
                <div className="stat-note">same tokens priced at the Pro-lane model</div>
              </div>
            </div>

            {last && !last.denied ? (
              <div className="stat-card wide" style={{ background: '#fff' }}>
                <div className="stat-label">Last routed request</div>
                <div className="stat-value small">
                  {last.model === 'pro' ? '🧠' : '⚡'} {last.modelName ?? (last.model === 'pro' ? 'Pro lane' : 'Flash lane')} · {last.live ? 'LIVE' : 'SIMULATED'}
                </div>
                <div className="stat-note">
                  {last.usage ? `${fmtInt(last.usage.inputTokens)} in / ${fmtInt(last.usage.outputTokens)} out tokens` : 'no tokens'}
                  {' · '}
                  cost {fmtCost(last.cost ?? 0)} vs Pro {fmtCost(last.baselineProCost ?? 0)} · saved {fmtCost(last.savings ?? 0)}
                </div>
                {last.routing ? (
                  <div className="stat-note" style={{ marginTop: 4 }}>
                    {last.routing.reasons.map((r, i) => (
                      <div key={i}>• {r}</div>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            <div className="panel-note">
              Price table (USD per 1M tokens): Flash ${health?.pricing.flashIn ?? 0.3} in / ${health?.pricing.flashOut ?? 2.5}{' '}
              out · Pro ${health?.pricing.proIn ?? 1.5} in / ${health?.pricing.proOut ?? 7.5} out. Models:{' '}
              <span className="mono-chip">{health?.flashModel ?? 'gemini-3.5-flash-lite'}</span>{' '}
              <span className="mono-chip">{health?.proModel ?? 'gemini-4-hydrogen'}</span> · Pro-lane fallback:{' '}
              <span className="mono-chip">{health?.proFallbackModel ?? 'off'}</span>. API keys configured:{' '}
              <b>{health?.keyCount ?? 0}</b>
              {health && health.keyCount > 1 ? ' — on any error the next key is tried automatically; if every key fails the per-key results appear in the chat.' : ''}
            </div>
          </>
        ) : null}

        {tab === 'database' ? (
          <>
            <div className="panel-note">
              The full dataset is drawn on the canvas below the pipeline — <b>{DATASET_STATS.tables} tables</b>,{' '}
              <b>{DATASET_STATS.rows} rows</b>, <b>{DATASET_STATS.columns} columns</b>. Click any table to fly the camera
              to it, then scroll to zoom in.
            </div>
            <div className="db-list">
              {TABLE_ORDER.map((id) => {
                const t = getTable(id);
                const p = permByTable.get(id);
                return (
                  <button key={id} className="db-item" onClick={() => onFocusTable(id)} title={`Zoom to ${t.label}`}>
                    <span className="db-icon">{t.icon}</span>
                    <span style={{ minWidth: 0 }}>
                      <div className="db-name">{t.label}</div>
                      <div className="db-info">
                        {t.rows.length} rows × {t.columns.length} cols · {p?.access === 'none' ? '🔒 no access for you' : `✓ ${p?.access}`}
                      </div>
                    </span>
                    <span className={`sens-pill sens-${t.sensitivity}`}>{t.sensitivity}</span>
                  </button>
                );
              })}
            </div>
            <div className="section-label" style={{ marginTop: 6 }}>
              Permissions for {meta.icon} {meta.label}
            </div>
            <div className="perm-matrix">
              {perm.map((p) => (
                <div key={p.table} className="perm-row" title={`${p.label}: ${p.detail}`}>
                  <span>{p.icon}</span>
                  <span className="p-table">{p.label}</span>
                  <span className="p-detail">{p.detail}</span>
                  <span className={`p-tag ${p.access}`}>{p.access === 'none' ? 'no access' : p.access}</span>
                </div>
              ))}
            </div>
            <div className="panel-note">
              Even when a role may read PII columns (e.g. HR sees employee emails), those values are masked as{' '}
              <span className="mono-chip">[REDACTED:EMAIL]</span> before the context is sent to Gemini.
            </div>
          </>
        ) : null}
      </div>
    </aside>
  );
}
