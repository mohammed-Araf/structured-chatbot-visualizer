import {
  TABLES,
  colLetter,
  columnIndexFor,
  directReports,
  getPersona,
  getTable,
} from './data';
import type {
  AccessRow,
  CellValue,
  ParsedIntent,
  Persona,
  RbacResult,
  RoleId,
  RoleMeta,
  RolePolicy,
  RowRequest,
  Scope,
  SelectionPlan,
  SelectionRun,
  TableAccess,
  TableAccessResult,
  TableId,
} from './types';

export const ROLE_ORDER: RoleId[] = ['intern', 'engineer', 'manager', 'hr', 'finance', 'ceo'];

export const ROLES: Record<RoleId, RoleMeta> = {
  intern: {
    id: 'intern',
    label: 'Intern',
    icon: '🎓',
    color: '#FF7FB6',
    soft: '#FFE4F0',
    personaId: 'E004',
    tagline: 'Maya Fernandes · Product Design Intern',
    can: ['Own employee record', 'Own salary row (no stock grant)', 'Products & stores'],
    cannot: ['Anyone else’s salary', 'Customers, orders, finance, budgets, strategy'],
  },
  engineer: {
    id: 'engineer',
    label: 'Engineer',
    icon: '🛠️',
    color: '#3FA9F5',
    soft: '#DDF1FF',
    personaId: 'E007',
    tagline: 'Arjun Mehta · Software Engineer',
    can: ['Engineering directory (no PII)', 'Own salary row', 'Products & stores'],
    cannot: ['Other people’s salaries', 'Customers, orders, finance, budgets, strategy'],
  },
  manager: {
    id: 'manager',
    label: 'Manager',
    icon: '📋',
    color: '#FF8A3D',
    soft: '#FFE9D6',
    personaId: 'E003',
    tagline: 'Sofia Iyer · Engineering Manager',
    can: ['Own team’s directory & salaries (no stock)', 'Engineering budget', 'Products & stores'],
    cannot: ['Other teams', 'Customers, orders, finance ledger, strategy'],
  },
  hr: {
    id: 'hr',
    label: 'HR',
    icon: '🤝',
    color: '#22B585',
    soft: '#DCF7EC',
    personaId: 'E010',
    tagline: 'Neha Kapoor · HR Business Partner',
    can: ['All employees (incl. contact PII)', 'All salaries', 'People budget', 'Products & stores'],
    cannot: ['Customers, orders, finance ledger, other budgets, strategy'],
  },
  finance: {
    id: 'finance',
    label: 'Finance',
    icon: '📊',
    color: '#D99A00',
    soft: '#FFF3C4',
    personaId: 'E012',
    tagline: 'Rohan Shetty · Finance Analyst',
    can: ['All salaries, ledger, budgets, orders', 'Customers without PII columns', 'Employees without contact PII'],
    cannot: ['Customer PII columns (name/email/phone)', 'Strategy documents'],
  },
  ceo: {
    id: 'ceo',
    label: 'CEO',
    icon: '👑',
    color: '#F2555A',
    soft: '#FFE1E2',
    personaId: 'E001',
    tagline: 'Aditi Rao · Chief Executive Officer',
    can: ['Every table, every row, every column'],
    cannot: ['Nothing — but PII is still redacted before reaching Gemini'],
  },
};

const BASIC_EMPLOYEE_COLS = [
  'id',
  'name',
  'title',
  'department',
  'manager_id',
  'location',
  'join_date',
  'employment_type',
];
const ALL_COLS = 'all' as const;

