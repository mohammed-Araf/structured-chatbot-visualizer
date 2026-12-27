// Shared types for the Structured chatbot visualizer.
// Safe to import from both client components and server route handlers.

export type RoleId = 'intern' | 'engineer' | 'manager' | 'hr' | 'finance' | 'ceo';

export const TABLE_IDS = [
  'employees',
  'salaries',
  'customers',
  'products',
  'stores',
  'online_orders',
  'offline_orders',
  'finance_ledger',
  'budgets',
  'strategy_docs',
] as const;

export type TableId = (typeof TABLE_IDS)[number];

export type ModelId = 'flash' | 'pro';

export type FallbackReason =
  | 'missing_key'
  | 'quota_exceeded'
  | 'rate_limited'
  | 'auth_error'
  | 'timeout'
  | 'network_error'
  | 'overloaded'
  | 'model_error';

export type CellValue = string | number;

export type Sensitivity = 'Public' | 'Internal' | 'Confidential' | 'Restricted';

export interface ColumnDef {
  key: string;
  label: string;
  width: number;
  /** PII columns are masked before any context leaves our infrastructure. */
  pii?: boolean;
  align?: 'left' | 'right';
}

export interface TableDef {
  id: TableId;
  label: string;
  icon: string;
  accent: string;
  sensitivity: Sensitivity;
  description: string;
  columns: ColumnDef[];
  rows: Record<string, CellValue>[];
}

// ---------------------------------------------------------------------------
// RBAC
// ---------------------------------------------------------------------------

export type Scope = 'none' | 'self' | 'team' | 'dept' | 'all';

export interface TableAccess {
  scope: Scope;
  columns: 'all' | string[];
}

export type RolePolicy = Partial<Record<TableId, TableAccess>>;

export interface Persona {
  employeeId: string;
  name: string;
  title: string;
  department: string;
  location: string;
  email: string;
}

export interface RoleMeta {
  id: RoleId;
  label: string;
  icon: string;
  /** Strong accent colour */
  color: string;
  /** Pastel background */
  soft: string;
  personaId: string;
  tagline: string;
  can: string[];
  cannot: string[];
}

export type RowRequest =
  | { kind: 'self'; label: string }
  | { kind: 'team'; label: string }
  | { kind: 'dept'; department: string; label: string }
  | { kind: 'employee'; employeeId: string; label: string }
  | { kind: 'all'; label: string }
  | { kind: 'field'; field: string; value: string; label: string };

export interface ParsedIntent {
  /** 'permissions' = the user asks what their role may access; answered from the RBAC matrix, no table rows. */
  kind: 'data' | 'general' | 'permissions';
  tables: TableId[];
  rowRequest: RowRequest | null;
  description: string;
}

export interface AccessRow {
  /** 1-based spreadsheet row; row 1 is the header row, data starts at row 2. */
  rowNumber: number;
  values: Record<string, CellValue>;
}

export interface SelectionRun {
  startCol: number; // 1-based inclusive
  endCol: number; // 1-based inclusive
}

export interface SelectionPlan {
  rows: { rowNumber: number; runs: SelectionRun[] }[];
  hiddenCols: number[]; // 1-based column indexes blocked by column-level RBAC
  permittedCols: number[]; // 1-based column indexes returned to the backend
}

export interface TableAccessResult {
  table: TableId;
  tableLabel: string;
  tableIcon: string;
  sensitivity: Sensitivity;
  allowed: boolean;
  deniedAt?: 'table' | 'row';
  reason: string;
  policyText: string;
  requestedLabel: string;
  /** Number of rows the user's request would have matched without RBAC. */
  requestedCount: number;
  /** Number of rows actually returned (0 when denied). */
  permittedCount: number;
  rows: AccessRow[];
  permittedColumns: string[];
  hiddenColumns: { key: string; label: string; colIndex: number; colLetter: string }[];
  colLetters: string[];
  selection: SelectionPlan | null;
  /** All row numbers that matched the request (used only for denial statistics). */
  requestedRowNumbers: number[];
}

