import { TABLE_ORDER, getTable } from './data';
import type { TableId } from './types';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const SHEET = {
  titleH: 44,
  letterH: 18,
  colHeaderH: 28,
  rowH: 30,
  /** title + column letters + column names */
  headerTotal: 44 + 18 + 28,
  gutterW: 34,
  border: 2,
};

export function sheetWidth(id: TableId): number {
  return SHEET.gutterW + getTable(id).columns.reduce((s, c) => s + c.width, 0) + SHEET.border;
}

export function sheetHeight(id: TableId): number {
  return SHEET.headerTotal + getTable(id).rows.length * SHEET.rowH + SHEET.border;
}

/** Left offset (inside the sheet card) of a 1-based column, accounting for the row gutter. */
export function colLeft(id: TableId, colIndex1: number): number {
  const cols = getTable(id).columns;
  let x = 1 + SHEET.gutterW;
  for (let i = 0; i < colIndex1 - 1; i++) x += cols[i]?.width ?? 0;
  return x;
}

export function colWidth(id: TableId, colIndex1: number): number {
  return getTable(id).columns[colIndex1 - 1]?.width ?? 0;
}

/** Bounding box of a spreadsheet cell range, relative to the sheet card. */
export function cellRect(id: TableId, startCol: number, endCol: number, rowNumber: number): { left: number; top: number; width: number; height: number } {
  const left = colLeft(id, startCol);
  let width = 0;
  for (let c = startCol; c <= endCol; c++) width += colWidth(id, c);
  return {
    left,
    top: SHEET.headerTotal + (rowNumber - 2) * SHEET.rowH,
    width,
    height: SHEET.rowH,
  };
}

// ---------------------------------------------------------------------------
// Main pipeline machines (world coordinates, y down)
// ---------------------------------------------------------------------------

export const MACHINES = {
  chat: { x: 110, y: 470, w: 380, h: 300 },
  gateway: { x: 780, y: 440, w: 430, h: 360 },
  context: { x: 1530, y: 440, w: 430, h: 360 },
  router: { x: 2320, y: 440, w: 430, h: 360 },
  flash: { x: 4460, y: 220, w: 430, h: 290 },
  pro: { x: 4460, y: 800, w: 430, h: 290 },
} satisfies Record<string, Rect>;

export type MachineId = keyof typeof MACHINES;

export const BOUNDARY_X = 4250;
export const RETURN_Y = 110;
export const BUS_Y = 1230;
export const GRID_X = [300, 1520, 2740];
export const GRID_TOP = 1560;
export const GRID_GAP_Y = 90;
export const GRID_COLS = 3;

// ---------------------------------------------------------------------------
// Database vault layout: tables flow in a 3-column grid
// ---------------------------------------------------------------------------

interface TablePlacement {
  col: number;
  row: number;
}

const placements: Record<string, TablePlacement> = {};
const rowHeights: number[] = [];

TABLE_ORDER.forEach((id, i) => {
  const col = i % GRID_COLS;
  const row = Math.floor(i / GRID_COLS);
  placements[id] = { col, row };
  rowHeights[row] = Math.max(rowHeights[row] ?? 0, sheetHeight(id) + SHEET.border);
});

const rowTop: number[] = [];
{
  let y = GRID_TOP;
  for (let r = 0; r < rowHeights.length; r++) {
    rowTop[r] = y;
    y += rowHeights[r] + GRID_GAP_Y;
  }
}

export const TABLE_RECTS: Record<TableId, Rect> = TABLE_ORDER.reduce(
  (acc, id) => {
    const p = placements[id];
    acc[id] = { x: GRID_X[p.col], y: rowTop[p.row], w: sheetWidth(id), h: sheetHeight(id) };
    return acc;
  },
  {} as Record<TableId, Rect>,
);

const maxTableBottom = Math.max(...TABLE_ORDER.map((id) => TABLE_RECTS[id].y + TABLE_RECTS[id].h));

export const VAULT: Rect = { x: 170, y: 1070, w: 3900, h: maxTableBottom + 70 - 1070 };

export const WORLD = { w: 5450, h: VAULT.y + VAULT.h + 150 };

export function tableColumn(id: TableId): number {
  return placements[id].col;
}

export function tableGutterX(id: TableId): number {
  return GRID_X[placements[id].col] - 28;
}

