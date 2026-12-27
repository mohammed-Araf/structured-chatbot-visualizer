import { colLetter, getTable } from './data';
import type { AccessRow, Persona, RedactionItem, TableAccessResult, TableId } from './types';

export interface RedactedColumn {
  key: string;
  label: string;
  letter: string;
  pii: boolean;
}

export interface RedactedTable {
  table: TableId;
  label: string;
  sensitivity: string;
  columns: RedactedColumn[];
  rows: AccessRow[];
  /** Original (unredacted) rows, kept server-side only for audit/debug displays. */
  originalRows: AccessRow[];
}

function tokenFor(field: string): string {
  return `[REDACTED:${field.toUpperCase()}]`;
}

/**
 * PII redaction layer. Runs AFTER RBAC, on the exact rows the backend is
 * allowed to read. Every PII column value is replaced with a typed token
 * before the context is serialised for the external model.
 */
export function redactForExternal(checks: TableAccessResult[]): {
  tables: RedactedTable[];
  redactions: RedactionItem[];
  totalRedacted: number;
} {
  const tables: RedactedTable[] = [];
  const redactions: RedactionItem[] = [];
  let total = 0;

  for (const check of checks) {
    if (!check.allowed) continue;
    const def = getTable(check.table);
    const columns: RedactedColumn[] = check.permittedColumns.map((key) => {
      const col = def.columns.find((c) => c.key === key)!;
      return {
        key,
        label: col.label,
        letter: colLetter(def.columns.findIndex((c) => c.key === key) + 1),
        pii: Boolean(col.pii),
      };
    });

    const rows: AccessRow[] = check.rows.map((r) => {
      const values: Record<string, string | number> = {};
      for (const col of columns) {
        const raw = r.values[col.key];
        if (col.pii) {
          values[col.key] = tokenFor(col.key);
        } else {
          values[col.key] = raw;
        }
      }
      return { rowNumber: r.rowNumber, values };
    });

    for (const col of columns) {
      if (!col.pii) continue;
      const count = check.rows.filter((r) => r.values[col.key] !== undefined && r.values[col.key] !== '').length;
      if (count > 0) {
        redactions.push({
          table: check.table,
          field: col.key,
          label: col.label,
          count,
          token: tokenFor(col.key),
        });
        total += count;
      }
    }

    tables.push({
      table: check.table,
      label: check.tableLabel,
      sensitivity: check.sensitivity,
      columns,
      rows,
      originalRows: check.rows,
    });
  }

  return { tables, redactions, totalRedacted: total };
}

/** Serialise redacted rows into the compact text context handed to Gemini. */
export function buildContext(
  tables: RedactedTable[],
  opts: { roleLabel: string; persona: Persona; policyNote: string },
): string {
  if (tables.length === 0) return '';
  const lines: string[] = [];
  lines.push('COMPANY CONTEXT — Lumora Living Inc. (synthetic demo dataset, currency USD)');
  lines.push(`Authorized for role: ${opts.roleLabel} (${opts.persona.name}, ${opts.persona.employeeId}, ${opts.persona.title}).`);
  lines.push(`Scope applied: ${opts.policyNote}`);
  lines.push('Only rows and columns permitted by RBAC are present. PII columns are already masked as [REDACTED:*] — never try to guess them.');
  lines.push('Row numbers (rN) and column letters refer to the source spreadsheet and are provided for traceability.');

  for (const t of tables) {
    lines.push('');
    lines.push(`### TABLE ${t.label} · sensitivity=${t.sensitivity} · ${t.rows.length} row(s) returned`);
    const header = ['row', ...t.columns.map((c) => `${c.key} [${c.letter}]`), `[source rows: ${t.rows.map((r) => r.rowNumber).join(', ') || '—'}]`].join(' | ');
    lines.push(header);
    for (const r of t.rows) {
      const cells = t.columns.map((c) => String(r.values[c.key]));
      lines.push(`r${r.rowNumber} | ${cells.join(' | ')}`);
    }
  }
  return lines.join('\n');
}

/** Rough token estimate used only when the API does not report usage. */
export function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}
