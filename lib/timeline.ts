import { colLetter, getTable } from './data';
import { prettyModelName } from './format';
import { FALLBACK_LABEL } from './router';
import type { ModelId, PipelineResult, SelectionRun } from './types';
import { PIPE_IDS, dbPipeId } from './world';

export type PacketKind =
  | 'prompt'
  | 'auth'
  | 'query'
  | 'data'
  | 'redacted'
  | 'call'
  | 'completion'
  | 'denied';

export type SegKind =
  | 'emit'
  | 'gateway'
  | 'denied_return'
  | 'gateway_pass'
  | 'query_down'
  | 'scan'
  | 'data_up'
  | 'pass_through'
  | 'redact'
  | 'router_in'
  | 'route'
  | 'to_model'
  | 'model'
  | 'response'
  | 'deliver';

export interface Segment {
  kind: SegKind;
  t0: number;
  t1: number;
  duration: number;
  label: string;
  focusKey: string;
  packetPathId?: string;
  packetReverse?: boolean;
  packetKind?: PacketKind;
  packetLabel?: string;
  packetSub?: string;
  checkIndex?: number;
  model?: ModelId;
}

export interface Timeline {
  result: PipelineResult;
  segments: Segment[];
  total: number;
  stageCount: number;
}

function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

export function buildTimeline(result: PipelineResult): Timeline {
  const segs: Segment[] = [];
  let t = 0;
  const add = (
    kind: SegKind,
    duration: number,
    label: string,
    focusKey: string,
    extra: Partial<Segment> = {},
  ) => {
    segs.push({ kind, t0: t, t1: t + duration, duration, label, focusKey, ...extra });
    t += duration;
  };

  const isPro = result.model === 'pro';
  const modelKey = isPro ? 'pro' : 'flash';
  const laneName = isPro ? 'Pro lane' : 'Flash lane';
  const exactModel = result.modelName ?? (isPro ? 'gemini-4-hydrogen' : 'gemini-3.5-flash-lite');
  const lanePretty = prettyModelName(exactModel);

  add('emit', 1700, 'Prompt packet leaves the Chat UI', 'gateway', {
    packetPathId: PIPE_IDS.chatToGateway,
    packetKind: 'prompt',
    packetLabel: 'PROMPT',
    packetSub: truncate(result.prompt, 36),
  });

  if (result.denied) {
    add('gateway', 2700, 'API Gateway: verify session → RBAC check → DENIED', 'gateway');
    add('denied_return', 2400, 'Denial packet returns to the Chat UI — no database read', 'gateway', {
      packetPathId: PIPE_IDS.denied,
      packetKind: 'denied',
      packetLabel: 'DENIED',
      packetSub: 'blocked before any DB read',
    });
    add('deliver', 900, 'Chat UI shows the access-denied message', 'chat');
    return { result, segments: segs, total: t, stageCount: segs.length };
  }

  add('gateway', 2500, 'API Gateway: verify session → RBAC check → AUTHORIZED', 'gateway');
  add('gateway_pass', 1700, 'Authorized request travels to the Context Builder', 'context', {
    packetPathId: PIPE_IDS.gatewayToContext,
    packetKind: 'auth',
    packetLabel: 'AUTHORIZED',
    packetSub: `query: ${result.intent.requestedLabel}`,
  });

  const fetchChecks = result.rbac.checks.filter((c) => c.allowed && c.selection);
  if (fetchChecks.length > 0) {
    for (const c of fetchChecks) {
      const checkIndex = result.rbac.checks.indexOf(c);
      const sel = c.selection!;
      const rowNumbers = sel.rows.map((r) => r.rowNumber);
      const rowCount = sel.rows.length;
      const totalCells = sel.rows.reduce((s, r) => s + r.runs.reduce((a, run) => a + (run.endCol - run.startCol + 1), 0), 0);
      // Pace the Excel-style sweep per CELL so every cell is readable, whether
      // the query returns 1 row or the whole table.
      const perCell = totalCells <= 12 ? 250 : totalCells <= 40 ? 190 : totalCells <= 100 ? 115 : totalCells <= 200 ? 80 : 58;
      const scanDur = Math.round(520 + totalCells * perCell);
      const rowList = rowNumbers.length > 8 ? `${rowNumbers.slice(0, 6).join(', ')} … ${rowNumbers[rowNumbers.length - 1]}` : rowNumbers.join(', ');

      add('query_down', 1800, `Query packet → ${c.tableLabel} table (rows ${rowList})`, c.table, {
        packetPathId: dbPipeId(c.table),
        packetKind: 'query',
        packetLabel: 'DB QUERY',
        packetSub: truncate(`${c.requestedLabel}`, 40),
        checkIndex,
      });
      add(
        'scan',
        scanDur,
        `Reading ${c.tableLabel}: Excel-style cell selection (${rowCount} row${rowCount === 1 ? '' : 's'} · ${totalCells} cells)`,
        c.table,
        { checkIndex },
      );
      add('data_up', 2100, `Fetched rows ${rowList} get sucked up to the Context Builder`, 'context', {
        packetPathId: dbPipeId(c.table),
        packetReverse: true,
        packetKind: 'data',
        packetLabel: 'DATA',
        packetSub: `${rowCount} row(s) · ${c.permittedColumns.length} col(s)`,
        checkIndex,
      });
    }
  } else {
    add(
      'pass_through',
      900,
      result.intent.kind === 'permissions'
        ? 'No table rows requested — loading your role’s access policy from the RBAC matrix'
        : 'No database retrieval needed for this question',
      'context',
      { checkIndex: -1 },
    );
  }

  const redacted = result.redactions?.reduce((s, r) => s + r.count, 0) ?? 0;
  add(
    'redact',
    fetchChecks.length ? 1900 : 700,
    fetchChecks.length
      ? redacted > 0
        ? `PII redaction: ${redacted} value(s) masked before anything leaves our servers`
        : 'PII redaction: no PII columns in the permitted rows (0 masked)'
      : 'Building the prompt (no rows to redact)',
    'context',
  );

  const rowCount = fetchChecks.reduce((s, c) => s + c.permittedCount, 0);
  add('router_in', 1700, 'Redacted context + prompt → Model Router', 'router', {
    packetPathId: PIPE_IDS.contextToRouter,
    packetKind: 'redacted',
    packetLabel: 'CONTEXT',
    packetSub: `${rowCount} row(s) · PII masked`,
  });

  add('route', 2300, `Router weighs prompt complexity → ${laneName} · ${lanePretty}`, 'router', { model: result.model });

  add('to_model', 2500, `API call crosses the internet boundary → ${lanePretty}`, modelKey, {
    packetPathId: isPro ? PIPE_IDS.routerToPro : PIPE_IDS.routerToFlash,
    packetKind: 'call',
    packetLabel: 'API CALL',
    packetSub: `to ${exactModel}`,
    model: result.model,
  });

  add(
    'model',
    1900,
    result.live
      ? `${lanePretty} is generating the answer…`
      : `Gemini unavailable (${result.fallbackReason ? FALLBACK_LABEL[result.fallbackReason] : 'error'}) → simulated answer`,
    modelKey,
    { model: result.model },
  );

  add('response', 3000, 'Completion packet crosses back over the boundary → Chat UI', 'chat', {
    packetPathId: isPro ? PIPE_IDS.proReturn : PIPE_IDS.flashReturn,
    packetKind: 'completion',
    packetLabel: 'COMPLETION',
    packetSub: result.live ? `live from ${exactModel}` : 'SIMULATED — not from Gemini',
    model: result.model,
  });

  add('deliver', 700, 'Chat UI renders the answer with model, token & cost badges', 'chat', { model: result.model });

  return { result, segments: segs, total: t, stageCount: segs.length };
}

