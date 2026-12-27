/**
 * Dev smoke test for the server-side pipeline logic (no network needed).
 * Run with: npm run smoke
 */
import { getApiKeys, getProFallbackModel } from '../lib/gemini';
import { parseIntent } from '../lib/intent';
import { evaluateRbac, rolePersona } from '../lib/rbac';
import { routeModel } from '../lib/router';
import { runPipeline } from '../lib/pipeline';
import type { RoleId } from '../lib/types';

let failures = 0;
function check(name: string, cond: boolean, extra?: string) {
  if (cond) {
    console.log(`  ✓ ${name}`);
  } else {
    failures++;
    console.log(`  ✗ ${name}${extra ? ` — ${extra}` : ''}`);
  }
}

function evalPrompt(role: RoleId, prompt: string) {
  const { intent, persona } = parseIntent(prompt, role);
  const rbac = evaluateRbac(role, persona, intent);
  const rows = rbac.checks.reduce((s, c) => s + c.permittedCount, 0);
  return { intent, rbac, rows };
}

console.log('— Intent parsing —');
const cases: [RoleId, string, string, boolean][] = [
  ['intern', 'What is my salary?', 'salaries', true],
  ['intern', 'Show all salaries', 'salaries', false],
  ['intern', 'What is the CEO\'s salary?', 'salaries', false],
  ['ceo', 'Show all salaries', 'salaries', true],
  ['ceo', 'What is the CEO\'s salary?', 'salaries', true],
  ['hr', 'List all employees with their emails', 'employees', true],
  ['hr', 'Show me the company strategy', 'strategy_docs', false],
  ['finance', 'Show the finance ledger', 'finance_ledger', true],
  ['finance', 'Show customer emails', 'customers', true],
  ['manager', 'What are my team\'s salaries?', 'salaries', true],
  ['manager', 'Show my department budget', 'budgets', true],
  ['manager', 'What is the CEO\'s salary?', 'salaries', false],
  ['engineer', 'Show the Engineering team', 'employees', true],
  ['engineer', 'What is my salary?', 'salaries', true],
  ['engineer', 'List all products in stock', 'products', true],
  ['intern', 'What is my manager\'s salary?', 'salaries', false],
  ['ceo', 'Summarize our strategy docs', 'strategy_docs', true],
  ['ceo', 'Compare online vs offline orders and analyze which channel performs better', 'online_orders+offline_orders', true],
  ['ceo', 'What is our total revenue and marketing spend?', 'finance_ledger', true],
  ['ceo', 'Show me all customer emails', 'customers', true],
];
for (const [role, prompt, expectTable, expectAllowed] of cases) {
  const { intent, rbac, rows } = evalPrompt(role, prompt);
  const tables = intent.tables.join('+');
  check(
    `${role}: “${prompt}” → ${expectTable} ${expectAllowed ? 'ALLOW' : 'DENY'}`,
    tables === expectTable && rbac.allowed === expectAllowed,
    `got tables=${tables} allowed=${rbac.allowed} rows=${rows} :: ${rbac.summary}`,
  );
}

console.log('— Permission questions (own access, answered from RBAC matrix) —');
{
  const { intent } = parseIntent('What access do I have in the database to look at?', 'engineer');
  check('engineer access question → permissions intent', intent.kind === 'permissions', JSON.stringify(intent));
  const { intent: i2 } = parseIntent('What can I see in the database?', 'intern');
  check('“What can I see in the database?” → permissions intent', i2.kind === 'permissions');
  const { intent: i3 } = parseIntent('Show me my permissions', 'hr');
  check('“Show me my permissions” → permissions intent', i3.kind === 'permissions');
  const { intent: i3b } = parseIntent('Which tables can I access?', 'finance');
  check('“Which tables can I access?” → permissions intent', i3b.kind === 'permissions');
  const { intent: i4, rbac: rb4 } = evalPrompt('engineer', "Can I see the CEO's salary?");
  check('specific data question stays a data request (engineer denied)', i4.kind === 'data' && i4.tables[0] === 'salaries' && !rb4.allowed);
  const { intent: i5 } = parseIntent('What access do I have to customer emails?', 'engineer');
  check('access question naming specific data stays a data request', i5.kind === 'data' && i5.tables[0] === 'customers');
}

