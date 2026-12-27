'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { fmtCost, fmtInt, fmtTime, prettyModelName } from '@/lib/format';
import type { Player } from '@/lib/player';
import { PRESETS } from '@/lib/presets';
import { ROLE_ORDER, ROLES, rolePersona } from '@/lib/rbac';
import { FALLBACK_LABEL } from '@/lib/router';
import { segmentAt } from '@/lib/timeline';
import type { ChatMessage, PipelineResult, RoleMeta, RoleId, RoleSession } from '@/lib/types';
import { usePlayerVersion } from './usePlayer';

export interface PendingRun {
  prompt: string;
  result: PipelineResult | null;
  error?: string;
}

interface ChatCardProps {
  role: RoleId;
  session: RoleSession;
  busy: boolean;
  pending: PendingRun | null;
  player: Player;
  onRoleChange: (role: RoleId) => void;
  onSend: (prompt: string) => void;
  onCancel: () => void;
  onCollapse: () => void;
}

function RunningBubble({ player, onCancel }: { player: Player; onCancel: () => void }) {
  usePlayerVersion(player);
  const waiting = !player.timeline;
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!waiting) return;
    setElapsed(0);
    const startedAt = Date.now();
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 500);
    return () => clearInterval(id);
  }, [waiting]);

  if (waiting) {
    return (
      <div className="msg assistant">
        <div className="msg-meta">ASSISTANT · waiting for server</div>
        <div className="msg-bubble running waiting">
          <span className="spinner" />
          <div className="run-text">
            <div>
              Sending prompt to the API gateway… <span className="mono-chip">{elapsed}s</span>
            </div>
            <div className="run-hint">
              Usually a few seconds. If a key is out of quota or a model is slow, the next key / fallback model is tried
              automatically and every attempt is shown here.
            </div>
          </div>
          <button className="run-cancel" onClick={onCancel} title="Stop waiting for this request">
            ✕ Cancel
          </button>
        </div>
      </div>
    );
  }

  const seg = player.timeline ? segmentAt(player.timeline, player.t) : null;
  return (
    <div className="msg assistant">
      <div className="msg-meta">ASSISTANT · running</div>
      <div className="msg-bubble running">
        <span className="spinner" />
        <span>{seg ? seg.label : 'sending prompt to the API gateway…'}</span>
      </div>
    </div>
  );
}

/** Minimal safe markdown for model answers: bold, inline code, headings, bullets. */
function renderInline(text: string, keyPrefix: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter((p) => p !== '');
  return parts.map((part, i) => {
    const key = `${keyPrefix}-${i}`;
    if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) return <b key={key}>{part.slice(2, -2)}</b>;
    if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) return <code key={key}>{part.slice(1, -1)}</code>;
    return <span key={key}>{part}</span>;
  });
}

function RichText({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  return (
    <>
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (trimmed === '') return <div key={i} className="md-gap" />;
        const heading = trimmed.match(/^#{1,4}\s+(.*)$/);
        if (heading) return <div key={i} className="md-h">{renderInline(heading[1], `h${i}`)}</div>;
        const bullet = trimmed.match(/^[*•-]\s+(.*)$/);
        if (bullet) return <div key={i} className="md-li">• {renderInline(bullet[1], `b${i}`)}</div>;
        const numbered = trimmed.match(/^(\d+)[.)]\s+(.*)$/);
        if (numbered) return <div key={i} className="md-li">{numbered[1]}. {renderInline(numbered[2], `n${i}`)}</div>;
        return <div key={i}>{renderInline(line, `l${i}`)}</div>;
      })}
    </>
  );
}

