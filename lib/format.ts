const MONEY2 = new Set(['unit_price', 'unit_cost', 'total']);
const MONEY0 = new Set([
  'base',
  'bonus',
  'stock_value',
  'lifetime_value',
  'allocated',
  'spent',
  'remaining',
  'monthly_rent',
  'debit',
  'credit',
]);
const PLAIN = new Set(['qty', 'stock_qty', 'sq_ft', 'fiscal_year', 'discount_pct']);

/** Format a spreadsheet cell value the way the canvas sheet displays it. */
export function cellDisplay(key: string, value: string | number): string {
  if (typeof value !== 'number') return value;
  if (key === 'discount_pct') return `${value}%`;
  if (MONEY2.has(key)) {
    return value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (MONEY0.has(key)) {
    const cents = Math.abs(value % 1) > 0.004;
    return value.toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
  }
  if (PLAIN.has(key)) return value.toLocaleString('en-US');
  return value.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function usd(n: number): string {
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
}

export function usd0(n: number): string {
  return n.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
}

/** Cost display: API calls often cost fractions of a cent. */
export function fmtCost(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '$0.00';
  if (n < 0.01) return `$${n.toFixed(6)}`;
  return `$${n.toFixed(4)}`;
}

export function fmtClock(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function fmtTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function fmtInt(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

export function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

/** "gemini-3.5-flash-lite" → "Gemini 3.5 Flash Lite" */
export function prettyModelName(id: string): string {
  return id
    .split(/[-_]/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}
