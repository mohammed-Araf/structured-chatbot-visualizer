'use client';

import { fmtClock } from '@/lib/format';
import type { Player } from '@/lib/player';
import { segmentAt, type SegKind } from '@/lib/timeline';
import { usePlayerVersion } from './usePlayer';

const SEG_COLOR: Record<SegKind, string> = {
  emit: '#ff8fbf',
  deliver: '#ff8fbf',
  gateway: '#ffcf33',
  gateway_pass: '#ffcf33',
  denied_return: '#ff6b6b',
  query_down: '#9b7bff',
  scan: '#9b7bff',
  data_up: '#9b7bff',
  pass_through: '#9b7bff',
  redact: '#38a9ff',
  router_in: '#38a9ff',
  route: '#ff8a3d',
  to_model: '#2fbf8f',
  model: '#2fbf8f',
  response: '#38a9ff',
};

const SPEEDS = [1, 1.5, 2, 4];

export function PlaybackBar({ player, chatCollapsed }: { player: Player; chatCollapsed: boolean }) {
  usePlayerVersion(player);

  const tl = player.timeline;
  const t = player.t;
  const seg = tl ? segmentAt(tl, t) : null;
  const idx = tl && seg ? tl.segments.indexOf(seg) : -1;
  const finished = Boolean(tl && player.finished && t >= tl.total);

  const onTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!tl) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    player.seek(frac * tl.total);
  };

  return (
    <div className={`playback ${chatCollapsed ? 'chat-collapsed' : ''}`} role="group" aria-label="Animation playback controls">
      <button className="pb-btn" onClick={() => player.stepBackward()} disabled={!tl} title="Previous stage">
        ⏮
      </button>
      <button
        className="pb-btn primary"
        onClick={() => player.toggle()}
        disabled={!tl}
        title={player.playing ? 'Pause animation' : 'Play animation'}
        aria-label={player.playing ? 'Pause' : 'Play'}
      >
        {player.playing ? '⏸' : '▶'}
      </button>
      <button className="pb-btn" onClick={() => player.stepForward()} disabled={!tl || finished} title="Step to next stage">
        ⏭
      </button>

      {tl ? (
        <div className="pb-main">
          <div className="pb-status">
            <span className="pb-stage">
              {finished ? '✅ Finished' : player.playing ? '▶ Playing' : '⏸ Paused'} · Stage {idx + 1}/{tl.segments.length}:{' '}
              {seg?.label ?? ''}
            </span>
            <span className="pb-time">
              {fmtClock(t)} / {fmtClock(tl.total)}
            </span>
          </div>
          <div className="pb-track" onClick={onTrackClick} title="Click to seek">
            {tl.segments.map((s, i) => (
              <div
                key={i}
                className="pb-seg"
                style={{
                  flexGrow: s.duration,
                  flexBasis: 0,
                  background: SEG_COLOR[s.kind],
                  opacity: t >= s.t1 ? 1 : t >= s.t0 ? 0.8 : 0.35,
                }}
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="pb-empty">▶ Send a prompt — the pipeline animates here stage by stage.</div>
      )}

      <button className="pb-btn" onClick={() => player.restart()} disabled={!tl} title="Restart animation">
        ↺
      </button>
      <button className="pb-btn" onClick={() => player.skipToEnd()} disabled={!tl || finished} title="Skip to end (reveal answer)">
        ⏩
      </button>

      <div className="pb-speed" role="group" aria-label="Animation speed">
        {SPEEDS.map((sp) => (
          <button key={sp} className={player.speed === sp ? 'on' : ''} onClick={() => player.setSpeed(sp)} title={`${sp}× speed`}>
            {sp}×
          </button>
        ))}
      </div>

      <button
        className={`pb-follow ${player.followCam ? 'on' : ''}`}
        onClick={() => player.setFollowCam(!player.followCam)}
        title="Camera follows the active stage"
      >
        🎥 Follow {player.followCam ? 'on' : 'off'}
      </button>
    </div>
  );
}