console.log('— Row/column correctness —');
{
  const { rbac } = evalPrompt('intern', 'What is my salary?');
  const c = rbac.checks[0];
  check('intern own salary returns exactly row 5', c.rows.length === 1 && c.rows[0].rowNumber === 5, JSON.stringify(c.rows));
  check('intern salary hides stock_value column E', c.hiddenColumns.some((h) => h.colLetter === 'E' && h.key === 'stock_value'));
  check('intern salary selection runs A–D and F–H in row 5', JSON.stringify(c.selection?.rows[0]) === JSON.stringify({ rowNumber: 5, runs: [{ startCol: 1, endCol: 4 }, { startCol: 6, endCol: 8 }] }), JSON.stringify(c.selection));
}
{
  const { rbac } = evalPrompt('manager', "What are my team's salaries?");
  const c = rbac.checks[0];
  check('manager team salaries = 6 rows (self + 5 reports)', c.rows.length === 6, `rows=${c.rows.length} ${c.rows.map((r) => r.values.employee_id).join(',')}`);
}
{
  const { rbac } = evalPrompt('finance', 'Show customer emails');
  const c = rbac.checks[0];
  check('finance customer columns hide name/email/phone at DB level', c.hiddenColumns.length === 3 && c.permittedColumns.length === 7, JSON.stringify(c.hiddenColumns));
}
{
  const { rbac } = evalPrompt('hr', 'List all employees with their emails');
  const c = rbac.checks[0];
  check('HR sees all 18 employees incl. email column', c.rows.length === 18 && c.permittedColumns.includes('email'));
}

console.log('— Routing —');
{
  const simple = parseIntent('What is my salary?', 'intern');
  const r1 = routeModel('What is my salary?', simple.intent, 1);
  check('simple lookup routes to Flash', r1.model === 'flash', JSON.stringify(r1.reasons));
  const complex = parseIntent('Compare online vs offline orders and analyze which channel performs better', 'ceo');
  const r2 = routeModel('Compare online vs offline orders and analyze which channel performs better', complex.intent, 40);
  check('analytical compare routes to Pro', r2.model === 'pro', JSON.stringify(r2.reasons));
  const med = parseIntent('Show all salaries', 'ceo');
  const r3 = routeModel('Show all salaries', med.intent, 18);
  check('plain "show all salaries" with 18 rows routes to Flash', r3.model === 'flash', JSON.stringify(r3.reasons));
}