function AssistantBubble({ msg }: { msg: ChatMessage }) {
  const r = msg.result;
  if (msg.error) {
    return (
      <div className="msg assistant error">
        <div className="msg-meta">ASSISTANT · error</div>
        <div className="msg-bubble">⚠️ {msg.error}</div>
      </div>
    );
  }
  if (!r) {
    return (
      <div className="msg assistant">
        <div className="msg-meta">ASSISTANT</div>
        <div className="msg-bubble">{msg.text}</div>
      </div>
    );
  }
  const redacted = r.redactions?.reduce((s, x) => s + x.count, 0) ?? 0;
  const rows = r.fetched?.reduce((s, f) => s + f.rows.length, 0) ?? 0;

  return (
    <div className={`msg assistant ${r.denied ? 'denied' : ''}`}>
      <div className="msg-meta">
        {r.persona.name} · {r.denied ? 'guardrail response' : r.live ? 'live Gemini response' : 'simulated response'}
      </div>
      <div className="msg-bubble">
        <RichText text={r.answer} />
      </div>
      <div className="msg-badges">
        {r.denied ? (
          <>
            <span className="badge red">⛔ DENIED AT GATEWAY</span>
            <span className="badge">no DB read</span>
            <span className="badge">no model call</span>
            <span className="badge mint">$0.00</span>
          </>
        ) : (
          <>
            <span className={`badge ${r.model === 'pro' ? 'orange' : 'mint'}`} title={r.modelName ? `Model: ${r.modelName}` : undefined}>
              {r.model === 'pro' ? '🧠' : '⚡'} {r.modelName ? prettyModelName(r.modelName) : r.model === 'pro' ? 'Pro lane' : 'Flash lane'}
            </span>
            {r.live ? (
              <span className="badge solid-ok">● LIVE GEMINI</span>
            ) : (
              <span className="badge solid-sim" title={r.fallbackDetail}>
                ◐ SIMULATED — {r.fallbackReason ? FALLBACK_LABEL[r.fallbackReason] : 'fallback'}
              </span>
            )}
            {r.laneFallback ? (
              <span
                className="badge orange"
                title={`Pro-lane primary ${r.fallbackFromModel ?? ''} failed or was too slow → answered by fallback model ${r.modelName ?? ''}`}
              >
                ↪ fallback model
              </span>
            ) : null}
            {r.keyCount && r.keyCount > 1 && r.keyIndex ? (
              <span
                className="badge sky"
                title={`Answered with API key #${r.keyIndex} of ${r.keyCount} configured keys`}
              >
                🔑 key {r.keyIndex}/{r.keyCount}
                {r.keyIndex > 1 || (r.keyAttempts?.length ?? 0) > 0 ? ' · failover' : ''}
              </span>
            ) : null}
            {r.usage ? (
              <span className="badge sky">
                {fmtInt(r.usage.inputTokens)} in / {fmtInt(r.usage.outputTokens)} out{r.usage.estimated ? ' (est.)' : ''}
              </span>
            ) : null}
            {r.cost != null ? <span className="badge yellow">cost {fmtCost(r.cost)}</span> : null}
            {r.savings != null && r.savings > 0 ? (
              <span className="badge violet">saved {fmtCost(r.savings)} vs always-Pro lane</span>
            ) : null}
            {r.savings === 0 && r.model === 'pro' ? <span className="badge">Pro lane chosen — no Flash saving</span> : null}
            {redacted > 0 ? <span className="badge orange">🕵️ {redacted} PII value(s) masked</span> : null}
            {rows > 0 ? <span className="badge">{rows} row(s) fetched</span> : null}
          </>
        )}
        <span className="badge">{fmtTime(r.createdAt)}</span>
      </div>
      {!r.denied && r.live === false && (r.keyAttempts?.length ?? 0) > 1 ? (
        <div className="key-attempts">
          <div className="key-attempts-title">
            {(() => {
              const attempts = r.keyAttempts!;
              const models = new Set(attempts.map((a) => a.model).filter(Boolean)).size;
              return models > 1
                ? `🔑 Every Gemini attempt failed (${attempts.length} attempts across ${r.keyCount ?? attempts.length} key(s) & ${models} models) — showing a simulated answer`
                : `🔑 All ${attempts.length} Gemini API keys failed — showing a simulated answer`;
            })()}
          </div>
          {r.keyAttempts!.map((a, i) => (
            <div key={i} className="key-attempt-row">
              <b>Key #{a.index}</b>
              {a.model ? (
                <>
                  {' '}
                  · <span className="mono-chip">{a.model}</span>
                </>
              ) : null}{' '}
              · {a.reason ? FALLBACK_LABEL[a.reason] : 'error'}
              {a.detail ? <span> — {a.detail}</span> : null}
            </div>
          ))}
          <div className="key-attempts-foot">
            No key/model produced an answer, so this reply is a deterministic local simulation built only from the data
            rows the model would have received (redacted).
          </div>
        </div>
      ) : !r.denied && r.live === false ? (
        <div className="sim-note">
          ⚠️ Live Gemini was not used: <b>{r.fallbackReason ? FALLBACK_LABEL[r.fallbackReason] : 'unavailable'}</b>
          {r.fallbackDetail ? ` — ${r.fallbackDetail}` : ''}. This answer is a deterministic local simulation built from the
          redacted rows; no external API call succeeded.
        </div>
      ) : null}
      {!r.denied && r.live && (r.keyAttempts?.length ?? 0) > 0 ? (
        <div className="failover-note">
          🔑 {r.laneFallback ? 'Model + key ' : 'Key '}failover:{' '}
          {r.keyAttempts!
            .map(
              (a) =>
                `key #${a.index}${a.model ? ` (${a.model})` : ''} failed (${a.reason ? FALLBACK_LABEL[a.reason] : 'error'})`,
            )
            .join(', ')}{' '}
          → answered live with <b>{r.modelName ?? 'the fallback model'}</b> on <b>key #{r.keyIndex}/{r.keyCount}</b>.
        </div>
      ) : null}
    </div>
  );
}

