import { TABLES, getEmployee } from './data';
import { rolePersona } from './rbac';
import type { ParsedIntent, Persona, RoleId, RowRequest, TableId } from './types';

/**
 * Deterministic, explainable intent parser.
 * It maps a natural-language prompt to (a) the table(s) it touches and
 * (b) the rows it asks for. It NEVER applies permissions — that is the
 * job of the RBAC layer — but it does record what the user *asked* for,
 * which is exactly what the RBAC layer needs to allow or deny.
 */

interface DeptAlias {
  pattern: RegExp;
  department: string;
}

const DEPT_ALIASES: DeptAlias[] = [
  { pattern: /\bengineering\b/, department: 'Engineering' },
  { pattern: /\bproduct design\b|\bdesign team\b|\bdesign dept\b|\bdesign department\b/, department: 'Product Design' },
  { pattern: /\bsales (team|dept|department|org)\b|\bsalespeople\b/, department: 'Sales' },
  { pattern: /\bmarketing\b/, department: 'Marketing' },
  { pattern: /\bfinance (team|dept|department)\b/, department: 'Finance' },
  { pattern: /\b(people|hr) (team|dept|department|ops)\b|\bhuman resources\b|\bpeople ops\b/, department: 'People' },
  { pattern: /\bcustomer success\b/, department: 'Customer Success' },
  { pattern: /\boperations\b|\bops team\b/, department: 'Operations' },
  { pattern: /\bretail (team|dept|department|staff)\b/, department: 'Retail' },
  { pattern: /\bexecutive (team|dept|department|committee)\b/, department: 'Executive' },
];

interface EmployeeAlias {
  pattern: RegExp;
  employeeId: string;
}

const EMPLOYEE_ALIASES: EmployeeAlias[] = [
  { pattern: /\bchief executive officer\b|\bceo\b/, employeeId: 'E001' },
  { pattern: /\bchief financial officer\b|\bcfo\b/, employeeId: 'E002' },
  { pattern: /\bvp of sales\b|\bvp sales\b|\bvice president of sales\b/, employeeId: 'E011' },
  { pattern: /\bengineering manager\b/, employeeId: 'E003' },
  { pattern: /\bhr business partner\b/, employeeId: 'E010' },
  { pattern: /\bfinance analyst\b/, employeeId: 'E012' },
  { pattern: /\bdesign lead\b/, employeeId: 'E009' },
  { pattern: /\bmarketing manager\b/, employeeId: 'E013' },
  { pattern: /\bcustomer success lead\b/, employeeId: 'E014' },
  { pattern: /\boperations manager\b/, employeeId: 'E015' },
  { pattern: /\bretail store manager\b|\bstore manager\b/, employeeId: 'E016' },
  { pattern: /\bsales associate\b/, employeeId: 'E017' },
  { pattern: /\bdata analyst\b/, employeeId: 'E018' },
  { pattern: /\bqa engineer\b/, employeeId: 'E008' },
  { pattern: /\bsenior software engineer\b/, employeeId: 'E005' },
  { pattern: /\bproduct design intern\b|\bdesign intern\b/, employeeId: 'E004' },
];