export const POLICIES: Record<RoleId, RolePolicy> = {
  intern: {
    employees: { scope: 'self', columns: BASIC_EMPLOYEE_COLS },
    salaries: { scope: 'self', columns: ['salary_id', 'employee_id', 'base', 'bonus', 'currency', 'band', 'effective_date'] },
    products: { scope: 'all', columns: ALL_COLS },
    stores: { scope: 'all', columns: ALL_COLS },
  },
  engineer: {
    employees: { scope: 'dept', columns: BASIC_EMPLOYEE_COLS },
    salaries: { scope: 'self', columns: ['salary_id', 'employee_id', 'base', 'bonus', 'currency', 'band', 'effective_date'] },
    products: { scope: 'all', columns: ALL_COLS },
    stores: { scope: 'all', columns: ALL_COLS },
  },
  manager: {
    employees: { scope: 'team', columns: [...BASIC_EMPLOYEE_COLS, 'email'] },
    salaries: { scope: 'team', columns: ['salary_id', 'employee_id', 'base', 'bonus', 'currency', 'band', 'effective_date'] },
    budgets: { scope: 'dept', columns: ALL_COLS },
    products: { scope: 'all', columns: ALL_COLS },
    stores: { scope: 'all', columns: ALL_COLS },
  },
  hr: {
    employees: { scope: 'all', columns: ALL_COLS },
    salaries: { scope: 'all', columns: ALL_COLS },
    budgets: { scope: 'dept', columns: ALL_COLS },
    products: { scope: 'all', columns: ALL_COLS },
    stores: { scope: 'all', columns: ALL_COLS },
  },
  finance: {
    employees: { scope: 'all', columns: BASIC_EMPLOYEE_COLS },
    salaries: { scope: 'all', columns: ALL_COLS },
    customers: { scope: 'all', columns: ['customer_id', 'city', 'state', 'segment', 'loyalty_tier', 'joined_date', 'lifetime_value'] },
    products: { scope: 'all', columns: ALL_COLS },
    stores: { scope: 'all', columns: ALL_COLS },
    online_orders: { scope: 'all', columns: ALL_COLS },
    offline_orders: { scope: 'all', columns: ALL_COLS },
    finance_ledger: { scope: 'all', columns: ALL_COLS },
    budgets: { scope: 'all', columns: ALL_COLS },
  },
  ceo: {
    employees: { scope: 'all', columns: ALL_COLS },
    salaries: { scope: 'all', columns: ALL_COLS },
    customers: { scope: 'all', columns: ALL_COLS },
    products: { scope: 'all', columns: ALL_COLS },
    stores: { scope: 'all', columns: ALL_COLS },
    online_orders: { scope: 'all', columns: ALL_COLS },
    offline_orders: { scope: 'all', columns: ALL_COLS },
    finance_ledger: { scope: 'all', columns: ALL_COLS },
    budgets: { scope: 'all', columns: ALL_COLS },
    strategy_docs: { scope: 'all', columns: ALL_COLS },
  },
};

export function getRoleMeta(role: RoleId): RoleMeta {
  return ROLES[role];
}

export function getPolicy(role: RoleId): RolePolicy {
  return POLICIES[role];
}

export function rolePersona(role: RoleId): Persona {
  return getPersona(ROLES[role].personaId);
}

function employeeDept(employeeId: string): string {
  return String(TABLES.employees.rows.find((r) => r.id === employeeId)?.department ?? '');
}

function teamIds(personaId: string): string[] {
  return [personaId, ...directReports(personaId)];
}

function scopeMatches(scope: Scope, tableId: TableId, row: Record<string, CellValue>, persona: Persona): boolean {
  switch (scope) {
    case 'all':
      return true;
    case 'self':
      if (tableId === 'employees') return row.id === persona.employeeId;
      if (tableId === 'salaries') return row.employee_id === persona.employeeId;
      return false;
    case 'team': {
      const ids = teamIds(persona.employeeId);
      if (tableId === 'employees') return ids.includes(String(row.id));
      if (tableId === 'salaries') return ids.includes(String(row.employee_id));
      return false;
    }
    case 'dept':
      if (tableId === 'employees') return row.department === persona.department;
      if (tableId === 'salaries') return employeeDept(String(row.employee_id)) === persona.department;
      if (tableId === 'budgets') return row.department === persona.department;
      if (tableId === 'finance_ledger') return row.department === persona.department;
      return false;
    default:
      return false;
  }
}

export function scopeDescription(scope: Scope, persona: Persona): string {
  switch (scope) {
    case 'self':
      return `own records (${persona.employeeId} · ${persona.name})`;
    case 'team':
      return `own team (${[persona.employeeId, ...directReports(persona.employeeId)].join(', ')})`;
    case 'dept':
      return `the ${persona.department} department`;
    case 'all':
      return 'all rows';
    default:
      return 'no access';
  }
}