export function ChatCard({ role, session, busy, pending, player, onRoleChange, onSend, onCancel, onCollapse }: ChatCardProps) {
  const meta: RoleMeta = ROLES[role];
  const persona = rolePersona(role);
  const [input, setInput] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [session.messages.length, busy, pending?.prompt, role]);

  useEffect(() => {
    setInput('');
  }, [role]);

  const submit = (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    onSend(q);
    setInput('');
  };

  return (
    <div className="chat-card card" style={{ ['--role-color' as string]: meta.color, ['--role-soft' as string]: meta.soft } as CSSProperties}>
      <div className="chat-head">
        <div className="chat-logo">🔭</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="chat-title">Structured chatbot visualizer</div>
          <div className="chat-subtitle">Lumora Living Inc. · AI request observatory</div>
        </div>
        <button className="icon-btn" onClick={onCollapse} title="Collapse chat to see more canvas" aria-label="Collapse chat">
          ⟨
        </button>
      </div>

      <div className="chat-section">
        <div className="section-label">
          Session role <small>each role = its own session</small>
        </div>
        <div className="role-grid">
          {ROLE_ORDER.map((r) => {
            const m = ROLES[r];
            return (
              <button
                key={r}
                className={`role-btn ${r === role ? 'active' : ''}`}
                style={{ ['--role-soft' as string]: m.soft } as CSSProperties}
                onClick={() => onRoleChange(r)}
                title={`${m.label} — ${m.tagline}`}
                aria-pressed={r === role}
              >
                <span className="r-icon">{m.icon}</span>
                {m.label}
              </button>
            );
          })}
        </div>
        <div className="persona">
          <div className="persona-top">
            <span style={{ fontSize: 17 }}>{meta.icon}</span>
            <span className="persona-name">{persona.name}</span>
            <span className="persona-title">
              · {persona.title} · {persona.employeeId}
            </span>
          </div>
          <div className="persona-perm" title={`Can: ${meta.can.join('; ')}\nCannot: ${meta.cannot.join('; ')}`}>
            <b>✓ Can:</b> {meta.can.join(' · ')}
            <br />
            <b>✕ Cannot:</b> {meta.cannot.join(' · ')}
          </div>
        </div>
      </div>

      <div className="messages" ref={listRef}>
        {session.messages.length === 0 && !pending ? (
          <div className="empty-state">
            <b>Pick a role and send a prompt.</b> Your request becomes a cartoon packet that rides the pipes: Gateway
            (auth + RBAC) → Database fetch → Context Builder (PII redaction) → Router → Gemini Flash or Pro → back to
            chat.
            <div className="empty-flow">
              <span style={{ ['--chip' as string]: 'var(--pink)' } as CSSProperties}>💬 Chat</span>
              <span style={{ ['--chip' as string]: 'var(--yellow)' } as CSSProperties}>🛂 Gateway</span>
              <span style={{ ['--chip' as string]: 'var(--violet)' } as CSSProperties}>🗄️ DB</span>
              <span style={{ ['--chip' as string]: 'var(--sky)' } as CSSProperties}>🧼 PII</span>
              <span style={{ ['--chip' as string]: 'var(--orange)' } as CSSProperties}>🧭 Router</span>
              <span style={{ ['--chip' as string]: 'var(--mint)' } as CSSProperties}>✨ Gemini</span>
            </div>
            <div style={{ marginTop: 8 }}>
              <b>Canvas tips:</b> scroll to zoom · drag to pan · the camera follows the active stage · use the playback
              bar to pause, step or slow down.
            </div>
          </div>
        ) : null}

        {session.messages.map((msg) =>
          msg.role === 'user' ? (
            <div key={msg.id} className="msg user">
              <div className="msg-meta">
                YOU AS {meta.label.toUpperCase()} {meta.icon}
              </div>
              <div className="msg-bubble">{msg.text}</div>
            </div>
          ) : (
            <AssistantBubble key={msg.id} msg={msg} />
          ),
        )}

        {pending ? (
          <>
            <div className="msg user">
              <div className="msg-meta">
                YOU AS {meta.label.toUpperCase()} {meta.icon}
              </div>
              <div className="msg-bubble">{pending.prompt}</div>
            </div>
            {pending.error ? (
              <div className="msg assistant error">
                <div className="msg-meta">ASSISTANT · error</div>
                <div className="msg-bubble">⚠️ {pending.error}</div>
              </div>
            ) : (
              <RunningBubble player={player} onCancel={onCancel} />
            )}
          </>
        ) : null}
      </div>

      <div className="chat-presets">
        <div className="section-label">
          Try a prompt <small>{meta.label} presets</small>
        </div>
        <div className="preset-list">
          {PRESETS[role].map((q) => (
            <button key={q} className="preset-btn" onClick={() => submit(q)} disabled={busy} title={`Send as ${meta.label}`}>
              {q}
            </button>
          ))}
        </div>
      </div>

      <div className="chat-input-row">
        <textarea
          className="chat-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit(input);
            }
          }}
          placeholder={busy ? 'Animating… (pause or skip in the playback bar)' : `Ask as ${meta.label}…`}
          maxLength={1000}
          aria-label={`Chat prompt as ${meta.label}`}
        />
        <button className="send-btn" onClick={() => submit(input)} disabled={busy || input.trim().length === 0}>
          {busy ? '…' : 'Send'} <span>➤</span>
        </button>
      </div>
      <div className="chat-foot">
        <span>
          {session.requestCount} request(s) · saved {fmtCost(session.totalSavings)} vs Pro lane
        </span>
        <span>history kept per role</span>
      </div>
    </div>
  );
}