function hasPhrase(prompt: string, phrase: string): boolean {
  const escaped = phrase.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`).test(prompt);
}

function findLabeledEmployee(prompt: string): { employeeId: string; name: string; via: string } | null {
  // 1. full names
  for (const row of TABLES.employees.rows) {
    const full = String(row.name).toLowerCase();
    if (hasPhrase(prompt, full)) return { employeeId: String(row.id), name: String(row.name), via: 'full name' };
  }
  // 2. role-title aliases
  for (const alias of EMPLOYEE_ALIASES) {
    if (alias.pattern.test(prompt)) {
      const row = getEmployee(alias.employeeId);
      if (row) return { employeeId: alias.employeeId, name: String(row.name), via: String(row.title) };
    }
  }
  // 3. unique first names
  for (const row of TABLES.employees.rows) {
    const first = String(row.name).toLowerCase().split(' ')[0];
    const same = TABLES.employees.rows.filter((r) => String(r.name).toLowerCase().split(' ')[0] === first);
    if (same.length === 1 && hasPhrase(prompt, first)) {
      return { employeeId: String(row.id), name: String(row.name), via: 'first name' };
    }
  }
  return null;
}

function detectDepartment(prompt: string): string | null {
  for (const d of DEPT_ALIASES) if (d.pattern.test(prompt)) return d.department;
  return null;
}

interface Signals {
  strategy: boolean;
  budgets: boolean;
  finance: boolean;
  onlineOrders: boolean;
  offlineOrders: boolean;
  genericOrders: boolean;
  salaries: boolean;
  customers: boolean;
  products: boolean;
  stores: boolean;
  employees: boolean;
}

function detectSignals(prompt: string): Signals {
  const offline = /\boffline\b|\bin-?store\b|\bwalk-?in\b|\bretail (orders?|sales)\b|\bstore (orders?|sales)\b/.test(prompt);
  const onlineRaw = /\bonline\b|\be-?commerce\b|\bwebsite\b|\bweb (store|orders?|sales)\b|\bapp orders?\b|\bdigital (orders?|sales)\b/.test(prompt);
  const commerceContext = /\b(orders?|sales|revenue|sold|purchases?|channels?|stores?|shops?|compare|comparison|vs|versus)\b/.test(prompt) || offline;
  const online = onlineRaw && commerceContext;
  const salesWord = /\bsales\b/.test(prompt) && !/\bsales (team|dept|department|org|people|staff|rep)\b/.test(prompt);
  const orderWord = /\b(orders?|purchases?|sold|units sold|bestsellers?|best sellers?)\b/.test(prompt);
  const revenueWord = /\brevenue\b/.test(prompt);
  const genericOrders = (salesWord || revenueWord || orderWord) && !online && !offline;

  const financeStrong =
    /\b(ledger|general ledger|financials?|financial (report|statement|summary)|expenses?|profit|profitability|p&l|profit and loss|burn rate|cash ?flow|accounting|opex|capex|cogs|cost of goods|gross margin|net income|income statement|payroll entries|marketing spend|revenue and|total revenue|total expenses)\b/.test(
      prompt,
    );

  return {
    strategy: /\b(strategy|strategic|roadmap|acquisition|merger|takeover|board memo|expansion plan|pricing overhaul|store closure|layoffs?|restructuring|secret plan|confidential (docs?|memos?|plans?)|strategy docs?)\b/.test(prompt),
    budgets: /\b(budgets?|allocated|spending plan|department spend|remaining budget)\b/.test(prompt),
    finance: financeStrong,
    onlineOrders: online,
    offlineOrders: offline,
    genericOrders,
    salaries: /\b(salary|salaries|compensation|total comp|comp package|paycheck|paychecks|pay|paid|earns?|earnings?|wages?|remuneration|ctc)\b|\bhow much (does|do) .* (make|earn)\b/.test(prompt),
    customers: /\b(customers?|clients?|buyers?|lifetime value|ltv|b2b accounts?)\b/.test(prompt),
    products: /\b(products?|catalog|catalogue|inventory|in stock|stock levels?|stock_qty|skus?|merchandise|price list)\b/.test(prompt),
    stores: /\b(stores?|branches|outlets|showrooms?|retail locations?|monthly rent)\b/.test(prompt),
    employees: /\b(employees?|staff|team|directory|headcount|workforce|org(anization)? chart|colleagues?|who works|who reports|reports to|profile|designation|interns?|engineers?|designers?|joined the company|employee record)\b|\b(who is|who's)\b.*\b(ceo|cfo|vp|manager|lead|analyst|partner)\b/.test(prompt),
  };
}

function buildRowRequest(
  prompt: string,
  tables: TableId[],
  role: RoleId,
  persona: Persona,
): RowRequest {
  const primary = tables[0];
  const lowerPrompt = prompt;

  // ---- People tables (employees / salaries) and budgets: ownership logic ----
  if (primary === 'salaries' || primary === 'employees') {
    const noun = primary === 'salaries' ? 'salary record' : 'employee record';

    if (/\b(my|our) manager\b|\bmanager'?s (salary|compensation|pay|record)\b/.test(lowerPrompt)) {
      const own = getEmployee(persona.employeeId);
      const mgrId = own ? String(own.manager_id) : '—';
      if (mgrId && mgrId !== '—') {
        const mgr = getEmployee(mgrId);
        if (mgr) {
          return {
            kind: 'employee',
            employeeId: mgrId,
            label: `my manager ${mgr.name} (${mgrId})`,
          };
        }
      }
    }

    const dept = detectDepartment(lowerPrompt);
    const explicitTeam = /\b(my|our) team\b|\bmy (direct )?reports\b|\bteam members?\b|\bteam'?s?\b/.test(lowerPrompt);
    if (explicitTeam) {
      if (dept && !/\b(my|our) team\b/.test(lowerPrompt)) {
        return { kind: 'dept', department: dept, label: `${dept} department` };
      }
      return { kind: 'team', label: `my team (${persona.department})` };
    }

    if (dept) return { kind: 'dept', department: dept, label: `${dept} department` };

    const named = findLabeledEmployee(lowerPrompt);
    if (named) {
      return { kind: 'employee', employeeId: named.employeeId, label: `${named.name} (${named.employeeId})` };
    }

    const selfish = /\b(my|mine|own|myself)\b|\bhow much (do|does) i\b|\bwhat do i (make|earn)\b|\bi (make|earn)\b|\bfor me\b/.test(lowerPrompt);
    if (selfish) {
      return { kind: 'self', label: primary === 'salaries' ? `own ${noun}` : `own employee record` };
    }

    if (/\bteam\b/.test(lowerPrompt)) return { kind: 'team', label: `my team (${persona.department})` };

    return { kind: 'all', label: primary === 'salaries' ? 'all salaries (company-wide)' : 'all employees (company-wide)' };
  }

  if (primary === 'budgets') {
    const dept = detectDepartment(lowerPrompt);
    if (dept) return { kind: 'dept', department: dept, label: `${dept} budget` };
    if (/\b(my|our) (department|dept|team)\b|\bmy budget\b/.test(lowerPrompt)) {
      return { kind: 'dept', department: persona.department, label: `${persona.department} department budget` };
    }
    return { kind: 'all', label: 'all department budgets' };
  }

  if (primary === 'customers') {
    const seg = /\b(enterprise)\b/.test(lowerPrompt) ? 'Enterprise' : /\b(smb|small business)\b/.test(lowerPrompt) ? 'SMB' : /\b(consumer|individual)\b/.test(lowerPrompt) ? 'Consumer' : null;
    if (seg) return { kind: 'field', field: 'segment', value: seg, label: `customers where segment = ${seg}` };
    const tier = /\b(platinum)\b/.test(lowerPrompt) ? 'Platinum' : /\b(gold)\b/.test(lowerPrompt) ? 'Gold' : /\b(silver)\b/.test(lowerPrompt) ? 'Silver' : /\b(bronze)\b/.test(lowerPrompt) ? 'Bronze' : null;
    if (tier) return { kind: 'field', field: 'loyalty_tier', value: tier, label: `customers where loyalty_tier = ${tier}` };
    return { kind: 'all', label: 'all customer records' };
  }

  if (primary === 'products') {
    const cats = ['Smart Home', 'Lighting', 'Audio', 'Kitchen', 'Wearables', 'Accessories'];
    for (const c of cats) {
      if (hasPhrase(lowerPrompt, c.toLowerCase()) || (c === 'Smart Home' && /\bsmart[- ]home\b/.test(lowerPrompt))) {
        return { kind: 'field', field: 'category', value: c, label: `products where category = ${c}` };
      }
    }
    if (/\blow stock\b|\brunning low\b/.test(lowerPrompt)) {
      // handled as an informational request in the answer, still returns the product table
      return { kind: 'all', label: 'all products (low stock check)' };
    }
    return { kind: 'all', label: 'all products' };
  }

  if (primary === 'stores') {
    const formats = ['Flagship', 'Mall', 'Street'];
    for (const f of formats) if (hasPhrase(lowerPrompt, f.toLowerCase())) return { kind: 'field', field: 'format', value: f, label: `stores where format = ${f}` };
    return { kind: 'all', label: 'all retail stores' };
  }

  if (primary === 'online_orders' || primary === 'offline_orders') {
    const statuses = ['Delivered', 'Shipped', 'Processing', 'Returned', 'Completed', 'Cancelled'];
    for (const s of statuses) {
      if (hasPhrase(lowerPrompt, s.toLowerCase())) return { kind: 'field', field: 'status', value: s, label: `orders where status = ${s}` };
    }
    return { kind: 'all', label: tables.length > 1 ? 'all online + offline orders' : `all ${primary === 'online_orders' ? 'online' : 'offline'} orders` };
  }

  if (primary === 'finance_ledger') {
    const cats = ['Revenue', 'COGS', 'Payroll', 'Marketing', 'Opex', 'Capex', 'Refunds'];
    for (const c of cats) {
      if (hasPhrase(lowerPrompt, c.toLowerCase())) return { kind: 'field', field: 'category', value: c, label: `ledger entries where category = ${c}` };
    }
    return { kind: 'all', label: 'all finance ledger entries' };
  }

  if (primary === 'strategy_docs') {
    const cats = ['M&A', 'Expansion', 'Product', 'Pricing', 'Restructuring', 'Sales', 'ESG', 'People'];
    for (const c of cats) {
      const variants = c === 'M&A' ? /\bm&a\b|\bmergers?\b|\bacquisitions?\b/ : new RegExp(`\\b${c.toLowerCase()}\\b`);
      if (variants.test(lowerPrompt)) return { kind: 'field', field: 'category', value: c, label: `strategy docs where category = ${c}` };
    }
    const prios = ['Critical', 'High', 'Medium'];
    for (const p of prios) if (hasPhrase(lowerPrompt, p.toLowerCase())) return { kind: 'field', field: 'priority', value: p, label: `strategy docs where priority = ${p}` };
    return { kind: 'all', label: 'all strategy documents' };
  }

  return { kind: 'all', label: 'all rows' };
}

const GENERAL_HINTS = /^(hi|hello|hey|help|what can you do|who are you|thanks|thank you)\b/i;

/**
 * Questions about the session role's OWN access ("What access do I have?",
 * "What can I see in the database?", "Show my permissions"). These are
 * answered from the RBAC permission matrix — no table rows are read.
 * Prompts that name specific data (salary, customers, orders, …) are NOT
 * permission questions; they go through the normal table request path so
 * RBAC can allow or deny them properly.
 */
const SPECIFIC_DATA_WORDS =
  /\b(salary|salaries|compensation|pay|bonus|stock|equity|customers?|orders?|ledger|budgets?|strategy|products?|stores?|employees?|staff|team'?s?|revenue|expenses?|emails?|phones?|finance|invoice|sales)\b/;

const PERMISSION_PATTERNS: RegExp[] = [
  /\b(my|role'?s?|own)\s+(access|permissions?|rights?|clearance)\b/,
  /\bwhat\s+(access|permissions?|rights?|data|tables?|records?|information|info)\b[^?]{0,50}\b(do|does|can|could)\s+(i|my role|we)\b/,
  /\bwhat\s+(can|may|could|am i (allowed|permitted|able) to)\s+(i|my role)?\s*(access|see|view|read|look at|query|browse|get)\b/,
  /\b(which|what)\s+(tables?|data|datasets?|records?|information|info)\b[^?]{0,40}\b(can|may|do|does)\s+(i|my role)\b/,
  /\bwhat\s+(access|permissions?)\b[^?]{0,30}\bhave\b/,
  /\b(show|list|display|explain|tell me)\b[^?]{0,30}\b(my|role'?s?|own)\s+(access|permissions?|rights?)\b/,
  /\b(am i|is my role)\s+(allowed|permitted|able)\s+to\s+(access|see|view|read)\b/,
  /\bwhat\s+(am i|is my role)\s+(allowed|permitted|able)\b/,
];

export function looksLikePermissionQuestion(prompt: string): boolean {
  const p = prompt.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!p || SPECIFIC_DATA_WORDS.test(p)) return false;
  return PERMISSION_PATTERNS.some((re) => re.test(p));
}

export function parseIntent(prompt: string, role: RoleId): { intent: ParsedIntent; persona: Persona } {
  const persona = rolePersona(role);
  const p = prompt.toLowerCase().replace(/\s+/g, ' ').trim();

  if (!p || GENERAL_HINTS.test(p)) {
    return {
      persona,
      intent: { kind: 'general', tables: [], rowRequest: null, description: 'General question — no company data requested' },
    };
  }

  if (looksLikePermissionQuestion(p)) {
    return {
      persona,
      intent: {
        kind: 'permissions',
        tables: [],
        rowRequest: null,
        description: 'Explain the session role’s own RBAC access (no table rows requested)',
      },
    };
  }

  const s = detectSignals(p);
  let tables: TableId[] = [];

  if (s.strategy) tables = ['strategy_docs'];
  else if (s.budgets) tables = ['budgets'];
  else if (s.finance) tables = ['finance_ledger'];
  else if (s.onlineOrders && s.offlineOrders) tables = ['online_orders', 'offline_orders'];
  else if (s.onlineOrders) tables = ['online_orders'];
  else if (s.offlineOrders) tables = ['offline_orders'];
  else if (s.genericOrders) tables = ['online_orders', 'offline_orders'];
  else if (s.salaries) tables = ['salaries'];
  else if (s.customers) tables = ['customers'];
  else if (s.products) tables = ['products'];
  else if (s.stores) tables = ['stores'];
  else if (s.employees) tables = ['employees'];

  if (tables.length === 0) {
    return {
      persona,
      intent: { kind: 'general', tables: [], rowRequest: null, description: 'General question — no company data requested' },
    };
  }

  const request = buildRowRequest(p, tables, role, persona);
  const tableLabels = tables.map((t) => TABLES[t].label).join(' + ');
  return {
    persona,
    intent: {
      kind: 'data',
      tables,
      rowRequest: request,
      description: `Read ${tableLabels} → ${request.label}`,
    },
  };
}