/** Does `row` match what the user asked for (before RBAC is applied)? */
function matchesRequest(request: RowRequest, tableId: TableId, row: Record<string, CellValue>, persona: Persona): boolean {
  switch (request.kind) {
    case 'all':
      return true;
    case 'self':
      return scopeMatches('self', tableId, row, persona);
    case 'team':
      return scopeMatches('team', tableId, row, persona);
    case 'dept': {
      if (tableId === 'employees' || tableId === 'budgets' || tableId === 'finance_ledger') {
        return row.department === request.department;
      }
      if (tableId === 'salaries') return employeeDept(String(row.employee_id)) === request.department;
      return false;
    }
    case 'employee': {
      if (tableId === 'employees') return row.id === request.employeeId;
      if (tableId === 'salaries') return row.employee_id === request.employeeId;
      if (tableId === 'budgets') return row.owner_id === request.employeeId;
      return false;
    }
    case 'field': {
      if (!(request.field in row)) return true;
      return String(row[request.field]).toLowerCase() === request.value.toLowerCase();
    }
    default:
      return false;
  }
}

function runsFor(cols: number[]): SelectionRun[] {
  const sorted = [...cols].sort((a, b) => a - b);
  const runs: SelectionRun[] = [];
  for (const c of sorted) {
    const last = runs[runs.length - 1];
    if (last && c === last.endCol + 1) last.endCol = c;
    else runs.push({ startCol: c, endCol: c });
  }
  return runs;
}

function buildSelection(tableId: TableId, rows: AccessRow[], permittedColumns: string[], allColumns: string[]): SelectionPlan {
  const allowedIdx = allColumns
    .map((key, i) => (permittedColumns.includes(key) ? i + 1 : -1))
    .filter((i) => i > 0);
  const hiddenCols = allColumns
    .map((key, i) => (permittedColumns.includes(key) ? -1 : i + 1))
    .filter((i) => i > 0);
  return {
    rows: rows.map((r) => {
      // Only sweep cells for columns that actually exist on this row (field filters
      // keep all permitted columns; this is future-proofing for sparse rows).
      const present = allowedIdx.filter((i) => allColumns[i - 1] in r.values);
      return { rowNumber: r.rowNumber, runs: runsFor(present) };
    }),
    hiddenCols,
    permittedCols: allowedIdx,
  };
}

