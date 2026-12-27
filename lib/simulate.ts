import { getEmployee } from './data';
import { FALLBACK_LABEL } from './router';
import { ROLES, policySummary } from './rbac';
import type { RedactedTable } from './redact';
import type { CellValue, FallbackReason, ModelId, ParsedIntent, Persona, RoleId } from './types';

function num(v: CellValue | undefined): number {
  if (typeof v === 'number') return v;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function money(v: number): string {
  const cents = Math.abs(v % 1) > 0.004;
  return v.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: cents ? 2 : 0,
    maximumFractionDigits: cents ? 2 : 0,
  });
}

function pct(part: number, total: number): string {
  if (!total) return '0%';
  return `${Math.round((part / total) * 100)}%`;
}

function nameOf(employeeId: string): string {
  const emp = getEmployee(employeeId);
  return emp ? `${String(emp.name)} (${employeeId})` : employeeId;
}

function col(t: RedactedTable, key: string): boolean {
  return t.columns.some((c) => c.key === key);
}

function sum(rows: RedactedTable['rows'], key: string): number {
  return rows.reduce((s, r) => s + num(r.values[key]), 0);
}

function sumWhere(rows: RedactedTable['rows'], key: string, where: (r: RedactedTable['rows'][number]) => boolean): number {
  return rows.filter(where).reduce((s, r) => s + num(r.values[key]), 0);
}