console.log('— API key pool (multiple accounts → ordered failover) —');
{
  const savedKeys = process.env.GEMINI_API_KEYS;
  const savedKey = process.env.GEMINI_API_KEY;

  process.env.GEMINI_API_KEYS = ' key-one , key-two; key-one\nkey-three ';
  process.env.GEMINI_API_KEY = 'key-four';
  const pool = getApiKeys();
  check(
    'key pool parses GEMINI_API_KEYS, dedupes, then appends GEMINI_API_KEY',
    pool.length === 4 && pool[0] === 'key-one' && pool[1] === 'key-two' && pool[2] === 'key-three' && pool[3] === 'key-four',
    JSON.stringify(pool),
  );
  process.env.GEMINI_API_KEYS = ' key-one , key-one ';
  process.env.GEMINI_API_KEY = 'key-one';
  check('duplicate keys collapse to one entry', getApiKeys().length === 1, JSON.stringify(getApiKeys()));
  delete process.env.GEMINI_API_KEYS;
  process.env.GEMINI_API_KEY = '';
  check('empty configuration yields an empty pool', getApiKeys().length === 0);

  if (savedKeys === undefined) delete process.env.GEMINI_API_KEYS;
  else process.env.GEMINI_API_KEYS = savedKeys;
  if (savedKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = savedKey;
}

console.log('— Pro-lane fallback model (fast fallback when the frontier model is slow/unavailable) —');
{
  const saved = process.env.GEMINI_PRO_FALLBACK_MODEL;
  delete process.env.GEMINI_PRO_FALLBACK_MODEL;
  check('default Pro-lane fallback model is gemini-3.5-flash-lite', getProFallbackModel() === 'gemini-3.5-flash-lite', String(getProFallbackModel()));
  process.env.GEMINI_PRO_FALLBACK_MODEL = 'off';
  check('GEMINI_PRO_FALLBACK_MODEL=off disables the fallback', getProFallbackModel() === null);
  process.env.GEMINI_PRO_FALLBACK_MODEL = 'custom-model';
  check('GEMINI_PRO_FALLBACK_MODEL override is honoured', getProFallbackModel() === 'custom-model', String(getProFallbackModel()));
  if (saved === undefined) delete process.env.GEMINI_PRO_FALLBACK_MODEL;
  else process.env.GEMINI_PRO_FALLBACK_MODEL = saved;
}

async function pipelineChecks() {
  console.log('— End-to-end pipeline (missing key → transparent fallback) —');
  // Force deterministic offline checks even if keys are present in the shell env.
  const savedEnvPool = process.env.GEMINI_API_KEYS;
  const savedEnvKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEYS;
  delete process.env.GEMINI_API_KEY;
  const denied = await runPipeline('intern', 'Show all salaries');
  check('intern all salaries is denied with no model call', denied.denied && !denied.model && denied.audit.some((a) => a.outcome === 'deny'));
  check('denial message explains why', /Access denied/.test(denied.answer) && /Row-level security/.test(denied.answer));

  const own = await runPipeline('intern', 'What is my salary?');
  check('intern own salary allowed, flash, fallback live=false', !own.denied && own.model === 'flash' && own.live === false && own.fallbackReason === 'missing_key');
  check(
    'missing key reports keyCount 0 and no key attempts',
    own.keyCount === 0 && Array.isArray(own.keyAttempts) && own.keyAttempts.length === 0,
    JSON.stringify({ keyCount: own.keyCount, keyAttempts: own.keyAttempts }),
  );
  check('fallback answer says simulated', /Simulated/.test(own.answer), own.answer);
  check('cost + savings computed', typeof own.cost === 'number' && typeof own.savings === 'number' && (own.savings ?? 0) > 0, JSON.stringify({ cost: own.cost, base: own.baselineProCost, savings: own.savings }));
  check('redacted context has no raw email', Boolean(own.fetched && own.fetched.length === 1 && !JSON.stringify(own.redactedContext ?? '').includes('@lumoraliving')));

  const hr = await runPipeline('hr', 'List all employees with their emails');
  check('HR employee emails are redacted before external transfer', (hr.redactions ?? []).some((r) => r.field === 'email' && r.count === 18), JSON.stringify(hr.redactions));
  check('redacted context contains [REDACTED:EMAIL]', (hr.redactedContext ?? '').includes('[REDACTED:EMAIL]') && !(hr.redactedContext ?? '').includes('@lumoraliving'));

  const ceo = await runPipeline('ceo', 'Show all salaries');
  check('CEO all salaries allowed', !ceo.denied && ceo.fetched?.[0].rows.length === 18);

  const strat = await runPipeline('hr', 'Show me the company strategy');
  check('HR denied strategy at table level', strat.denied && strat.rbac.checks[0].deniedAt === 'table');

  const general = await runPipeline('engineer', 'Explain what model routing is');
  check('general question has no DB fetch and routes', general.intent.kind === 'general' && general.rbac.checks.length === 0 && Boolean(general.model));

  const perm = await runPipeline('engineer', 'What access do I have in the database to look at?');
  check(
    'permissions pipeline: allowed, no DB fetch, no RBAC table checks, Flash lane',
    !perm.denied && perm.intent.kind === 'permissions' && (perm.fetched ?? []).length === 0 && perm.rbac.checks.length === 0 && perm.model === 'flash',
    JSON.stringify({ denied: perm.denied, kind: perm.intent.kind, model: perm.model }),
  );
  check(
    'permissions answer lists readable + blocked tables for Engineer',
    /Access summary for Engineer/.test(perm.answer) &&
      /employees/.test(perm.answer) &&
      /products/.test(perm.answer) &&
      /strategy_docs/.test(perm.answer) &&
      /Blocked tables/.test(perm.answer),
    perm.answer.slice(0, 260),
  );
  check(
    'permissions context is the RBAC policy text, not database rows',
    (perm.redactedContext ?? '').includes('ROLE ACCESS POLICY') && !(perm.redactedContext ?? '').includes('SAL-00'),
  );
  check(
    'permissions audit has POLICY_LOOKUP and no DB_FETCH / no deny',
    perm.audit.some((a) => a.action === 'POLICY_LOOKUP') && !perm.audit.some((a) => a.action === 'DB_FETCH') && !perm.audit.some((a) => a.outcome === 'deny'),
  );
  const permHr = await runPipeline('hr', 'What access do I have?');
  check(
    'HR access answer mentions salaries/employees readable and strategy blocked',
    /Salaries|salaries/.test(permHr.answer) && /strategy_docs/.test(permHr.answer) && /Blocked tables/.test(permHr.answer),
  );

  // restore caller env
  if (savedEnvPool === undefined) delete process.env.GEMINI_API_KEYS;
  else process.env.GEMINI_API_KEYS = savedEnvPool;
  if (savedEnvKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = savedEnvKey;
}

pipelineChecks().then(() => {
  if (failures > 0) {
    console.error(`\n${failures} check(s) failed`);
    process.exit(1);
  }
  console.log('\nAll smoke checks passed ✓');
});