function evaluateTable(
  role: RoleId,
  persona: Persona,
  tableId: TableId,
  request: RowRequest,
): TableAccessResult {
  const table = getTable(tableId);
  const roleMeta = ROLES[role];
  const access: TableAccess | undefined = POLICIES[role][tableId];
  const allKeys = table.columns.map((c) => c.key);
  const colLetters = allKeys.map((_, i) => colLetter(i + 1));
  const requestedRows = table.rows
    .map((row, idx) => ({ rowNumber: idx + 2, values: row }))
    .filter((r) => matchesRequest(request, tableId, r.values, persona));

  if (!access || access.scope === 'none') {
    return {
      table: tableId,
      tableLabel: table.label,
      tableIcon: table.icon,
      sensitivity: table.sensitivity,
      allowed: false,
      deniedAt: 'table',
      reason: `${roleMeta.label} has no access to the “${table.label}” table (sensitivity: ${table.sensitivity}).`,
      policyText: `${roleMeta.label} → ${table.label}: NO ACCESS`,
      requestedLabel: request.label,
      requestedCount: requestedRows.length,
      permittedCount: 0,
      rows: [],
      permittedColumns: [],
      hiddenColumns: allKeys.map((key, i) => ({
        key,
        label: table.columns[i].label,
        colIndex: i + 1,
        colLetter: colLetters[i],
      })),
      colLetters,
      selection: null,
      requestedRowNumbers: requestedRows.map((r) => r.rowNumber),
    };
  }

  const inScope = requestedRows.filter((r) => scopeMatches(access.scope, tableId, r.values, persona));
  const policyText = `${roleMeta.label} → ${table.label}: scope = ${scopeDescription(access.scope, persona)}; columns = ${
    access.columns === 'all' ? 'all' : `${access.columns.length}/${allKeys.length}`
  }`;

  if (inScope.length !== requestedRows.length) {
    return {
      table: tableId,
      tableLabel: table.label,
      tableIcon: table.icon,
      sensitivity: table.sensitivity,
      allowed: false,
      deniedAt: 'row',
      reason: `Row-level security: ${roleMeta.label} may only read ${scopeDescription(access.scope, persona)} in “${table.label}”. The request (“${request.label}”) would touch ${requestedRows.length} row(s), but only ${inScope.length} of them are inside the permitted scope.`,
      policyText,
      requestedLabel: request.label,
      requestedCount: requestedRows.length,
      permittedCount: 0,
      rows: [],
      permittedColumns: [],
      hiddenColumns: allKeys.map((key, i) => ({
        key,
        label: table.columns[i].label,
        colIndex: i + 1,
        colLetter: colLetters[i],
      })),
      colLetters,
      selection: null,
      requestedRowNumbers: requestedRows.map((r) => r.rowNumber),
    };
  }

  const permittedColumns = access.columns === 'all' ? allKeys : allKeys.filter((k) => (access.columns as string[]).includes(k));
  const hiddenColumns = table.columns
    .map((c, i) => ({ ...c, colIndex: i + 1, colLetter: colLetters[i] }))
    .filter((c) => !permittedColumns.includes(c.key))
    .map((c) => ({ key: c.key, label: c.label, colIndex: c.colIndex, colLetter: c.colLetter }));

  const rows: AccessRow[] = inScope.map((r) => {
    const values: Record<string, CellValue> = {};
    for (const key of permittedColumns) values[key] = r.values[key];
    return { rowNumber: r.rowNumber, values };
  });

  const hiddenNames = hiddenColumns.map((c) => `${c.colLetter} ${c.label}`).join(', ');
  return {
    table: tableId,
    tableLabel: table.label,
    tableIcon: table.icon,
    sensitivity: table.sensitivity,
    allowed: true,
    reason: `Allowed — ${rows.length} row(s), ${permittedColumns.length}/${table.columns.length} columns${hiddenNames ? ` (column-level block: ${hiddenNames})` : ''}.`,
    policyText,
    requestedLabel: request.label,
    requestedCount: requestedRows.length,
    permittedCount: rows.length,
    rows,
    permittedColumns,
    hiddenColumns,
    colLetters,
    selection: buildSelection(tableId, rows, permittedColumns, allKeys),
    requestedRowNumbers: requestedRows.map((r) => r.rowNumber),
  };
}

export function evaluateRbac(role: RoleId, persona: Persona, intent: ParsedIntent): RbacResult {
  if (intent.kind !== 'data' || !intent.rowRequest || intent.tables.length === 0) {
    return {
      allowed: true,
      checks: [],
      summary:
        intent.kind === 'permissions'
          ? 'Role policy lookup — explaining this session role’s own access matrix; no table rows requested.'
          : 'No company data requested — no RBAC table check required.',
    };
  }
  const checks = intent.tables.map((t) => evaluateTable(role, persona, t, intent.rowRequest as RowRequest));
  const allowed = checks.every((c) => c.allowed);
  const summary = allowed
    ? `Allowed · ${checks.map((c) => `${c.tableLabel}: ${c.permittedCount} row(s)`).join(' · ')}`
    : `Denied · ${checks.find((c) => !c.allowed)?.reason ?? ''}`;
  return { allowed, checks, summary };
}

/** For the Data Explorer / permission matrix UI. */
export function policySummary(role: RoleId): { table: TableId; label: string; icon: string; sensitivity: string; access: string; detail: string }[] {
  const persona = rolePersona(role);
  return (Object.keys(TABLES) as TableId[]).map((id) => {
    const access = POLICIES[role][id];
    const table = getTable(id);
    if (!access || access.scope === 'none') {
      return { table: id, label: table.label, icon: table.icon, sensitivity: table.sensitivity, access: 'none', detail: 'No access' };
    }
    const colCount = access.columns === 'all' ? table.columns.length : access.columns.length;
    return {
      table: id,
      label: table.label,
      icon: table.icon,
      sensitivity: table.sensitivity,
      access: access.scope,
      detail: `${scopeDescription(access.scope, persona)} · ${colCount}/${table.columns.length} columns`,
    };
  });
}