function countBy(rows: RedactedTable['rows'], key: string): string {
  const map = new Map<string, number>();
  for (const r of rows) {
    const k = String(r.values[key] ?? '—');
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ');
}

function summarizeSalaries(t: RedactedTable, persona: Persona): string {
  const rows = t.rows;
  if (rows.length === 0) return 'No salary rows matched.';
  if (rows.length === 1) {
    const r = rows[0].values;
    const empId = String(r.employee_id ?? '');
    const who = nameOf(empId);
    const own = empId === persona.employeeId;
    const parts: string[] = [];
    parts.push(`${own ? 'Your' : `${who}’s`} annual base salary is ${money(num(r.base))} with a target bonus of ${money(num(r.bonus))}`);
    if (col(t, 'stock_value')) parts.push(`and an equity grant valued at ${money(num(r.stock_value))}`);
    else parts.push('(equity/stock column is not part of the columns your role may read)');
    const extras: string[] = [];
    if (col(t, 'band')) extras.push(`band ${String(r.band)}`);
    if (col(t, 'effective_date')) extras.push(`effective ${String(r.effective_date)}`);
    if (col(t, 'currency')) extras.push(String(r.currency));
    return `${parts.join(' ')}${extras.length ? ` — ${extras.join(', ')}` : ''}.`;
  }
  const bases = rows.map((r) => num(r.values.base));
  const total = bases.reduce((a, b) => a + b, 0);
  const avg = total / bases.length;
  const sorted = [...rows].sort((a, b) => num(b.values.base) - num(a.values.base));
  const top = sorted[0];
  const lines = [
    `${rows.length} salary records are in scope (annual base, USD).`,
    `• Total base: ${money(total)} · average: ${money(Math.round(avg))} · range: ${money(Math.min(...bases))} – ${money(Math.max(...bases))}`,
    `• Highest: ${nameOf(String(top.values.employee_id))} at ${money(num(top.values.base))}`,
  ];
  const shown = sorted.slice(0, 8).map((r) => {
    const bits = [`base ${money(num(r.values.base))}`];
    if (col(t, 'bonus')) bits.push(`bonus ${money(num(r.values.bonus))}`);
    if (col(t, 'band')) bits.push(String(r.values.band));
    return `  – ${nameOf(String(r.values.employee_id))}: ${bits.join(', ')}`;
  });
  lines.push(...shown);
  if (sorted.length > 8) lines.push(`  …and ${sorted.length - 8} more row(s) in the table result.`);
  if (!col(t, 'stock_value')) lines.push('Note: the equity/stock column was withheld by column-level RBAC for this role.');
  return lines.join('\n');
}

function summarizeEmployees(t: RedactedTable, persona: Persona): string {
  const rows = t.rows;
  if (rows.length === 0) return 'No employee rows matched.';
  if (rows.length === 1) {
    const r = rows[0].values;
    const own = String(r.id) === persona.employeeId;
    return `${own ? 'You are' : `${String(r.name)} is`} ${String(r.name)} (${String(r.id)}), ${String(r.title)} in the ${String(r.department)} team, based in ${String(r.location)}. Joined ${String(r.join_date)} as ${String(r.employment_type)}.`;
  }
  const lines = [`${rows.length} employee record(s) are in scope:`];
  for (const row of rows.slice(0, 12)) {
    const r = row.values;
    let line = `  – ${String(r.name)} (${String(r.id)}) — ${String(r.title)}, ${String(r.department)}, ${String(r.location)}`;
    if (col(t, 'email') && r.email) line += ` · ✉ ${String(r.email)}`;
    lines.push(line);
  }
  if (rows.length > 12) lines.push(`  …and ${rows.length - 12} more.`);
  return lines.join('\n');
}

function summarizeCustomers(t: RedactedTable): string {
  const rows = t.rows;
  if (rows.length === 0) return 'No customer rows matched.';
  const segs = new Map<string, number>();
  for (const r of rows) segs.set(String(r.values.segment), (segs.get(String(r.values.segment)) ?? 0) + 1);
  const totalLtv = sum(rows, 'lifetime_value');
  const lines = [
    `${rows.length} customer record(s) in scope · combined lifetime value ${money(totalLtv)}.`,
    `• Segments: ${[...segs.entries()].map(([k, v]) => `${k} ${v}`).join(', ')}`,
  ];
  for (const row of rows.slice(0, 8)) {
    const r = row.values;
    lines.push(`  – ${String(r.customer_id)} · ${String(r.city)}, ${String(r.state)} · ${String(r.segment)} · ${String(r.loyalty_tier)} tier · LTV ${money(num(r.lifetime_value))}`);
  }
  if (rows.length > 8) lines.push(`  …and ${rows.length - 8} more.`);
  if (rows.some((r) => String(r.values.name ?? '').startsWith('[REDACTED'))) {
    lines.push('Customer names, emails and phone numbers are masked as [REDACTED:*] in the model context.');
  }
  return lines.join('\n');
}

function summarizeProducts(t: RedactedTable): string {
  const rows = t.rows;
  if (rows.length === 0) return 'No products matched.';
  const stockValue = rows.reduce((s, r) => s + num(r.values.stock_qty) * num(r.values.unit_cost), 0);
  const low = rows.filter((r) => num(r.values.stock_qty) < 100);
  const lines = [`${rows.length} product(s) in scope · inventory value at cost ${money(stockValue)} · low stock (<100 units): ${low.length}.`];
  for (const row of rows) {
    const r = row.values;
    const flag = num(r.stock_qty) < 100 ? ' ⚠ low stock' : '';
    lines.push(`  – ${String(r.sku)} ${String(r.name)} (${String(r.category)}): ${money(num(r.unit_price))}, cost ${money(num(r.unit_cost))}, stock ${num(r.stock_qty)} at ${String(r.warehouse)}${flag}`);
  }
  return lines.join('\n');
}

function summarizeStores(t: RedactedTable): string {
  const rows = t.rows;
  if (rows.length === 0) return 'No stores matched.';
  const rent = sum(rows, 'monthly_rent');
  const lines = [`${rows.length} retail store(s) in scope · combined monthly rent ${money(rent)}.`];
  for (const row of rows) {
    const r = row.values;
    lines.push(`  – ${String(r.store_id)} ${String(r.name)} — ${String(r.city)}, ${String(r.state)} · ${String(r.format)} · ${num(r.sq_ft).toLocaleString('en-US')} sq ft · rent ${money(num(r.monthly_rent))}/mo`);
  }
  return lines.join('\n');
}

function summarizeOrders(t: RedactedTable, title: string): string {
  const rows = t.rows;
  if (rows.length === 0) return `${title}: no rows matched.`;
  const total = sum(rows, 'total');
  const avg = total / rows.length;
  const bySku = new Map<string, number>();
  for (const r of rows) bySku.set(String(r.values.sku), (bySku.get(String(r.values.sku)) ?? 0) + num(r.values.total));
  const topSku = [...bySku.entries()].sort((a, b) => b[1] - a[1])[0];
  return [
    `${title}: ${rows.length} order line(s) · revenue ${money(total)} · average line ${money(avg)}.`,
    `• Status: ${countBy(rows, 'status')}`,
    col(t, 'payment_method') ? `• Payment mix: ${countBy(rows, 'payment_method')}` : '',
    topSku ? `• Top SKU by revenue: ${topSku[0]} (${money(topSku[1])})` : '',
    col(t, 'customer_id') ? `• Distinct customers: ${new Set(rows.map((r) => String(r.values.customer_id))).size}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function summarizeLedger(t: RedactedTable): string {
  const rows = t.rows;
  if (rows.length === 0) return 'No ledger entries matched.';
  const revenue = sumWhere(rows, 'credit', (r) => String(r.values.category) === 'Revenue');
  const totalDebit = sum(rows, 'debit');
  const cats = new Map<string, number>();
  for (const r of rows) {
    const cat = String(r.values.category);
    if (cat === 'Revenue') continue;
    cats.set(cat, (cats.get(cat) ?? 0) + num(r.values.debit));
  }
  const cogs = cats.get('COGS') ?? 0;
  const payroll = cats.get('Payroll') ?? 0;
  const marketing = cats.get('Marketing') ?? 0;
  const opex = cats.get('Opex') ?? 0;
  const refunds = cats.get('Refunds') ?? 0;
  const capex = cats.get('Capex') ?? 0;
  const operating = revenue - cogs - payroll - marketing - opex - refunds;
  const lines = [
    `${rows.length} ledger entries in scope.`,
    `• Revenue (credits): ${money(revenue)}`,
    `• Total debits: ${money(totalDebit)} (of which Capex ${money(capex)})`,
    `• Expenses by category: ${[...cats.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${money(v)}`).join(' · ')}`,
    `• Operating result before tax (Revenue − COGS − Payroll − Marketing − Opex − Refunds): ${money(operating)}`,
    `• Gross-margin proxy (Revenue − COGS): ${money(revenue - cogs)} (${pct(revenue - cogs, revenue)})`,
  ];
  return lines.join('\n');
}

function summarizeBudgets(t: RedactedTable): string {
  const rows = t.rows;
  if (rows.length === 0) return 'No budget rows matched.';
  const alloc = sum(rows, 'allocated');
  const spent = sum(rows, 'spent');
  const lines = [`${rows.length} department budget(s) in scope · allocated ${money(alloc)} · spent ${money(spent)} (${pct(spent, alloc)}) · remaining ${money(sum(rows, 'remaining'))}.`];
  for (const row of rows) {
    const r = row.values;
    lines.push(`  – ${String(r.department)} (FY${String(r.fiscal_year)}): allocated ${money(num(r.allocated))}, spent ${money(num(r.spent))}, remaining ${money(num(r.remaining))}${r.notes ? ` — ${String(r.notes)}` : ''}`);
  }
  return lines.join('\n');
}

function summarizeStrategy(t: RedactedTable): string {
  const rows = t.rows;
  if (rows.length === 0) return 'No strategy documents matched.';
  const lines = [`${rows.length} confidential strategy document(s) in scope:`];
  for (const row of rows) {
    const r = row.values;
    lines.push(`  – ${String(r.doc_id)} [${String(r.category)} · ${String(r.priority)} · ${String(r.status)}] ${String(r.title)}: ${String(r.summary)}`);
  }
  return lines.join('\n');
}

function summarizePermissions(role: RoleId, persona: Persona): string {
  const meta = ROLES[role];
  const pol = policySummary(role);
  const readable = pol.filter((p) => p.access !== 'none');
  const blocked = pol.filter((p) => p.access === 'none').map((p) => p.label);
  const lines = [
    `🔐 Access summary for ${meta.label} — ${persona.name} (${persona.employeeId}), ${persona.title}.`,
    'This comes from the backend RBAC matrix for your session role — no database rows were read.',
    '',
    `You can read from ${readable.length} of ${pol.length} tables:`,
  ];
  for (const p of readable) lines.push(`  – ${p.icon} ${p.label} [${p.sensitivity}]: ${p.detail}`);
  if (blocked.length) lines.push(`Blocked tables (no access at all): ${blocked.join(', ')}.`);
  lines.push('Column-level blocks are listed above; PII columns (email/phone/name) are masked as [REDACTED:*] before anything is sent to Gemini.');
  lines.push('Switching role switches session, cookie and permissions.');
  return lines.join('\n');
}

export function simulateAnswer(opts: {
  model: ModelId;
  reason: FallbackReason;
  prompt: string;
  intent: ParsedIntent;
  persona: Persona;
  role: RoleId;
  tables: RedactedTable[];
}): string {
  const { model, reason, intent, persona, role, tables } = opts;
  const footer = `\n\n— Simulated answer (${FALLBACK_LABEL[reason]}); no live Gemini call was made.`;

  if (intent.kind === 'permissions') {
    return summarizePermissions(role, persona) + footer;
  }

  if (intent.kind === 'general' || tables.length === 0) {
    return (
      `Live Gemini is unavailable right now (${FALLBACK_LABEL[reason]}), so this is a simulated placeholder response. ` +
      `Your prompt did not ask for company data, so the database was not touched; the router would send it to Gemini ${model === 'pro' ? 'Pro' : 'Flash'}. ` +
      `Add a valid GEMINI_API_KEY (or wait for the quota to reset) to get a real answer here.` +
      footer
    );
  }

  const blocks: string[] = [];
  for (const t of tables) {
    switch (t.table) {
      case 'salaries':
        blocks.push(`💰 Salaries\n${summarizeSalaries(t, persona)}`);
        break;
      case 'employees':
        blocks.push(`🧑‍💼 Employees\n${summarizeEmployees(t, persona)}`);
        break;
      case 'customers':
        blocks.push(`🛍️ Customers\n${summarizeCustomers(t)}`);
        break;
      case 'products':
        blocks.push(`📦 Products\n${summarizeProducts(t)}`);
        break;
      case 'stores':
        blocks.push(`🏬 Stores\n${summarizeStores(t)}`);
        break;
      case 'online_orders':
        blocks.push(`🛒 ${summarizeOrders(t, 'Online orders')}`);
        break;
      case 'offline_orders':
        blocks.push(`🏪 ${summarizeOrders(t, 'Offline orders')}`);
        break;
      case 'finance_ledger':
        blocks.push(`📒 Finance ledger\n${summarizeLedger(t)}`);
        break;
      case 'budgets':
        blocks.push(`🎯 Budgets\n${summarizeBudgets(t)}`);
        break;
      case 'strategy_docs':
        blocks.push(`🔐 Strategy documents\n${summarizeStrategy(t)}`);
        break;
    }
  }
  return blocks.join('\n\n') + footer;
}
