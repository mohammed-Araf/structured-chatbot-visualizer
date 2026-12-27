'use client';

import { Fragment, memo } from 'react';
import { TABLE_ORDER, colLetter, getTable } from '@/lib/data';
import { cellDisplay, clamp, truncate } from '@/lib/format';
import { buildScanPlan, computeScan, rowRunsState } from '@/lib/timeline';
import type { PipelineResult, TableId } from '@/lib/types';
import { SHEET, TABLE_RECTS, VAULT, cellRect, colLeft, colWidth } from '@/lib/world';


export interface ScanInfo {
  table: TableId;
  checkIndex: number;
  segKind: 'scan' | 'data_up';
  progress: number;
}

export interface DeniedInfo {
  table: TableId;
  checkIndex: number;
}

interface VaultProps {
  result: PipelineResult | null;
  activeTable: TableId | null;
  scan: ScanInfo | null;
  denied: DeniedInfo | null;
  stats: { tables: number; rows: number; columns: number };
}

interface SheetProps {
  id: TableId;
  active: boolean;
  result: PipelineResult | null;
  scan: ScanInfo | null;
  denied: DeniedInfo | null;
}

const SENS_ORDER = ['Public', 'Internal', 'Confidential', 'Restricted'] as const;

const TableSheet = memo(function TableSheet({ id, active, result, scan, denied }: SheetProps) {
  const table = getTable(id);
  const rect = TABLE_RECTS[id];

  let check = null;
  let plan = null;
  if (scan && result) {
    check = result.rbac.checks[scan.checkIndex] ?? null;
    plan = buildScanPlan(result, scan.checkIndex);
  }
  const scanActive = Boolean(scan && check && plan);
  const sp = scanActive && plan && scan ? computeScan(plan, scan.segKind === 'data_up' ? 1 : scan.progress) : null;
  const fade = scan && scan.segKind === 'data_up' ? Math.max(0, 1 - scan.progress) : 1;

  const deniedCheck = denied && result ? result.rbac.checks[denied.checkIndex] ?? null : null;

  return (
    <div
      className={`sheet ${active ? 'active' : ''} ${deniedCheck ? 'denied' : ''}`}
      style={{
        // TABLE_RECTS are world coordinates; the sheet lives inside the vault card,
        // so its CSS offsets are relative to the vault's top-left corner.
        left: rect.x - VAULT.x,
        top: rect.y - VAULT.y,
        width: rect.w,
        height: rect.h,
        // soft tint derived from the table accent
        ['--sheet-soft' as string]: `${table.accent}30`,
      }}
      data-table={id}
    >
      <div className="sheet-title">
        <span className="tbl-icon">{table.icon}</span>
        <span>{table.label}</span>
        <span className="tbl-count">
          · {table.rows.length} rows × {table.columns.length} cols
        </span>
        <span className={`sens-pill sens-${table.sensitivity}`}>{table.sensitivity}</span>
      </div>

      {/* Excel-style column letters */}
      <div className="xl-row letters">
        <div className="xl-corner" />
        {table.columns.map((c, i) => (
          <div key={c.key} className="xl-letter" style={{ width: c.width }}>
            {colLetter(i + 1)}
          </div>
        ))}
      </div>

      {/* Header row = spreadsheet row 1 */}
      <div className="xl-row names">
        <div className="xl-gutter">1</div>
        {table.columns.map((c) => (
          <div
            key={c.key}
            className={`xl-cell ${c.align === 'right' ? 'right' : ''}`}
            style={{ width: c.width }}
            title={`${c.label}${c.pii ? ' · PII column' : ''}`}
          >
            {c.label}
            {c.pii ? <span style={{ marginLeft: 3, fontSize: 9 }}>🔒</span> : null}
          </div>
        ))}
      </div>

      {/* Data rows start at spreadsheet row 2 */}
      {table.rows.map((row, ri) => (
        <div key={ri} className="xl-row data">
          <div className="xl-gutter">{ri + 2}</div>
          {table.columns.map((c) => {
            const v = row[c.key];
            return (
              <div
                key={c.key}
                className={`xl-cell ${c.align === 'right' ? 'right' : ''}`}
                style={{ width: c.width }}
                title={String(v)}
              >
                {typeof v === 'number' ? cellDisplay(c.key, v) : v}
              </div>
            );
          })}
        </div>
      ))}

      {/* Scan / fetch overlay */}
      {scanActive && check && plan && sp && scan && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            opacity: fade,
            transform: `translateY(${-(1 - fade) * 12}px)`,
          }}
        >
          {/* Column-level RBAC blocks */}
          {check.selection!.hiddenCols.map((col) => (
            <div
              key={col}
              className="col-locked"
              style={{ left: colLeft(id, col), width: colWidth(id, col), top: SHEET.titleH, bottom: 2 }}
            >
              <span>🔒 {table.columns[col - 1]?.key} blocked</span>
            </div>
          ))}

          {/* Completed rows + active row runs */}
          {plan.rows.map((row) => {
            const isCompleted = sp.completedRowNumbers.includes(row.rowNumber);
            const isActiveRow = sp.activeRowNumber === row.rowNumber && !sp.done;
            if (!isCompleted && !isActiveRow) return null;
            const runs = isActiveRow ? rowRunsState(row, sp.activeRowCellsRead, sp.done) : rowRunsState(row, 0, true);
            return (
              <Fragment key={row.rowNumber}>
                {runs.map((rr, i) => {
                  const r = cellRect(id, rr.startCol, rr.endCol, row.rowNumber);
                  return (
                    <div
                      key={i}
                      className={`cell-hl ${rr.state === 'done' ? 'done' : 'active'}`}
                      style={{ left: r.left, top: r.top, width: r.width, height: r.height }}
                    />
                  );
                })}
                <div
                  className="gutter-hl"
                  style={{
                    top: SHEET.headerTotal + (row.rowNumber - 2) * SHEET.rowH + 1,
                    height: SHEET.rowH - 2,
                    background: isCompleted ? 'rgba(255,207,51,.62)' : 'rgba(255,138,61,.68)',
                  }}
                />
              </Fragment>
            );
          })}

          {/* The single cell being read right now */}
          {sp.active && sp.activeCell && (
            <>
              {(() => {
                const c = sp.activeCell;
                const r = cellRect(id, c.colIndex, c.colIndex, c.rowNumber);
                return (
                  <div
                    className="cell-hl active"
                    style={{ left: r.left, top: r.top, width: r.width, height: r.height, zIndex: 8 }}
                  />
                );
              })()}
            </>
          )}

          {/* Value tooltip for the active cell */}
          {sp.active && sp.activeCell && sp.activeCell.value !== '' && (() => {
            const c = sp.activeCell;
            const r = cellRect(id, c.colIndex, c.colIndex, c.rowNumber);
            const numeric = c.value !== '' && !Number.isNaN(Number(c.value));
            const display = cellDisplay(c.key, numeric ? Number(c.value) : c.value);
            const badgeLeft = clamp(r.left + r.width / 2, 96, rect.w - 96);
            return (
              <div className="cell-read-badge" style={{ left: badgeLeft, top: r.top + r.height + 7 }}>
                <b>
                  {c.colLetter}
                  {c.rowNumber}
                </b>{' '}
                = {truncate(display, 24)}
              </div>
            );
          })()}
        </div>
      )}

      {/* Denied overlay: requested rows are marked but never read */}
      {deniedCheck && (
        <>
          {deniedCheck.requestedRowNumbers.map((rn) => (
            <div
              key={rn}
              className="row-denied"
              style={{
                left: 1,
                width: rect.w - 4,
                top: SHEET.headerTotal + (rn - 2) * SHEET.rowH,
                height: SHEET.rowH,
              }}
            />
          ))}
          <div className="sheet-deny-overlay">
            🔒 ACCESS DENIED
            <small>
              {deniedCheck.deniedAt === 'table' ? 'table-level RBAC block' : 'row-level RBAC block'} · no rows were read
            </small>
          </div>
        </>
      )}

      <div className="belt sheet-belt" />
    </div>
  );
});

export const DatabaseVault = memo(function DatabaseVault({ result, activeTable, scan, denied, stats }: VaultProps) {
  return (
    <div className="vault" style={{ left: VAULT.x, top: VAULT.y, width: VAULT.w, height: VAULT.h }}>
      <div className="vault-header">
        <span className="vault-title">🗄️ Database vault — Lumora Living Inc.</span>
        <span className="vault-meta">
          {stats.tables} tables · {stats.rows} rows · {stats.columns} columns · synthetic demo data · row 1 = headers,
          data starts at row 2 · A, B, C … = column letters
        </span>
        <span className="vault-legend">
          {SENS_ORDER.map((s) => (
            <span key={s} className={`sens-pill sens-${s}`}>
              {s}
            </span>
          ))}
        </span>
      </div>

      {TABLE_ORDER.map((id) => {
        const isScanTable = scan?.table === id;
        const isDeniedTable = denied?.table === id;
        return (
          <TableSheet
            key={id}
            id={id}
            active={activeTable === id}
            result={isScanTable || isDeniedTable ? result : null}
            scan={isScanTable ? scan : null}
            denied={isDeniedTable ? denied : null}
          />
        );
      })}
    </div>
  );
});