export function segmentAt(timeline: Timeline, t: number): Segment {
  const tClamped = Math.max(0, Math.min(timeline.total, t));
  for (const s of timeline.segments) {
    if (tClamped < s.t1) return s;
  }
  return timeline.segments[timeline.segments.length - 1];
}

export function segmentIndexAt(timeline: Timeline, t: number): number {
  const tClamped = Math.max(0, Math.min(timeline.total - 0.0001, t));
  for (let i = 0; i < timeline.segments.length; i++) {
    if (tClamped < timeline.segments[i].t1) return i;
  }
  return timeline.segments.length - 1;
}

export function localProgress(seg: Segment, t: number): number {
  return Math.max(0, Math.min(1, (t - seg.t0) / seg.duration));
}

// ---------------------------------------------------------------------------
// Excel-style scan progress
// ---------------------------------------------------------------------------

export interface ScanCell {
  rowNumber: number;
  colIndex: number;
  colLetter: string;
  key: string;
  value: string;
}

export interface ScanRow {
  rowNumber: number;
  runs: SelectionRun[];
  cells: ScanCell[];
}

export interface ScanPlan {
  rows: ScanRow[];
  flat: ScanCell[];
  totalCells: number;
}

export function buildScanPlan(result: PipelineResult, checkIndex: number): ScanPlan | null {
  const check = result.rbac.checks[checkIndex];
  if (!check || !check.allowed || !check.selection) return null;
  const table = getTable(check.table);
  const rowByNumber = new Map(check.rows.map((r) => [r.rowNumber, r]));

  const rows: ScanRow[] = check.selection.rows.map((selRow) => {
    const accessRow = rowByNumber.get(selRow.rowNumber);
    const cells: ScanCell[] = [];
    for (const run of selRow.runs) {
      for (let c = run.startCol; c <= run.endCol; c++) {
        const key = table.columns[c - 1]?.key ?? '';
        const raw = accessRow?.values[key];
        cells.push({
          rowNumber: selRow.rowNumber,
          colIndex: c,
          colLetter: colLetter(c),
          key,
          value: raw === undefined ? '' : String(raw),
        });
      }
    }
    return { rowNumber: selRow.rowNumber, runs: selRow.runs, cells };
  });

  const flat = rows.flatMap((r) => r.cells);
  return { rows, flat, totalCells: flat.length };
}