/**
 * Authoritative plain-text description of a role's RBAC policy, used ONLY when
 * the user asks what they themselves may access ("What access do I have?").
 * No company rows are read for this — the model explains the session role's
 * own permission matrix and nothing else.
 */
export function permissionPolicyText(role: RoleId): {
  text: string;
  readableTables: number;
  blockedTables: number;
  columnBlocked: string[];
} {
  const meta = ROLES[role];
  const persona = rolePersona(role);
  const lines: string[] = [];
  const columnBlocked: string[] = [];
  let readable = 0;
  let blocked = 0;

  lines.push('ROLE ACCESS POLICY — the backend RBAC matrix for the current session (authoritative; not company data rows).');
  lines.push(
    `Role: ${meta.label} — persona ${persona.name} (${persona.employeeId}), ${persona.title}, ${persona.department} department.`,
  );
  lines.push(
    'How it is enforced: the API Gateway checks this policy before any database read. A request outside the policy is denied before any row is touched, and no model call is made for denied requests.',
  );
  lines.push('Readable tables for this role:');

  const blockedNames: string[] = [];
  for (const id of Object.keys(TABLES) as TableId[]) {
    const access = POLICIES[role][id];
    const table = getTable(id);
    if (!access || access.scope === 'none') {
      blocked++;
      blockedNames.push(table.label);
      continue;
    }
    readable++;
    const allowedKeys = access.columns === 'all' ? table.columns.map((c) => c.key) : access.columns;
    const hidden = table.columns.filter((c) => !allowedKeys.includes(c.key)).map((c) => c.label);
    if (hidden.length) columnBlocked.push(`${table.label}(${hidden.join(', ')})`);
    const colInfo = hidden.length
      ? `columns ${allowedKeys.length}/${table.columns.length} allowed — blocked columns: ${hidden.join(', ')}`
      : `all ${table.columns.length} columns allowed`;
    lines.push(`- ${table.label} [${table.sensitivity}]: row scope = ${scopeDescription(access.scope, persona)}; ${colInfo}`);
  }
  lines.push(`Blocked tables (no access at all): ${blockedNames.length ? blockedNames.join(', ') : 'none'}.`);
  lines.push(
    'Row-level rule: asking for rows outside the allowed scope is denied at the gateway (for example another employee’s salary, all company salaries without the right scope, or any blocked table).',
  );
  lines.push('Column-level rule: blocked columns are never returned by the database layer for this role.');
  lines.push(
    'PII rule: PII columns (employee email/phone; customer name/email/phone) are masked as [REDACTED:*] before any context is sent to Gemini, even when the role is allowed to read them.',
  );
  lines.push(
    `Session separation: this policy applies only to the ${meta.label} session; switching role switches session, cookie and permissions.`,
  );

  return { text: lines.join('\n'), readableTables: readable, blockedTables: blocked, columnBlocked };
}

/** Case-insensitive lookup helper reused by the intent parser. */
export function findEmployeeByHint(hint: string): { id: string; name: string; title: string } | null {
  const h = hint.toLowerCase().trim();
  const rows = TABLES.employees.rows;
  // exact full name
  for (const r of rows) if (String(r.name).toLowerCase() === h) return { id: String(r.id), name: String(r.name), title: String(r.title) };
  // unique first name
  const first = rows.filter((r) => String(r.name).toLowerCase().split(' ')[0] === h);
  if (first.length === 1) return { id: String(first[0].id), name: String(first[0].name), title: String(first[0].title) };
  // title match
  const byTitle = rows.filter((r) => String(r.title).toLowerCase() === h);
  if (byTitle.length === 1) return { id: String(byTitle[0].id), name: String(byTitle[0].name), title: String(byTitle[0].title) };
  return null;
}

/** Unused export kept for tests/tools that want raw column indexes. */
export function columnRef(tableId: TableId, key: string): string {
  return colLetter(columnIndexFor(getTable(tableId), key));
}
