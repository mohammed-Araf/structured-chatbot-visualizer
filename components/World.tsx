'use client';

import { forwardRef, memo } from 'react';
import { DATASET_STATS, getTable } from '@/lib/data';
import type { Player } from '@/lib/player';
import { localProgress, segmentAt, type Segment, type SegKind } from '@/lib/timeline';
import type { HealthResult, ModelId, PipelineResult, RoleId, TableId } from '@/lib/types';
import { ALL_PIPE_PATHS, BOUNDARY_X, PIPES, PIPE_IDS, WORLD, dbPipeId } from '@/lib/world';
import { DatabaseVault, type DeniedInfo, type ScanInfo } from './DatabaseVault';
import {
  ChatMachine,
  ContextMachine,
  GatewayMachine,
  ModelMachine,
  RouterMachine,
  type ContextPhase,
  type GatewayPhase,
  type ModelPhase,
  type RouterPhase,
} from './Machines';
import { PacketsLayer } from './PacketsLayer';
import { usePlayerVersion } from './usePlayer';

const PIPE_PATH_MAP: Record<string, string> = Object.fromEntries(ALL_PIPE_PATHS.map((p) => [p.id, p.d]));

function isThinPipe(id: string): boolean {
  return id.startsWith('pipe-db-');
}

const PipesLayer = memo(function PipesLayer({ flowIds }: { flowIds: string }) {
  const flows = flowIds ? flowIds.split(',') : [];
  const seen = new Set<string>();
  const flowPaths = flows.filter((id) => {
    if (seen.has(id) || !PIPE_PATH_MAP[id]) return false;
    seen.add(id);
    return true;
  });

  return (
    <svg className="pipes-svg" width={WORLD.w} height={WORLD.h} viewBox={`0 0 ${WORLD.w} ${WORLD.h}`} aria-hidden="true">
      {ALL_PIPE_PATHS.map((p) => {
        const thin = isThinPipe(p.id);
        return (
          <g key={p.id} data-pipe={p.id}>
            <path d={p.d} fill="none" stroke="#2b2140" strokeWidth={thin ? 20 : 36} strokeLinecap="round" strokeLinejoin="round" />
            <path d={p.d} fill="none" stroke={p.color} strokeWidth={thin ? 13 : 27} strokeLinecap="round" strokeLinejoin="round" />
            <path d={p.d} fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth={thin ? 3 : 5} strokeLinecap="round" strokeLinejoin="round" />
          </g>
        );
      })}
      {flowPaths.map((id) => (
        <path
          key={`flow-${id}`}
          d={PIPE_PATH_MAP[id]}
          fill="none"
          stroke="#ffffff"
          strokeWidth={isThinPipe(id) ? 6 : 10}
          strokeLinecap="round"
          className="pipe-flow"
          opacity={0.95}
        />
      ))}
    </svg>
  );
});