export interface ScanProgress {
  active: boolean;
  done: boolean;
  activeCell: ScanCell | null;
  activeIndex: number;
  totalCells: number;
  activeRowNumber: number | null;
  rowsRead: number;
  totalRows: number;
  /** Rows already fully read (before the active row) — used for the persistent highlight. */
  completedRowNumbers: number[];
  /** Cells already read in the active row, up to and including the active cell. */
  activeRowCellsRead: number;
}

const SCAN_START = 0.07;
const SCAN_END = 0.93;

export function computeScan(plan: ScanPlan, segProgress: number): ScanProgress {
  const total = plan.totalCells;
  const totalRows = plan.rows.length;
  if (segProgress < SCAN_START) {
    return {
      active: false,
      done: false,
      activeCell: null,
      activeIndex: -1,
      totalCells: total,
      activeRowNumber: null,
      rowsRead: 0,
      totalRows,
      completedRowNumbers: [],
      activeRowCellsRead: 0,
    };
  }
  const elapsed = Math.min(1, (segProgress - SCAN_START) / (SCAN_END - SCAN_START));
  if (elapsed >= 1) {
    return {
      active: false,
      done: true,
      activeCell: null,
      activeIndex: total,
      totalCells: total,
      activeRowNumber: null,
      rowsRead: totalRows,
      totalRows,
      completedRowNumbers: plan.rows.map((r) => r.rowNumber),
      activeRowCellsRead: 0,
    };
  }
  const pos = elapsed * total;
  const idx = Math.min(total - 1, Math.floor(pos));
  const cell = plan.flat[idx];
  let completed = 0;
  let activeRowCellsRead = 0;
  const completedRowNumbers: number[] = [];
  for (const row of plan.rows) {
    if (row.cells.length <= completed) {
      completedRowNumbers.push(row.rowNumber);
      completed += row.cells.length;
    } else break;
  }
  const activeRow = plan.rows.find((r) => r.rowNumber === cell.rowNumber);
  if (activeRow) {
    activeRowCellsRead = activeRow.cells.findIndex((c) => c === cell) + 1;
  }
  const rowsRead = completedRowNumbers.length;
  return {
    active: true,
    done: false,
    activeCell: cell,
    activeIndex: idx,
    totalCells: total,
    activeRowNumber: cell.rowNumber,
    rowsRead,
    totalRows,
    completedRowNumbers,
    activeRowCellsRead,
  };
}

/** Which runs of a given row have been fully or partly read. */
export function rowRunsState(row: ScanRow, cellsReadInRow: number, full: boolean): { run: SelectionRun; startCol: number; endCol: number; state: 'done' | 'partial' }[] {
  if (full) return row.runs.map((run) => ({ run, startCol: run.startCol, endCol: run.endCol, state: 'done' as const }));
  const out: { run: SelectionRun; startCol: number; endCol: number; state: 'done' | 'partial' }[] = [];
  let remaining = cellsReadInRow;
  for (const run of row.runs) {
    const len = run.endCol - run.startCol + 1;
    if (remaining <= 0) break;
    if (remaining >= len) {
      out.push({ run, startCol: run.startCol, endCol: run.endCol, state: 'done' });
      remaining -= len;
    } else {
      out.push({ run, startCol: run.startCol, endCol: run.startCol + remaining - 1, state: 'partial' });
      remaining = 0;
    }
  }
  return out;
}