// ---------------------------------------------------------------------------
// Pipes
// ---------------------------------------------------------------------------

export const PIPE_IDS = {
  chatToGateway: 'pipe-chat-gateway',
  gatewayToContext: 'pipe-gateway-context',
  contextToRouter: 'pipe-context-router',
  routerToFlash: 'pipe-router-flash',
  routerToPro: 'pipe-router-pro',
  flashReturn: 'pipe-flash-return',
  proReturn: 'pipe-pro-return',
  denied: 'pipe-denied',
  dbTrunk: 'pipe-db-trunk',
  dbBus: 'pipe-db-bus',
} as const;

export function dbPipeId(id: TableId): string {
  return `pipe-db-${id}`;
}

/** Rounded orthogonal path through a list of points. */
export function orthPath(points: [number, number][], r = 18): string {
  const pts = points.filter((p, i) => i === 0 || Math.abs(p[0] - points[i - 1][0]) > 0.01 || Math.abs(p[1] - points[i - 1][1]) > 0.01);
  if (pts.length < 2) return '';
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1];
    const [cx, cy] = pts[i];
    const [nx, ny] = pts[i + 1];
    const inLen = Math.hypot(cx - px, cy - py);
    const outLen = Math.hypot(nx - cx, ny - cy);
    const rr = Math.min(r, inLen / 2, outLen / 2);
    const inX = cx - ((cx - px) / inLen) * rr;
    const inY = cy - ((cy - py) / inLen) * rr;
    const outX = cx + ((nx - cx) / outLen) * rr;
    const outY = cy + ((ny - cy) / outLen) * rr;
    d += ` L ${inX} ${inY} Q ${cx} ${cy} ${outX} ${outY}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last[0]} ${last[1]}`;
  return d;
}

export function dbPathForTable(id: TableId): string {
  const rect = TABLE_RECTS[id];
  const gutter = tableGutterX(id);
  const entryX = rect.x + 52;
  const contextCenterX = MACHINES.context.x + MACHINES.context.w / 2;
  return orthPath(
    [
      [contextCenterX, MACHINES.context.y + MACHINES.context.h],
      [contextCenterX, BUS_Y],
      [gutter, BUS_Y],
      [gutter, rect.y - 30],
      [entryX, rect.y - 30],
      [entryX, rect.y],
    ],
    20,
  );
}

const chatRight = MACHINES.chat.x + MACHINES.chat.w;
const gatewayLeft = MACHINES.gateway.x;
const gatewayRight = MACHINES.gateway.x + MACHINES.gateway.w;
const contextLeft = MACHINES.context.x;
const contextRight = MACHINES.context.x + MACHINES.context.w;
const routerLeft = MACHINES.router.x;
const routerRight = MACHINES.router.x + MACHINES.router.w;
const MAIN_Y = 620;