export interface RbacResult {
  allowed: boolean;
  checks: TableAccessResult[];
  summary: string;
}

// ---------------------------------------------------------------------------
// Redaction, routing, usage
// ---------------------------------------------------------------------------

export interface RedactionItem {
  table: TableId;
  field: string;
  label: string;
  count: number;
  token: string;
}

export interface RouteSignal {
  label: string;
  points: number;
}

export interface RouteDecision {
  model: ModelId;
  score: number;
  threshold: number;
  signals: RouteSignal[];
  reasons: string[];
  wordCount: number;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimated: boolean;
}

export interface PricingTable {
  flashIn: number;
  flashOut: number;
  proIn: number;
  proOut: number;
}

// ---------------------------------------------------------------------------
// Audit + pipeline result
// ---------------------------------------------------------------------------

export type AuditOutcome = 'ok' | 'deny' | 'warn' | 'info';

export interface AuditEntry {
  id: string;
  ts: string;
  actor: RoleId;
  actorName: string;
  action: string;
  detail: string;
  outcome: AuditOutcome;
}

export interface FetchedTable {
  table: TableId;
  label: string;
  columns: { key: string; label: string }[];
  rows: AccessRow[];
}

/** Result of trying one API key (and model) from the server-side key pool. */
export interface KeyAttempt {
  /** 1-based position of the key in the pool (the key value itself is never sent to the client) */
  index: number;
  ok: boolean;
  reason?: FallbackReason;
  detail?: string;
  /** Exact model id tried in this attempt (e.g. gemini-4-hydrogen, gemini-3.5-flash-lite) */
  model?: string;
}

export interface PipelineResult {
  id: string;
  createdAt: string;
  role: RoleId;
  persona: Persona;
  prompt: string;
  intent: {
    kind: 'data' | 'general' | 'permissions';
    description: string;
    tables: TableId[];
    requestedLabel: string;
  };
  rbac: RbacResult;
  denied: boolean;
  answer: string;
  model?: ModelId;
  /** Exact Gemini model id used for this lane (e.g. gemini-3.5-flash-lite). */
  modelName?: string;
  routing?: RouteDecision;
  live?: boolean;
  fallbackReason?: FallbackReason;
  fallbackDetail?: string;
  usage?: Usage;
  cost?: number;
  baselineProCost?: number;
  savings?: number;
  pricing?: PricingTable;
  /** Which key in the pool answered (1-based) and how many keys are configured */
  keyIndex?: number;
  keyCount?: number;
  /** Failed attempts before the successful key, or every attempt when all failed */
  keyAttempts?: KeyAttempt[];
  /** True when the Pro lane's primary model failed and a fallback model produced the live answer */
  laneFallback?: boolean;
  /** The primary Pro-lane model that failed before the fallback model answered */
  fallbackFromModel?: string;
  redactions?: RedactionItem[];
  redactedContext?: string;
  fetched?: FetchedTable[];
  audit: AuditEntry[];
}

export interface HealthResult {
  keyConfigured: boolean;
  keyCount: number;
  flashModel: string;
  proModel: string;
  /** Model the Pro lane falls back to when the primary model fails / is too slow (null = disabled) */
  proFallbackModel: string | null;
  pricing: PricingTable;
}

// ---------------------------------------------------------------------------
// Client-side chat sessions
// ---------------------------------------------------------------------------

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  result?: PipelineResult;
  error?: string;
  createdAt: number;
}

export interface RoleSession {
  role: RoleId;
  messages: ChatMessage[];
  audit: AuditEntry[];
  requestCount: number;
  totalCost: number;
  totalSavings: number;
  totalProBaseline: number;
  totalRedacted: number;
  liveCalls: number;
  simulatedCalls: number;
}

export interface SessionResponse {
  role: RoleId;
  persona: Persona;
  meta: RoleMeta;
  expiresAt: number;
}