const PIPE_LABELS = (() => {
  const seen = new Set<string>();
  return PIPES.filter((p) => {
    const key = `${p.label}@${p.labelAt.join(',')}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
})();

const BLOBS: { x: number; y: number; size: number; color: string }[] = [
  { x: 3260, y: 60, size: 460, color: '#ffe1ef' },
  { x: 120, y: 880, size: 320, color: '#fff3c2' },
  { x: 3980, y: 760, size: 300, color: '#dcf3ff' },
  { x: 980, y: 1000, size: 260, color: '#e7ddff' },
];

function activePipeIds(seg: Segment | null, result: PipelineResult | null): string[] {
  if (!seg) return [];
  switch (seg.kind) {
    case 'emit':
      return [PIPE_IDS.chatToGateway];
    case 'denied_return':
      return [PIPE_IDS.denied];
    case 'gateway_pass':
      return [PIPE_IDS.gatewayToContext];
    case 'query_down':
    case 'scan':
    case 'data_up': {
      const check = result && seg.checkIndex != null ? result.rbac.checks[seg.checkIndex] : null;
      return check ? [dbPipeId(check.table), PIPE_IDS.dbTrunk, PIPE_IDS.dbBus] : [];
    }
    case 'router_in':
      return [PIPE_IDS.contextToRouter];
    case 'to_model':
      return [seg.model === 'pro' ? PIPE_IDS.routerToPro : PIPE_IDS.routerToFlash];
    case 'response':
      return [seg.model === 'pro' ? PIPE_IDS.proReturn : PIPE_IDS.flashReturn];
    default:
      return [];
  }
}

export interface WorldProps {
  player: Player;
  role: RoleId;
  health: HealthResult | null;
}

export const World = forwardRef<HTMLDivElement, WorldProps>(function World({ player, role, health }, ref) {
  // Re-render the world on every animation tick; heavy children are memoised.
  usePlayerVersion(player);

  const tl = player.timeline;
  const t = player.t;
  const seg: Segment | null = tl ? segmentAt(tl, t) : null;
  const p = tl && seg ? localProgress(seg, t) : 0;
  const result: PipelineResult | null = tl?.result ?? null;
  const segKind: SegKind | null = seg?.kind ?? null;

  const segOf = (kind: SegKind): Segment | null => tl?.segments.find((s) => s.kind === kind) ?? null;
  const gwSeg = segOf('gateway');

  // ---- Gateway phase --------------------------------------------------------
  let gatewayPhase: GatewayPhase = 'idle';
  if (result && gwSeg && t >= gwSeg.t0) {
    const gp = (t - gwSeg.t0) / gwSeg.duration;
    if (gp < 0.3) gatewayPhase = 'auth';
    else if (gp < 0.82) gatewayPhase = 'rbac';
    else if (t < gwSeg.t1) gatewayPhase = 'verdict';
    else gatewayPhase = result.denied ? 'denied' : 'allowed';
  }

  // ---- Active table / scan / denied highlights ------------------------------
  let activeTable: TableId | null = null;
  let scanInfo: ScanInfo | null = null;
  let deniedInfo: DeniedInfo | null = null;

  if (result && seg) {
    if ((seg.kind === 'query_down' || seg.kind === 'scan' || seg.kind === 'data_up') && seg.checkIndex != null) {
      const check = result.rbac.checks[seg.checkIndex];
      activeTable = check?.table ?? null;
      if (activeTable && seg.kind === 'scan') {
        scanInfo = { table: activeTable, checkIndex: seg.checkIndex, segKind: 'scan', progress: p };
      } else if (activeTable && seg.kind === 'data_up') {
        scanInfo = { table: activeTable, checkIndex: seg.checkIndex, segKind: 'data_up', progress: p };
      }
    }
    if (result.denied && gwSeg && t >= gwSeg.t0 + gwSeg.duration * 0.82) {
      const idx = result.rbac.checks.findIndex((c) => !c.allowed);
      if (idx >= 0) {
        activeTable = result.rbac.checks[idx].table;
        deniedInfo = { table: activeTable, checkIndex: idx };
      }
    }
  }

  // ---- Context builder phase -------------------------------------------------
  let contextPhase: ContextPhase = 'idle';
  if (result && !result.denied && seg) {
    const routerInSeg = segOf('router_in');
    switch (seg.kind) {
      case 'query_down':
        contextPhase = 'querying';
        break;
      case 'scan':
        contextPhase = 'waiting';
        break;
      case 'data_up':
        contextPhase = 'receiving';
        break;
      case 'pass_through':
        contextPhase = 'pass';
        break;
      case 'redact':
        contextPhase = 'redacting';
        break;
      case 'router_in':
        contextPhase = 'sending';
        break;
      default:
        if (routerInSeg && t >= routerInSeg.t1) contextPhase = 'done';
    }
  }
  let contextTableLabel: string | null = null;
  if (activeTable) contextTableLabel = getTable(activeTable).label;
  else if (result) {
    const labels = result.rbac.checks.filter((c) => c.allowed && c.selection).map((c) => c.tableLabel);
    if (labels.length) contextTableLabel = labels.join(' + ');
  }

  // ---- Router phase ----------------------------------------------------------
  let routerPhase: RouterPhase = 'idle';
  if (result && seg) {
    if (result.denied) {
      if (gwSeg && t >= gwSeg.t1) routerPhase = 'blocked';
    } else if (seg.kind === 'router_in') routerPhase = 'receiving';
    else if (seg.kind === 'route') routerPhase = 'deciding';
    else if (seg.kind === 'to_model' || seg.kind === 'model' || seg.kind === 'response' || seg.kind === 'deliver') routerPhase = 'decided';
  }
  const routeReached = routerPhase === 'decided';

  // ---- Model lanes -----------------------------------------------------------
  const lanePhase = (lane: ModelId): ModelPhase => {
    if (!result || result.denied || result.model !== lane || !seg) return 'idle';
    if (seg.kind === 'to_model') return 'incoming';
    if (seg.kind === 'model') return p < 0.72 ? 'thinking' : 'replied';
    if (seg.kind === 'response' || seg.kind === 'deliver') return 'sent';
    return 'idle';
  };
  const laneDimmed = (lane: ModelId): boolean => {
    if (!result) return false;
    if (result.denied) return Boolean(gwSeg && t >= gwSeg.t1);
    return routeReached && result.model !== lane;
  };

  // ---- Chat machine ----------------------------------------------------------
  let chatActive = false;
  let chatStatus = 'idle — waiting for a prompt';
  if (seg) {
    if (seg.kind === 'emit') {
      chatActive = true;
      chatStatus = 'prompt packet left → travelling to the gateway';
    } else if (seg.kind === 'deliver') {
      chatActive = true;
      chatStatus = result?.denied ? 'denial delivered to chat ⛔' : 'answer delivered to chat ✓';
    } else if (result) {
      chatStatus = 'pipeline running — follow the highlighted machine';
    }
  }
  if (tl && t >= tl.total && result) {
    chatStatus = result.denied ? 'last request denied at the gateway ⛔' : 'last answer delivered ✓';
  }

  const flowIds = activePipeIds(seg, result).join(',');
  const boundaryX = BOUNDARY_X;

  return (
    <div className="world" ref={ref} style={{ width: WORLD.w, height: WORLD.h }}>
      {/* soft decorative blobs */}
      {BLOBS.map((b, i) => (
        <div
          key={i}
          className="blob"
          style={{ left: b.x, top: b.y, width: b.size, height: b.size, background: b.color }}
        />
      ))}

      {/* zones */}
      <div className="zone zone-internal" />
      <div className="zone zone-external" />
      <div className="zone-caption internal">🏠 Internal · our servers + private database</div>
      <div className="zone-caption external">☁️ External · Google Gemini API via public internet</div>
      <div className="boundary-line" style={{ left: boundaryX }} />
      <div className="boundary-tag top" style={{ left: boundaryX + 10 }}>
        internet boundary
      </div>
      <div className="boundary-tag" style={{ left: boundaryX + 10, top: 2050 }}>
        internal ⇄ external
      </div>

      <PipesLayer flowIds={flowIds} />

      {/* pipe labels */}
      {PIPE_LABELS.map((pl) => (
        <div key={pl.id + pl.label} className="pipe-label" style={{ left: pl.labelAt[0], top: pl.labelAt[1] }}>
          <i style={{ background: pl.color }} />
          {pl.label}
        </div>
      ))}

      {/* database vault */}
      <DatabaseVault
        result={result}
        activeTable={activeTable}
        scan={scanInfo}
        denied={deniedInfo}
        stats={{ tables: DATASET_STATS.tables, rows: DATASET_STATS.rows, columns: DATASET_STATS.columns }}
      />

      {/* machines */}
      <ChatMachine role={role} active={chatActive} status={chatStatus} />

      <GatewayMachine phase={gatewayPhase} result={result} role={role} />

      <ContextMachine phase={contextPhase} result={result} activeTableLabel={contextTableLabel} />

      <RouterMachine phase={routerPhase} result={result} progress={seg?.kind === 'route' ? p : 0} />

      <ModelMachine lane="flash" phase={lanePhase('flash')} result={result} health={health} dimmed={laneDimmed('flash')} />
      <ModelMachine lane="pro" phase={lanePhase('pro')} result={result} health={health} dimmed={laneDimmed('pro')} />

      {/* moving packet */}
      <PacketsLayer seg={seg} progress={p} />
    </div>
  );
});