export const PIPES: { id: string; d: string; color: string; label: string; labelAt: [number, number]; kind: 'main' | 'db' | 'deny' }[] = [
  {
    id: PIPE_IDS.chatToGateway,
    d: `M ${chatRight} ${MAIN_Y} L ${gatewayLeft + 10} ${MAIN_Y}`,
    color: '#FF8FBF',
    label: '1 · prompt (user text)',
    labelAt: [560, 584],
    kind: 'main',
  },
  {
    id: PIPE_IDS.gatewayToContext,
    d: `M ${gatewayRight} ${MAIN_Y} L ${contextLeft + 10} ${MAIN_Y}`,
    color: '#FFD43B',
    label: '2 · authorized request + query',
    labelAt: [1318, 584],
    kind: 'main',
  },
  {
    id: PIPE_IDS.contextToRouter,
    d: `M ${contextRight} ${MAIN_Y} L ${routerLeft + 10} ${MAIN_Y}`,
    color: '#8FD3FF',
    label: '3 · redacted context + prompt',
    labelAt: [2090, 584],
    kind: 'main',
  },
  {
    id: PIPE_IDS.routerToFlash,
    d: orthPath(
      [
        [routerRight, 590],
        [3150, 590],
        [3150, 365],
        [MACHINES.flash.x + 10, 365],
      ],
      36,
    ),
    color: '#9BE8C8',
    label: '4a · external call · Flash lane',
    labelAt: [3640, 300],
    kind: 'main',
  },
  {
    id: PIPE_IDS.routerToPro,
    d: orthPath(
      [
        [routerRight, 670],
        [3150, 670],
        [3150, 945],
        [MACHINES.pro.x + 10, 945],
      ],
      36,
    ),
    color: '#FFB067',
    label: '4b · external call · Pro lane',
    labelAt: [3640, 1010],
    kind: 'main',
  },
  {
    // Drawn first so the shared trunk (from the Flash lane back to the Chat UI)
    // is painted in the sky-blue completion colour on top of it.
    id: PIPE_IDS.proReturn,
    d: orthPath(
      [
        [MACHINES.pro.x + MACHINES.pro.w, 945],
        [5230, 945],
        [5230, RETURN_Y],
        [MACHINES.flash.x + MACHINES.flash.w / 2, RETURN_Y],
        [MACHINES.chat.x + MACHINES.chat.w / 2, RETURN_Y],
        [MACHINES.chat.x + MACHINES.chat.w / 2, MACHINES.chat.y],
      ],
      44,
    ),
    color: '#FFB067',
    label: '5 · completion (text) returns to the UI',
    labelAt: [2560, 76],
    kind: 'main',
  },
  {
    id: PIPE_IDS.flashReturn,
    d: orthPath(
      [
        [MACHINES.flash.x + MACHINES.flash.w / 2, MACHINES.flash.y],
        [MACHINES.flash.x + MACHINES.flash.w / 2, RETURN_Y],
        [MACHINES.chat.x + MACHINES.chat.w / 2, RETURN_Y],
        [MACHINES.chat.x + MACHINES.chat.w / 2, MACHINES.chat.y],
      ],
      44,
    ),
    color: '#8FD3FF',
    label: '5 · completion (text) returns to the UI',
    labelAt: [2560, 76],
    kind: 'main',
  },
  {
    id: PIPE_IDS.denied,
    d: `M ${gatewayLeft} 705 L ${chatRight} 705`,
    color: '#FF6B6B',
    label: 'denied → back to UI (no data)',
    labelAt: [635, 736],
    kind: 'deny',
  },
  {
    id: PIPE_IDS.dbTrunk,
    d: `M ${MACHINES.context.x + MACHINES.context.w / 2} ${MACHINES.context.y + MACHINES.context.h} L ${MACHINES.context.x + MACHINES.context.w / 2} ${BUS_Y}`,
    color: '#B197FC',
    label: 'DB query ⇄ permitted rows',
    labelAt: [1790, 980],
    kind: 'db',
  },
  {
    id: PIPE_IDS.dbBus,
    d: `M ${GRID_X[0] - 28} ${BUS_Y} L ${GRID_X[2] - 28} ${BUS_Y}`,
    color: '#B197FC',
    label: 'table manifold',
    labelAt: [900, 1214],
    kind: 'db',
  },
];

export const ALL_PIPE_PATHS: { id: string; d: string; color: string }[] = [
  ...PIPES.map((p) => ({ id: p.id, d: p.d, color: p.color })),
  ...TABLE_ORDER.map((id) => ({ id: dbPipeId(id), d: dbPathForTable(id), color: '#B197FC' })),
];

// ---------------------------------------------------------------------------
// Camera focus rectangles
// ---------------------------------------------------------------------------

function padRect(r: Rect, pad: number): Rect {
  return { x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 };
}

export const FOCUS: Record<string, Rect> = {
  chat: padRect(MACHINES.chat, 90),
  gateway: padRect(MACHINES.gateway, 110),
  context: padRect(MACHINES.context, 110),
  router: padRect(MACHINES.router, 110),
  flash: padRect(MACHINES.flash, 110),
  pro: padRect(MACHINES.pro, 110),
  ...Object.fromEntries(TABLE_ORDER.map((id) => [id, padRect(TABLE_RECTS[id], 70)])),
  pipeline: { x: 60, y: 30, w: 5150, h: 1000 },
  world: { x: 0, y: 0, w: WORLD.w, h: WORLD.h },
  start: { x: 50, y: 20, w: 1300, h: 1060 },
  db: { x: VAULT.x - 20, y: MACHINES.context.y, w: VAULT.w + 40, h: VAULT.y + VAULT.h - MACHINES.context.y + 30 },
};
