'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Player } from '@/lib/player';
import { ROLE_ORDER, ROLES } from '@/lib/rbac';
import { segmentAt } from '@/lib/timeline';
import type { ChatMessage, HealthResult, PipelineResult, RoleId, RoleSession } from '@/lib/types';
import { FOCUS, type Rect } from '@/lib/world';
import { ChatCard, type PendingRun } from './ChatCard';
import { PlaybackBar } from './PlaybackBar';
import { SidePanel, type PanelTab } from './SidePanel';
import { World } from './World';

const STORAGE_KEY = 'scv_sessions_v1';

function emptySession(role: RoleId): RoleSession {
  return {
    role,
    messages: [],
    audit: [],
    requestCount: 0,
    totalCost: 0,
    totalSavings: 0,
    totalProBaseline: 0,
    totalRedacted: 0,
    liveCalls: 0,
    simulatedCalls: 0,
  };
}

function emptySessions(): Record<RoleId, RoleSession> {
  const out = {} as Record<RoleId, RoleSession>;
  for (const r of ROLE_ORDER) out[r] = emptySession(r);
  return out;
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function easeInOutCubic(p: number): number {
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}

interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}

export default function Observatory() {
  const player = useMemo(() => new Player(), []);

  const [role, setRole] = useState<RoleId>('intern');
  const roleRef = useRef<RoleId>(role);
  roleRef.current = role;

  const [sessions, setSessions] = useState<Record<RoleId, RoleSession>>(() => emptySessions());
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;
  const [loaded, setLoaded] = useState(false);
  const [pending, setPending] = useState<PendingRun | null>(null);
  const pendingRef = useRef<PendingRun | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const setPendingBoth = useCallback((v: PendingRun | null) => {
    pendingRef.current = v;
    setPending(v);
  }, []);

  const [health, setHealth] = useState<HealthResult | null | 'error'>(null);
  const [chatCollapsed, setChatCollapsed] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<PanelTab>('audit');
  const [dragging, setDragging] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const layoutRef = useRef({ chatCollapsed, panelOpen });
  layoutRef.current = { chatCollapsed, panelOpen };

  // ---- Camera ---------------------------------------------------------------
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<HTMLDivElement | null>(null);
  const camRef = useRef({ x: 0, y: 0, scale: 0.75 });
  const camAnimRef = useRef<number | null>(null);

  const applyCam = useCallback(() => {
    const el = worldRef.current;
    if (!el) return;
    const c = camRef.current;
    el.style.transform = `translate3d(${c.x}px, ${c.y}px, 0) scale(${c.scale})`;
  }, []);

  const getRegion = useCallback((): Region => {
    if (typeof window === 'undefined') return { x: 432, y: 12, w: 900, h: 700 };
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const wide = vw > 980;
    const left = layoutRef.current.chatCollapsed ? 16 : wide ? 432 : 0;
    const right = layoutRef.current.panelOpen && wide ? 412 : 0;
    const top = 12;
    const bottom = 86;
    return { x: left, y: top, w: Math.max(260, vw - left - right), h: Math.max(200, vh - top - bottom) };
  }, []);

  const cancelCamAnim = useCallback(() => {
    if (camAnimRef.current) {
      cancelAnimationFrame(camAnimRef.current);
      camAnimRef.current = null;
    }
  }, []);

  const focusRect = useCallback(
    (rect: Rect, opts: { instant?: boolean; maxScale?: number; minScale?: number; duration?: number } = {}) => {
      const region = getRegion();
      const pad = 18;
      const fit = Math.min((region.w - pad * 2) / rect.w, (region.h - pad * 2) / rect.h);
      const scale = Math.max(opts.minScale ?? 0.05, Math.min(opts.maxScale ?? 1.24, fit));
      const tx = region.x + (region.w - rect.w * scale) / 2 - rect.x * scale;
      const ty = region.y + (region.h - rect.h * scale) / 2 - rect.y * scale;
      cancelCamAnim();
      if (opts.instant) {
        camRef.current = { x: tx, y: ty, scale };
        applyCam();
        return;
      }
      const from = { ...camRef.current };
      const start = performance.now();
      const dur = opts.duration ?? 700;
      const step = (now: number) => {
        const p = Math.min(1, (now - start) / dur);
        const e = easeInOutCubic(p);
        camRef.current = {
          x: from.x + (tx - from.x) * e,
          y: from.y + (ty - from.y) * e,
          scale: from.scale + (scale - from.scale) * e,
        };
        applyCam();
        if (p < 1) camAnimRef.current = requestAnimationFrame(step);
        else camAnimRef.current = null;
      };
      camAnimRef.current = requestAnimationFrame(step);
    },
    [applyCam, cancelCamAnim, getRegion],
  );

  const zoomAt = useCallback(
    (px: number, py: number, factor: number) => {
      const c = camRef.current;
      const next = Math.max(0.06, Math.min(1.6, c.scale * factor));
      const k = next / c.scale;
      camRef.current = { scale: next, x: px - (px - c.x) * k, y: py - (py - c.y) * k };
      applyCam();
    },
    [applyCam],
  );

  const zoomBy = useCallback(
    (factor: number) => {
      cancelCamAnim();
      const region = getRegion();
      zoomAt(region.x + region.w / 2, region.y + region.h / 2, factor);
    },
    [cancelCamAnim, getRegion, zoomAt],
  );

  // Initial camera, health check, stored sessions, initial role cookie
  useEffect(() => {
    applyCam();
    const id = requestAnimationFrame(() => focusRect(FOCUS.start, { instant: true, maxScale: 0.85 }));
    return () => cancelAnimationFrame(id);
  }, [applyCam, focusRect]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/health', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('health failed'))))
      .then((d: HealthResult) => {
        if (!cancelled) setHealth(d);
      })
      .catch(() => {
        if (!cancelled) setHealth('error');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<Record<RoleId, RoleSession>>;
        const merged = emptySessions();
        for (const r of ROLE_ORDER) {
          const s = parsed?.[r];
          if (s && Array.isArray(s.messages) && Array.isArray(s.audit)) {
            merged[r] = { ...emptySession(r), ...s, role: r };
          }
        }
        setSessions(merged);
      }
    } catch {
      /* ignore corrupt storage */
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
    } catch {
      /* storage may be unavailable/quota-full; the app still works in memory */
    }
  }, [sessions, loaded]);

  const ensureSession = useCallback(async (r: RoleId): Promise<boolean> => {
    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: r }),
      });
      if (!res.ok) {
        const d = (await res.json().catch(() => null)) as { error?: string } | null;
        setToast(d?.error ?? `Could not create a ${r} session (HTTP ${res.status}).`);
        return false;
      }
      return true;
    } catch {
      setToast('Network error while creating the role session.');
      return false;
    }
  }, []);

  useEffect(() => {
    void ensureSession('intern');
  }, [ensureSession]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(id);
  }, [toast]);

  // ---- Commit result into the role's own session when the animation ends ----
  const commitRef = useRef<() => void>(() => {});
  commitRef.current = () => {
    const p = pendingRef.current;
    if (!p || !p.result) return;
    const result = p.result;
    const targetRole = result.role;
    const userMsg: ChatMessage = { id: uid('u'), role: 'user', text: p.prompt, createdAt: Date.now() };
    const assistantMsg: ChatMessage = { id: uid('a'), role: 'assistant', text: result.answer, result, createdAt: Date.now() };
    const redacted = result.redactions?.reduce((s, x) => s + x.count, 0) ?? 0;
    setSessions((prev) => {
      const s = prev[targetRole];
      return {
        ...prev,
        [targetRole]: {
          ...s,
          messages: [...s.messages, userMsg, assistantMsg],
          audit: [...s.audit, ...result.audit],
          requestCount: s.requestCount + 1,
          totalCost: s.totalCost + (result.cost ?? 0),
          totalSavings: s.totalSavings + (result.savings ?? 0),
          totalProBaseline: s.totalProBaseline + (result.baselineProCost ?? 0),
          totalRedacted: s.totalRedacted + redacted,
          liveCalls: s.liveCalls + (result.live ? 1 : 0),
          simulatedCalls: s.simulatedCalls + (result.live === false ? 1 : 0),
        },
      };
    });
    setPendingBoth(null);
  };

  useEffect(() => {
    player.onFinish = () => commitRef.current();
    return () => {
      player.onFinish = null;
    };
  }, [player]);

  // ---- Camera follows the active stage --------------------------------------
  const lastFocusRef = useRef<string | null>(null);
  const lastTimelineRef = useRef<object | null>(null);
  useEffect(() => {
    const unsub = player.subscribe(() => {
      const tl = player.timeline;
      if (!tl) {
        lastFocusRef.current = null;
        lastTimelineRef.current = null;
        return;
      }
      if (lastTimelineRef.current !== tl) {
        lastTimelineRef.current = tl;
        lastFocusRef.current = null;
      }
      if (!player.followCam) return;
      const seg = segmentAt(tl, player.t);
      if (seg.focusKey !== lastFocusRef.current) {
        lastFocusRef.current = seg.focusKey;
        focusRect(FOCUS[seg.focusKey] ?? FOCUS.world);
      }
    });
    return unsub;
  }, [player, focusRect]);

  // ---- Cancel a request that is still waiting for the server -----------------
  const cancelPending = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    pendingRef.current = null;
    setPending(null);
    player.clear();
  }, [player]);

  // ---- Send a prompt ---------------------------------------------------------
  const send = useCallback(
    async (text: string) => {
      const prompt = text.trim();
      // An errored pending run does not block the next attempt.
      const existing = pendingRef.current as PendingRun | null;
      if (!prompt || (existing && !existing.error)) return;
      const sendRole = roleRef.current;
      setToast(null);
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      // Reset the canvas and enter the waiting state immediately so the chat
      // shows an honest "waiting for server" bubble with a timer and Cancel.
      player.clear();
      setPendingBoth({ prompt, result: null });
      // Client-side safety net: never spin forever if the network stalls.
      const clientTimeout = setTimeout(() => controller.abort('client_timeout'), 90000);
      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt }),
          signal: controller.signal,
        });
        if (controller.signal.aborted || roleRef.current !== sendRole) return;
        const data = (await res.json().catch(() => null)) as { result?: PipelineResult; error?: string } | null;
        if (controller.signal.aborted || roleRef.current !== sendRole) return;
        if (!res.ok || !data?.result) {
          setPendingBoth({
            prompt,
            result: null,
            error:
              data?.error ??
              `The server returned HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ''}. Please try again — a shorter prompt or another key may succeed.`,
          });
          if (res.status === 401) void ensureSession(sendRole);
          return;
        }
        const nowPending = pendingRef.current as PendingRun | null;
        if (!nowPending || nowPending.prompt !== prompt) return;
        setPendingBoth({ prompt, result: data.result });
        player.load(data.result, true);
      } catch (err) {
        if (controller.signal.aborted) {
          // User cancelled → pending was already cleared by cancelPending().
          if (controller.signal.reason === 'client_timeout') {
            pendingRef.current = null;
            setPending({
              prompt,
              result: null,
              error: 'No answer from the server within 90 seconds. The request was stopped — please try again.',
            });
          }
          return;
        }
        if (roleRef.current !== sendRole) return;
        setPendingBoth({
          prompt,
          result: null,
          error: `Network error: ${err instanceof Error ? err.message : String(err)}`,
        });
      } finally {
        clearTimeout(clientTimeout);
        if (abortRef.current === controller) abortRef.current = null;
      }
    },
    [ensureSession, player, setPendingBoth],
  );

  // ---- Switch role: separate session, fresh cookie, stop any running animation
  const changeRole = useCallback(
    (next: RoleId) => {
      if (next === roleRef.current) return;
      roleRef.current = next;
      setRole(next);
      // Cancel any run that is still in flight / animating (its user message was never committed).
      abortRef.current?.abort();
      abortRef.current = null;
      setPendingBoth(null);
      pendingRef.current = null;
      setToast(null);
      // Show this role's own last completed request on the canvas (finished state, replayable),
      // or a clean canvas if the role has no history yet. Sessions never leak into each other.
      const nextSession = sessionsRef.current[next];
      const lastResult = [...nextSession.messages].reverse().find((m) => m.role === 'assistant' && m.result)?.result ?? null;
      if (lastResult) {
        player.load(lastResult, false);
        player.skipToEnd(); // already committed to this role's session → onFinish is a no-op
      } else {
        player.clear();
      }
      lastFocusRef.current = null;
      lastTimelineRef.current = null;
      void ensureSession(next);
    },
    [ensureSession, player, setPendingBoth],
  );

  // ---- Pan / drag ------------------------------------------------------------
  const dragState = useRef<{ id: number; sx: number; sy: number; cx: number; cy: number } | null>(null);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('.chat-card, .chat-reopen, .side-panel, .playback, .top-status, .zoom-ctl, .toast, button, textarea, input, a')) {
      return;
    }
    if (e.button !== 0) return;
    cancelCamAnim();
    dragState.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, cx: camRef.current.x, cy: camRef.current.y };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    setDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragState.current;
    if (!d || d.id !== e.pointerId) return;
    camRef.current = { ...camRef.current, x: d.cx + (e.clientX - d.sx), y: d.cy + (e.clientY - d.sy) };
    applyCam();
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragState.current?.id !== e.pointerId) return;
    dragState.current = null;
    setDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  // Wheel zoom to cursor (non-passive so we can preventDefault)
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('.chat-card, .side-panel, .playback, .messages')) return;
      e.preventDefault();
      cancelCamAnim();
      const rect = el.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const factor = Math.exp(-e.deltaY * 0.0014);
      zoomAt(px, py, Math.max(0.5, Math.min(2, factor)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [cancelCamAnim, zoomAt]);

  // ---- Derived -----------------------------------------------------------------
  const session = sessions[role];
  const healthObj = health === 'error' ? null : health;
  const busy = pending !== null && !pending.error;

  const focusTable = useCallback(
    (id: string) => {
      cancelCamAnim();
      const rect = FOCUS[id];
      if (rect) focusRect(rect, { maxScale: 1.05 });
    },
    [cancelCamAnim, focusRect],
  );

  return (
    <div className="app">
      <div
        ref={viewportRef}
        className={`viewport ${dragging ? 'dragging' : ''}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <World ref={worldRef} player={player} role={role} health={healthObj} />
      </div>

      {!chatCollapsed ? (
        <ChatCard
          role={role}
          session={session}
          busy={busy}
          pending={pending}
          player={player}
          onRoleChange={changeRole}
          onSend={(p) => {
            void send(p);
          }}
          onCancel={cancelPending}
          onCollapse={() => setChatCollapsed(true)}
        />
      ) : (
        <button className="chat-reopen" onClick={() => setChatCollapsed(false)} title="Re-open the chat card">
          🔭 Open chat <span className="count-badge">{ROLES[role].icon} {ROLES[role].label}</span>
        </button>
      )}

      <div className={`top-status ${panelOpen ? 'panel-open' : ''}`}>
        {health === null ? (
          <span className="status-pill">⏳ Checking Gemini key…</span>
        ) : health === 'error' ? (
          <span className="status-pill key-missing">🟡 Gemini status unavailable</span>
        ) : health.keyConfigured ? (
          <span
            className="status-pill key-ok"
            title={`${health.keyCount} key(s) in the server pool, tried in order on any error · Flash: ${health.flashModel} · Pro: ${health.proModel}`}
          >
            🟢 {health.keyCount > 1 ? `${health.keyCount} Gemini keys configured · auto-failover` : 'Gemini key configured'}
          </span>
        ) : (
          <span
            className="status-pill key-missing"
            title="Set GEMINI_API_KEY on the server to enable real calls. Until then every answer is a clearly-labelled simulation."
          >
            🟡 No Gemini key — simulations labelled
          </span>
        )}
        <button
          className="panel-toggle"
          onClick={() => setPanelOpen((v) => !v)}
          title="Audit log, usage & ROI, database explorer & permissions"
        >
          {panelOpen ? '✕ Close panel' : '📜 Audit · usage · DB'}
          <span className="count-badge">{session.audit.length}</span>
        </button>
      </div>

      <SidePanel
        open={panelOpen}
        tab={panelTab}
        onTab={setPanelTab}
        onClose={() => setPanelOpen(false)}
        session={session}
        role={role}
        health={healthObj}
        onFocusTable={(id) => focusTable(id)}
      />

      <div className={`zoom-ctl ${panelOpen ? 'panel-open' : ''}`}>
        <button className="zoom-btn" onClick={() => zoomBy(1.25)} title="Zoom in">
          ＋
        </button>
        <button className="zoom-btn" onClick={() => zoomBy(0.8)} title="Zoom out">
          －
        </button>
        <button
          className="zoom-btn"
          onClick={() => focusRect(FOCUS.start, { maxScale: 0.85, duration: 600 })}
          title="Back to the start of the pipeline"
        >
          🎬 Start
        </button>
        <button
          className="zoom-btn"
          onClick={() => focusRect(FOCUS.pipeline, { maxScale: 0.55, duration: 600 })}
          title="Fit the whole pipeline"
        >
          🧭 Flow
        </button>
        <button
          className="zoom-btn"
          onClick={() => focusRect(FOCUS.world, { maxScale: 0.6, minScale: 0.04, duration: 600 })}
          title="Fit the whole world (pipeline + full database)"
        >
          🌍 World
        </button>
      </div>

      <PlaybackBar player={player} chatCollapsed={chatCollapsed} />

      {toast ? (
        <div className="toast" role="status">
          ⚠️ {toast}
        </div>
      ) : null}
    </div>
  );
}
