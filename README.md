# Structured chatbot visualizer

**An animated, zoomable canvas that shows the full lifecycle of an AI request — literally packet by packet.**

Built as an AI & Workflow Automation portfolio project. You pick a role (Intern, Engineer, Manager, HR, Finance, CEO), ask a question about a fictional company's database, and watch your prompt travel as a cartoon packet through pipes and old-sci-fi machines:

```
Chat UI → API Gateway (session auth + RBAC) → Database fetch (Excel-style cell selection)
        → Context Builder (PII redaction) → Model Router (Flash vs Pro) → Gemini API (external)
        → completion packet returns to the Chat UI
```

Every step is real code, not a mock-up: the gateway really checks permissions before reading any row, the backend really reads only permitted rows/columns, PII is really masked before anything is sent out, the router really chooses the model with explainable rules, and the server really calls the Gemini API when a key is configured — with a **clearly labelled** simulation fallback when it isn't.

![World overview](docs/screenshots/world-overview.png)

| Intern asks for their own salary (Excel-style fetch) | Intern asks for the CEO's salary (blocked) |
| --- | --- |
| ![DB scan](docs/screenshots/db-scan.png) | ![Denied](docs/screenshots/intern-denied.png) |

| HR emails are masked before leaving our servers | Denied table stays locked (zoomable) |
| --- | --- |
| ![PII redaction](docs/screenshots/pii-redaction.png) | ![Denied table](docs/screenshots/denied-table.png) |

| Live Flash lane (`gemini-3.5-flash-lite`) | Live Pro lane (`gemini-4-hydrogen`) |
| --- | --- |
| ![Live Flash answer](docs/screenshots/live-flash-answer.png) | ![Live Pro answer](docs/screenshots/ceo-pro-answer.png) |

| Router decision (Pro lane) | Usage, savings & price table |
| --- | --- |
| ![Router decision](docs/screenshots/router-decision.png) | ![Usage panel](docs/screenshots/usage-panel.png) |

| Multi-key failover succeeded (key #1 failed → key #2 live) | Pro lane: Hydrogen too slow → live fallback model |
| --- | --- |
| ![Key failover](docs/screenshots/key-failover.png) | ![Pro fallback](docs/screenshots/pro-fallback-live.png) |

| Every key/model attempt failed (listed in the chat box) | Waiting state with timer + Cancel |
| --- | --- |
| ![All attempts failed](docs/screenshots/all-keys-failed.png) | ![Waiting](docs/screenshots/waiting-cancel.png) |

---

## What you can do in the demo

1. **Pick a role** on the left card. Each role is its own session with its own chat history, its own signed httpOnly session cookie, its own persona and its own permissions. Switching role switches session — you cannot carry one role's access into another.
2. **Send a prompt** (or tap a role preset). A packet rides the pipes; the camera follows the active machine; use the playback bar to **pause, step forward/backward, scrub, change speed, restart, skip to end or toggle camera follow**.
3. **Ask what you can access** — e.g. *"What access do I have in the database to look at?"* or *"Show me my permissions"*. This is a **permission question**: no table rows are read; the backend attaches the session role's own RBAC matrix (readable tables, row scopes, blocked columns, blocked tables) to the prompt, and the model explains it. The flash answer lists exactly what that role may read and what is blocked. Prompts naming specific data (e.g. *"Can I see the CEO's salary?"*) still go through the normal data path and are allowed/denied by RBAC.
4. **Watch the RBAC decision at the gateway**:
   - Intern → *"What is my salary?"* → **ALLOWED**, only row 5 of `salaries` is opened, and the `stock_value` column (E) is blocked because Interns may not read equity.
   - Intern → *"Show all salaries"* or *"What is the CEO's salary?"* → **DENIED at the gateway** before any database read. The packet turns red, the requested rows are hatched but never read, the table shows `ACCESS DENIED`, and no model is called ($0.00).
   - CEO → *"Show all salaries"* → all 18 rows are swept cell by cell and returned.
5. **Watch the database fetch like Excel**: the camera flies to the real table on the canvas; a selection box starts at the first cell of a matched row, sweeps across columns, reads the next row, and a floating badge shows the exact cell reference and value being read (e.g. `C5 = 48,000`). Completed rows are highlighted and then *sucked* up the pipe as a data packet. Column-level blocks are hatched and labelled (e.g. `🔒 stock_value blocked`). Sequential fetches (e.g. online orders then offline orders) run one after another.
6. **Watch PII redaction**: HR can read employee emails internally, but the Context Builder replaces every PII value with tokens (`[REDACTED:EMAIL]`, `[REDACTED:PHONE]`) before the context leaves our servers. The redacted context is what the model receives.
7. **Watch the router decide**: a deterministic complexity score (visible signals + threshold) swings the gauge to **Flash** for simple prompts (e.g. *"What is my salary?"*, score −1) or **Pro** for analytical / multi-part prompts (e.g. *"Compare online vs offline orders and analyze which channel performs better"*). Tokens, actual cost, always-Pro baseline and savings are shown on every answer.
8. **Explore the full database** on the canvas — 10 tables, 144 rows, 92 columns, drawn as real spreadsheets with cell references. Use the **🌍 World** button to fit everything, or click any table in **Audit · usage · DB → Database** to fly to it and zoom in.
9. **Open `📜 Audit · usage · DB`** (top-right) for:
   - **Audit**: every auth, RBAC allow/deny, DB read, redaction, route, model call and fallback for the current role's session.
   - **Usage**: cumulative savings vs always-Pro, spend, live vs simulated calls, PII values masked, denied requests, last routing breakdown and the price table.
   - **Database**: all tables with sensitivity labels, click-to-zoom, and the current role's permission matrix.

> The canvas is intentionally much larger than the screen. At normal zoom you see the active stage; scroll to zoom, drag to pan, or use the zoom buttons (Start / Flow / World). Zoom into the Database Vault to read any table cell.

---

## Honest architecture

```
Browser (Next.js client)                          Server (Next.js route handlers)                    Internet
┌──────────────────────────┐   prompt (cookie)   ┌──────────────────────────────────────────┐      ┌──────────────────┐
│ Role-scoped sessions      │ ──────────────────▶ │ /api/chat                                │      │                  │
│ (localStorage per role)   │                     │  1 verify signed httpOnly session cookie │      │  Google Gemini   │
│ Chat card + player        │ ◀────────────────── │  2 parse intent (deterministic)          │ ───▶ │  API (v1beta)    │
│ Animated world            │  result + audit     │  3 RBAC evaluate (table → row → column)  │ ◀─── │  Flash or Pro    │
└──────────────────────────┘                     │  4 DB read: only permitted rows/columns  │      └──────────────────┘
                                                  │  5 PII redaction → context text          │        only when the
                                                  │  6 deterministic router                  │        server has a key
                                                  │  7 call Gemini or clearly-labelled       │        and quota left
                                                  │    local simulation fallback             │
                                                  └──────────────────────────────────────────┘
```

- **Role sessions are server-enforced.** `POST /api/session { role }` sets an HMAC-signed `httpOnly` cookie (`SESSION_SECRET`). `/api/chat` ignores any role sent by the browser and derives role + persona from the verified cookie only.
- **Denials happen before any DB read.** The deterministic intent parser works out *what the user asked for* (table(s) + row request), the RBAC layer compares that against the role's policy (table access → row scope → permitted columns) and blocks the request at the gateway if anything is out of scope. No rows are loaded, no PII is touched, no model is called.
- **The database read only returns permitted rows and columns.** Row scopes: `self`, `team` (self + direct reports), `dept`, `all`, `none`. Column lists are per role (e.g. Intern/Engineer/Manager never get `stock_value`; Finance never gets customer name/email/phone; CEO and HR get everything they are entitled to).
- **PII redaction is a separate second layer.** Columns flagged `pii` (`employees.email`, `employees.phone`, `customers.name`, `customers.email`, `customers.phone`) are tokenised in the context sent to the model, even for roles allowed to see them internally. The canvas shows the unredacted rows as part of the internal database, and the redacted context that actually leaves the building.
- **Only the redacted context + prompt is sent externally.** The browser never talks to Google; the API key lives only on the server (`GEMINI_API_KEY`, sent via `x-goog-api-key`).
- **The router is deterministic and explainable** — no hidden LLM call. Signals: prompt length, analytical language, multi-part asks, context size, quantitative/strategy dataset + analysis. Score ≥ 2 → Pro, otherwise Flash. Every signal and point value is shown and logged.
- **Costs are computed from real token usage** (`usageMetadata` from Gemini, including thinking tokens, or an explicit estimate flagged `(est.)` in simulation) using current list prices (checked against Google's pricing page, Dec 2026):
  - Flash lane, default model **`gemini-3.5-flash-lite`**: **$0.30 / 1M input**, **$2.50 / 1M output**
  - Pro lane, default primary model **`gemini-4-hydrogen`** (a frontier reasoning model available on Google's **free tier**): **$1.50 / 1M input**, **$7.50 / 1M output**. Optional fallback model **`gemini-3.5-flash-lite`** (used when the primary is slow/unavailable on the free tier): **$0.30 / $2.50**
  - Optional literal Pro model **`gemini-pro-latest`** (Gemini 3.1 Pro, **not** on the free tier): **$2.00 / 1M input**, **$12.00 / 1M output** for prompts ≤ 200k
  - `savings = cost_same_tokens_at_Pro_lane_prices − actual_cost_at_the_model_that_answered`. A primary-Pro answer shows "Pro lane chosen — no Flash saving"; a Pro-lane fallback answer is priced at Flash rates and shows the real saving. Thinking tokens are billed as output tokens and included in usage/cost.
  - Google's older `gemini-2.5-flash` / `gemini-2.5-pro` now return **404 for new API keys**, so the defaults above are current models; override with `GEMINI_FLASH_MODEL` / `GEMINI_PRO_MODEL` and update `PRICING` in `lib/router.ts` if you switch models.

### Transparent fallback (no silent simulation)

If `GEMINI_API_KEY` is missing, rejected, out of quota, rate-limited, times out or the network fails, the request falls back to a deterministic local simulation. That fallback is **never silent**:

- the chat badge shows **`◐ SIMULATED — <reason>`** (e.g. `GEMINI_API_KEY not set`, `Gemini quota exceeded`, `Gemini rejected the API key`);
- a yellow note under the answer explains the reason and that no live call succeeded;
- the Gemini machine on the canvas shows a `SIMULATED` pill and the failure reason;
- the audit log records a `GEMINI_FALLBACK` entry with the exact upstream error;
- the simulation itself is built **only from the redacted rows** the model would have received, so it cannot leak anything the live model wouldn't see;
- the top-right pill shows at a glance whether a Gemini key is configured on the server.

Error mapping: missing key, HTTP 429 quota vs rate limit, invalid/revoked API key (400/401/403), overloaded model (HTTP 502/503/504 / `UNAVAILABLE`), timeout, network error, deprecated/unknown model or blocked output. Upstream error text is compacted to one short line for the UI and audit log.

### Multi-key pool + Pro-lane fallback chain (built for the free tier)

Set `GEMINI_API_KEYS` to a comma-separated list of keys from different Google accounts / projects (`GEMINI_API_KEY` still works for a single key). Each account carries its own free-tier quota, so 3 accounts ≈ **1,500 Flash-lite requests/day** and **60 Hydrogen requests/day**.

For every prompt the server runs a **bounded failover loop** (total budget `GEMINI_TOTAL_BUDGET_MS`, default **34 s** — comfortably inside Vercel's free Hobby plan 60 s function limit):

1. **Flash lane** (`gemini-3.5-flash-lite`, typically 1–4 s): key-level error (quota 429, rate limit, invalid key, network) → next key in the pool. Model-level error → no fallback model configured for Flash → done (simulated fallback).
2. **Pro lane** (`gemini-4-hydrogen` primary): its free-tier latency is wildly variable — the same prompt was observed taking **4 s, 15 s, 32 s and 55 s+** depending on Google's queue. So each primary attempt is capped at `GEMINI_PRO_TIMEOUT_MS` (default **10 s**):
   - **Key-level error** (quota, rate limit, invalid key, network) → next key with the same model.
   - **Model-level error** (timeout, overloaded 503, model error) → switch to the **fallback model** `GEMINI_PRO_FALLBACK_MODEL` (default **`gemini-3.5-flash-lite`**, typically 1–3 s), starting from key #1 again because its quota bucket is separate. Set `GEMINI_PRO_FALLBACK_MODEL=off` to disable this.
   - On the **last** model in the chain (the fallback for Pro, or the only model for Flash) **every** error rotates to the next key — a transient 503/high-demand or timeout can clear on another account/project. If all keys fail on it too, the loop ends and the simulated fallback is shown with every attempt listed.
3. Every attempt records `{ key #, model, reason, detail }` in the response, the audit log and the UI:
   - **Live after failover:** badges `🔑 key 1/3 · failover` and `↪ fallback model` when the Pro-lane fallback answered, plus a blue note like *"Model + key failover: key #1 (gemini-4-hydrogen) failed (Gemini request timed out) → answered live with gemini-3.5-flash-lite on key #1/3."*
   - **All attempts fail:** the chat box shows a yellow card listing every attempt (`Key #1 · gemini-4-hydrogen · Gemini request timed out — …`, `Key #2 · …`, `Key #1 · gemini-3.5-flash-lite · …`) and a deterministic simulated answer built only from the redacted rows. The header reads "All N Gemini API keys failed" when one model was tried, or "Every Gemini attempt failed (N attempts across K key(s) & M models)". With 3 invalid keys × 2 models the server still answers in **< 1 s**; the slowest realistic path is ~10 s primary + ~2 s fallback.
   - The audit log records every `GEMINI_KEY_FAIL` (`Key #1/3 · gemini-4-hydrogen failed (…) → switching model`), the successful `GEMINI_CALL` (`as the Pro-lane fallback (primary gemini-4-hydrogen failed) via key #1/3`) or the final `GEMINI_FALLBACK`.
4. **Pricing follows the model that actually answered.** A Pro-lane answer produced by the fallback `gemini-3.5-flash-lite` is priced at Flash rates ($0.30/$2.50) while the "always-Pro lane" baseline stays at $1.50/$7.50, so the dashboard shows the real saving next to `↪ fallback model`. A primary Hydrogen answer shows "Pro lane chosen — no Flash saving".
5. **Waiting is visible and cancellable.** After sending, the chat bubble resets the canvas, shows a live timer + hint ("Usually a few seconds. If a key is out of quota or a model is slow, the next key / fallback model is tried automatically and every attempt is shown here.") and a **✕ Cancel** button. A 90 s client-side safety timeout converts a dead connection into an error bubble rather than an endless spinner.
6. Key values never leave the server; the browser sees only key numbers (`#1`, `#2`, …) and counts. Health reports `keyCount` and `proFallbackModel`, so the top pill reads e.g. `🟢 3 Gemini keys configured · auto-failover`.

> **Free-tier limits (read from AI Studio → Rate Limit for the free "Default Gemini Project", Dec 2026) and observed latency:**
>
> | Lane / role | Model | Free-tier test limits | Paid price / 1M (in / out) | Observed latency (free tier) |
> | --- | --- | --- | --- | --- |
> | Flash | `gemini-3.5-flash-lite` | 15 RPM · 250K TPM · 500 RPD | $0.30 / $2.50 | 1–4 s |
> | Pro primary | `gemini-4-hydrogen` | 5 RPM · 250K TPM · 20 RPD | $1.50 / $7.50 | **4–55 s+ (varies wildly)** |
> | Pro fallback | `gemini-3.5-flash-lite` | same bucket as Flash | $0.30 / $2.50 | 1–3 s |
> | other free-tier models seen | `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-helium` | 5 RPM · 250K TPM · 20 RPD | vary | 25 s+ in probes |
> | literal Pro | `gemini-pro-latest` → Gemini 3.1 Pro | **0** — not available on free tier (HTTP 429, limit 0) | $2.00 / $12.00 | 429 |
>
> Everything runs on **free keys**: Flash lane 1–4 s; Pro lane tries Hydrogen for at most 10 s, then answers live via the fast fallback in ~1–3 s more — total ≈ 11–13 s worst case, usually fast failover (< 2 s) when quotas are exhausted. Setting `GEMINI_PRO_MODEL=gemini-pro-latest` on a free key yields `HTTP 429 RESOURCE_EXHAUSTED … limit: 0` → `SIMULATED — Gemini quota exceeded`. `GEMINI_THINKING_LEVEL` (default `low`) controls thinking on reasoning models; `gemini-4-hydrogen` rejects `MINIMAL`, and `thinkingBudget` is rejected by the flash-lite models, so `thinkingLevel` is used for both lanes.

---

## Roles & permissions

| Role (persona) | employees | salaries | customers | products / stores | online / offline orders | finance_ledger | budgets | strategy_docs |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Intern** — Maya Fernandes (E004) | own row, no email/phone | own row only, no `stock_value` | — | all | — | — | — | — |
| **Engineer** — Arjun Mehta (E007) | Engineering dept, no email/phone | own row only, no `stock_value` | — | all | — | — | — | — |
| **Manager** — Sofia Iyer (E003) | own team, email allowed, no phone | own team (self + 5 reports), no `stock_value` | — | all | — | — | Engineering dept only | — |
| **HR** — Neha Kapoor (E010) | all rows, all columns | all rows, all columns | — | all | — | — | People dept only | — |
| **Finance** — Rohan Shetty (E012) | all rows, no email/phone | all rows, all columns | all rows, **no name/email/phone columns** | all | all | all | all | — |
| **CEO** — Aditi Rao (E001) | all | all | all | all | all | all | all | all |

Even when a role may read PII columns, those values are redacted before reaching Gemini. Sensitivity labels are shown on every table: `Public`, `Internal`, `Confidential`, `Restricted`.

### Example prompts to try

| Role | Prompt | What happens |
| --- | --- | --- |
| Intern | `What is my salary?` | Allowed · Flash · reads only `salaries` row 5 cells A–D & F–H, column E blocked · `$48,000` |
| Intern | `Show all salaries` | **Denied** at gateway (row-level scope: 18 rows matched, 0 permitted) |
| Intern | `What is the CEO's salary?` | **Denied** (row-level: only own row allowed) |
| Intern | `What is my manager's salary?` | **Denied** (manager is E009, not self) |
| Engineer | `Show the Engineering team` | Allowed · 6 rows · email/phone columns blocked by RBAC |
| Manager | `What are my team's salaries?` | Allowed · 6 rows · only A–D & F–H |
| Manager | `What is the CEO's salary?` | **Denied** |
| HR | `List all employees with their emails` | Allowed · 18 rows · 36 PII values masked (email ×18, phone ×18) before Gemini |
| HR | `Show me the company strategy` | **Denied** (table-level: no access to `strategy_docs`, Restricted) |
| Finance | `Show customer emails` | Allowed rows, **name/email/phone columns blocked at DB level** |
| Finance | `Show the finance ledger` | Allowed · all 16 entries |
| CEO | `Show all salaries` | Allowed · all 18 rows · Flash (simple request) |
| CEO | `Compare online vs offline orders and analyze which channel performs better` | Allowed · sequential fetch of both order tables (40 rows) · **Pro** (score ≥ 2) |
| CEO | `Summarize our strategy docs` | Allowed · 8 docs · **Pro** |
| Any | `What access do I have in the database to look at?` | **Permission question** · no table rows read · backend attaches that role's RBAC matrix (readable tables, row scopes, blocked columns/tables) · Flash · audit `POLICY_LOOKUP` |
| Any | `Explain what model routing is in simple terms` | General question · no DB fetch, no RBAC table check · Flash |

---

## The synthetic company dataset

**Lumora Living Inc.** — a fictional smart-home & lifestyle product company (HQ Austin, TX; sells online and through 10 retail stores; 18 employees). Everything is synthetic; no real personal data is used.

| Table | Rows | Cols | Sensitivity | Notes |
| --- | --- | --- | --- | --- |
| `employees` | 18 | 10 | Internal | directory; `email`, `phone` are PII columns |
| `salaries` | 18 | 8 | Restricted | base, bonus, equity value, band, effective date |
| `customers` | 14 | 10 | Confidential | consumer + SMB + enterprise accounts; `name`, `email`, `phone` are PII |
| `products` | 12 | 8 | Public | price, unit cost, stock, warehouse, launch date |
| `stores` | 10 | 8 | Public | location, format, sq ft, monthly rent |
| `online_orders` | 22 | 11 | Confidential | e-commerce order lines (2026) |
| `offline_orders` | 18 | 12 | Confidential | in-store POS order lines across 10 stores |
| `finance_ledger` | 16 | 9 | Restricted | monthly revenue, COGS, payroll, marketing, opex, capex, refunds |
| `budgets` | 8 | 8 | Confidential | FY2026 department budgets |
| `strategy_docs` | 8 | 8 | Restricted | executive memos: M&A, expansion, pricing, restructuring, etc. |

Totals: **10 tables · 144 rows · 92 columns**. Totals for salaries/ledger/budgets were checked to add up (e.g. FY2026 allocated = spent + remaining).

---

## Tech stack

- **Next.js 16** (App Router, Turbopack) + **React 19** + **TypeScript** (strict)
- No UI or animation libraries: custom **SVG pipes + DOM packets + a deterministic timeline player** driven by `requestAnimationFrame`; canvas pan/zoom via CSS transforms; tables as real DOM grids.
- Server route handlers (Node runtime) for sessions, chat and health.
- Zero external services besides the optional Google Gemini API.

### Project structure

```
app/
  layout.tsx, page.tsx, globals.css, icon.svg
  api/health/route.ts      GET  key-configured + model names + pricing
  api/session/route.ts     GET/POST/DELETE signed httpOnly role session cookie
  api/chat/route.ts        POST prompt → pipeline (rate limit 20/min per role) → result + audit
components/
  Observatory.tsx          main client: role sessions, player, camera, API calls, layout
  ChatCard.tsx             role picker, persona card, role-scoped messages, presets, input
  World.tsx                world canvas: zones, pipes, machines, vault, packets, phases
  Machines.tsx             Chat UI, API Gateway, Context Builder, Router, Gemini Flash/Pro
  DatabaseVault.tsx        10 spreadsheet sheets + Excel-style scan/redaction/denied overlays
  PacketsLayer.tsx         packet positioned along the real SVG pipe paths
  PlaybackBar.tsx          play/pause, step, restart, seek, speed, skip, camera follow
  SidePanel.tsx            audit log, usage/ROI, database explorer + permission matrix
lib/
  types.ts                 shared types
  data.ts                  synthetic Lumora Living dataset + table metadata
  intent.ts                deterministic prompt → (tables, row request) parser + permission-question detector
  rbac.ts                  role policies, row scopes, column lists, evaluateRbac(), permissionPolicyText()
  redact.ts                PII tokenisation + context serialisation
  router.ts                routing heuristic + pricing + cost/savings math
  gemini.ts                server-side Gemini REST client, multi-key pool + failover loop, error mapping
  simulate.ts              deterministic, clearly-labelled fallback answers (redacted rows only)
  pipeline.ts              orchestrator used by /api/chat
  session.ts               HMAC-signed session cookie helpers
  timeline.ts              builds the staged animation timeline + scan progress math
  player.ts                timeline clock (pause/step/seek/speed)
  world.ts                 world layout: machines, tables, pipes, camera focus rects
  format.ts, presets.ts    formatting helpers, per-role preset prompts
scripts/smoke.ts           server-side logic smoke test (no browser, no network)
docs/screenshots/          screenshots used in this README
```

---

## Run locally

Requirements: Node.js ≥ 20.

```bash
npm install
cp .env.example .env.local   # optional: add your GEMINI_API_KEY
npm run dev                  # http://localhost:3000
```

Without a key the app runs fully in **labelled simulation** mode. To enable real Gemini calls, set:

```bash
# one key…
GEMINI_API_KEY=your_google_ai_studio_key
# …or several keys from different accounts/projects, tried in order on any error:
GEMINI_API_KEYS=key_from_account_1,key_from_account_2,key_from_account_3
# optional overrides (defaults shown):
GEMINI_FLASH_MODEL=gemini-3.5-flash-lite
GEMINI_PRO_MODEL=gemini-4-hydrogen
GEMINI_PRO_FALLBACK_MODEL=gemini-3.5-flash-lite   # Pro lane fallback when primary is slow/unavailable ("off" to disable)
GEMINI_THINKING_LEVEL=low
GEMINI_PRO_TIMEOUT_MS=10000                       # cap per primary Pro attempt
GEMINI_PRO_FALLBACK_TIMEOUT_MS=15000             # cap per fallback attempt
GEMINI_TOTAL_BUDGET_MS=34000                     # whole failover loop (well inside Vercel Hobby's 60 s limit)
SESSION_SECRET=some-long-random-string
```

If both `GEMINI_API_KEYS` and `GEMINI_API_KEY` are set, the list is tried first and the single key is appended (duplicates collapse). Each account/project has its own free-tier quota, so a pool of keys from different accounts extends the daily limits (e.g. 3 accounts ≈ 1,500 Flash-lite requests/day and 60 Pro-lane requests/day) and keeps working when one account hits its limit.

Get a key at <https://aistudio.google.com/apikey>. The key is only ever read on the server.

### Checks

```bash
npm run lint     # TypeScript strict type-check
npm run smoke    # 59 assertions: intent, permissions, RBAC, row/col selection, routing, redaction, key pool, Pro fallback, fallback cases
npm run build    # production build
```

The smoke test is deterministic and offline. It verifies, among other things: Intern allowed only own salary row 5 with column E hidden; Intern denied all salaries / CEO salary / manager salary; Manager gets 6 team rows; Finance gets customers without PII columns; HR gets all 18 employees and their emails are redacted in the context; HR denied strategy at table level; routing sends simple lookups to Flash and analytical comparisons to Pro; missing key produces `live: false` + simulated fallback with a cost/savings calculation.

---

## Deploy to Vercel

1. Push this folder to a GitHub repository (`git init` is already done; add your remote and push).
2. In Vercel: **Add New → Project → import the repo** (root directory = this folder if you push the whole `internship-applications` folder).
3. Add environment variables for Production/Preview:
   - `GEMINI_API_KEYS` (comma-separated pool — or a single `GEMINI_API_KEY`; optional, omit and the demo still works with labelled simulations)
   - `SESSION_SECRET` (long random string)
   - optional `GEMINI_FLASH_MODEL`, `GEMINI_PRO_MODEL`, `GEMINI_THINKING_LEVEL` (defaults: `gemini-3.5-flash-lite`, `gemini-4-hydrogen`, `low`)
4. Deploy. No database or other services are required; the dataset is in code and each role's chat history lives in the visitor's browser (`localStorage`).

Notes for production:
- Session cookies are `httpOnly`, `SameSite=Lax`, signed with HMAC-SHA256 and marked `Secure` on HTTPS.
- `/api/chat` keeps a small in-memory rate limit (20 requests/min per role per instance) — best-effort on serverless; for stricter limits use Vercel Firewall/KV.
- Vercel's function region and any Gemini API quota/billing settings apply to live calls; quota/limits are surfaced in the UI as labelled simulated fallbacks, never hidden.

---

## Verification done on this build

- `npm run lint` (tsc strict): clean.
- `npm run smoke`: 59/59 checks pass (includes permission-question intent, pipeline checks, key-pool parsing/dedupe and Pro-fallback defaults).
- `npm run build`: production build succeeds.
- **Live Gemini checks with a real Google AI Studio free-tier key** (key kept only in `.env.local`, which is gitignored):
  - **Flash lane live:** Intern `What is my salary?` → routed to Flash → **live** `gemini-3.5-flash-lite` response ("your base salary is $48,000 with a $2,000 bonus… effective January 5, 2026", row r5), real usage 428 in / 49–63 out tokens (`estimated: false`), cost ≈ $0.00025–0.00029 per call, savings ≈ $0.0008 vs always-Pro-lane per call, audit `GEMINI_CALL` ok. Repeated calls succeed.
  - **Pro lane live on the free tier (primary Hydrogen when fast):** when Google's queue was kind, the same CEO prompt answered live from `gemini-4-hydrogen` in ~13–15 s with real analysis and 3,152 in / 1,788–2,390 out tokens (thinking included), cost ≈ $0.018–$0.023, badge LIVE GEMINI + "Pro lane chosen — no Flash saving".
  - **Pro lane on a slow Hydrogen day (the fix for the "stuck" feeling):** Hydrogen's free-tier latency for the same prompt was measured at 15 s, then >32 s, then 55.2 s for a tiny prompt. With the primary capped at 10 s, the CEO prompt now returns a **live** answer in **11.8 s**: attempt `key #1 · gemini-4-hydrogen` timed out at 10 s (`GEMINI_KEY_FAIL … switching model`) → `gemini-3.5-flash-lite` fallback answered via key #1 in ~1.8 s, `laneFallback: true`, `fallbackFromModel: 'gemini-4-hydrogen'`, real usage 3,199 in / 144 out, cost $0.00132 (Flash rates) vs always-Pro-lane $0.00588 → saved $0.00456; UI showed `↪ fallback model`, `🔑 key 1/3 · failover` and the blue *"Model + key failover…"* note.
  - **Deterministic fallback test** (`GEMINI_PRO_TIMEOUT_MS=1000`): primary cut at the floor, fallback live in **4.2 s** total; 80-pro-fallback UI check passed (badges, note, audit, savings, no simulated note).
  - **All keys/models fail:** 2 invalid keys on the Pro prompt → 4 attempts (2 keys × Hydrogen + flash-lite) listed in the chat card *"Every Gemini attempt failed (4 attempts across 2 key(s) & 2 models)"*; server answered in **0.8 s** (animation aside), audit shows 4 `GEMINI_KEY_FAIL` + `GEMINI_FALLBACK`.
  - **Waiting UX:** with a deliberately delayed `/api/chat`, the bubble showed the live timer (`0s → 1s`), hint and `✕ Cancel`; Cancel removed the pending request, re-enabled presets, and the next request worked live. A 90 s client timeout guards dead connections.
  - **Permission question live:** Engineer `What access do I have in the database to look at?` → `permissions` intent → no rows read (`fetched: []`), backend attaches the Engineer RBAC matrix (prompt input 626 tokens) → live Flash answer listing readable tables/scopes (products + stores all rows; employees = Engineering dept only, 8/10 columns; salaries = own record E007, 7/8 columns), column blocks (`email`, `phone`, `stock_usd`), blocked tables (`customers`, `online_orders`, `offline_orders`, `finance_ledger`, `budgets`, `strategy_docs`), PII masking and gateway enforcement; audit `POLICY_LOOKUP` ok, no `DB_FETCH`.
  - **Redaction with a live model:** HR `List all employees with their emails` → live Flash response; the context contained only `[REDACTED:EMAIL]` / `[REDACTED:PHONE]`; the answer contained no raw email addresses.
  - **Literal Pro quota behaviour:** before switching the Pro lane to `gemini-4-hydrogen`, the same CEO prompt routed to `gemini-pro-latest` (Gemini 3.1 Pro) returned `429 RESOURCE_EXHAUSTED … model: gemini-3.1-pro … limit: 0` on the free tier → transparently labelled **SIMULATED — Gemini quota exceeded** with the audit entry; cost/savings for that fallback flagged estimated. With `GEMINI_PRO_MODEL=gemini-pro-latest` on a billed project the same lane goes live.
  - With an intentionally invalid key: live call attempted → `400 API key not valid` → mapped to `auth_error` → labelled simulated fallback.
  - **Multi-key failover (live):** pool `[invalid-key-one, real-key]` → key #1 failed (`auth_error`, HTTP 400) → loop moved to key #2 → live Flash answer succeeded; response carried `keyIndex: 2, keyCount: 2`, `keyAttempts: [{index: 1, ok: false, reason: 'auth_error'}]`; UI showed `🔑 key 2/2 · failover` badge + blue failover note; audit logged `GEMINI_KEY_FAIL` then `GEMINI_CALL … via key #2/2 (automatic failover) succeeded`.
  - **Note on earlier single-key Hydrogen runs:** before the 10 s cap, the Pro prompt sometimes timed out on all 3 keys (17 s each) and produced the "All 3 Gemini API keys failed — Gemini request timed out" card. That specific failure mode is what the Pro fallback chain + 34 s total budget + 90 s client guard now prevent.
  - **All keys fail (live loop):** pool `[invalid-key-one, invalid-key-two]` → both keys attempted in order; response `live: false`, two `keyAttempts`; chat box showed the yellow card “All 2 Gemini API keys failed” with `Key #1 · Gemini rejected the API key — Gemini HTTP 400 INVALID_ARGUMENT …` and `Key #2 · …`; audit logged two `GEMINI_KEY_FAIL` + `GEMINI_FALLBACK (All 2 API keys failed …)`; simulated answer still returned from redacted rows.
  - **Real key pool of 3 Google accounts** (mdaraf44@gmail.com, alancruse007@gmail.com, mdaraf26@gmail.com) verified with direct API calls; stored only in `.env.local` (gitignored) and Vercel env vars.
  - Model/token budget pitfall found and fixed: Hydrogen on `thinkingBudget: 0` burned all 1,200 output tokens thinking and returned no text (`MAX_TOKENS`); the client now sends `thinkingLevel: low`, allows 4,096 output tokens, and counts `thoughtsTokenCount` as billed output tokens.
- Headless browser runs against the production server (Chromium, simulation mode unless noted):
  - Intern own salary: packet flow completes; Excel-style scan shows `A5 = SAL-004`, `C5 = 48,000`, blocked column E; FLASH chosen; simulated fallback clearly labelled; answer saved to Intern session.
  - Intern → CEO salary / all salaries: DENIED stamp at gateway, red denial packet, zero-cost denial, audit entries `RBAC_CHECK` + `REQUEST_BLOCKED`; zooming to `salaries` shows the locked overlay over 18 requested rows.
  - CEO → salaries (18 rows, Flash) and online + offline orders (40 rows, Pro): allowed, Pro decision chip, "no Flash saving" badge for Pro.
  - HR → employee emails: 36 PII values masked in Context Builder before routing.
  - Role isolation: CEO session starts empty; switching back to Intern restores Intern history/audit; each role's last finished request reloads on its own canvas; history survives page reload.
  - Playback controls: pause freezes the clock, step moves exactly one stage, click-to-seek works, skip-to-end does not duplicate messages.
  - Error handling: network error shows an error bubble and the next request succeeds; fake API key → live call attempted → `auth_error` mapped → transparent simulated fallback.
  - Layout checked at 1440×900, 1280×800 (side panel open) and 1100×760: no horizontal overflow, playback bar fits.
  - No console errors.

---

## Known limitations / next steps

- Role selection is a demo role-picker (no passwords) — intentional, so reviewers can try every role; the server still enforces role via signed session cookie.
- The mutation/function-calling path (model asks backend to run a tool, backend re-checks RBAC) is not implemented yet; today the backend pre-filters all context before the model sees it.
- HITL approval gate is on the roadmap (a human-approval machine before high-risk actions) — current guardrails are RBAC, column masking, PII redaction, audit logging, rate limiting and transparent fallback.
- Pricing constants are from Google's published standard paid-tier text prices (Dec 2026: Flash-Lite $0.30/$2.50, Gemini 4 Hydrogen $1.50/$7.50, Gemini 3.1 Pro $2.00/$12.00 per 1M tokens); update `lib/router.ts` if Google changes pricing or you switch default models. Free-tier calls cost $0 in reality, but the dashboard deliberately shows paid-tier list prices for Flash vs Pro-lane to make the routing economics comparable.
- Google rotates model names often: the old `gemini-2.5-*` defaults now 404 for new keys, `gemini-pro-latest` has no free-tier quota, and free-tier limits are small for the Pro lane (20 requests/day, 5 RPM). The app surfaces all of these honestly (see live checks) and model names + thinking level are env-overridable.
- Free-tier quotas apply per Google account/project. Adding more keys to `GEMINI_API_KEYS` multiplies the daily budget and gives automatic failover; fast errors (429 quota/rate-limit, 400 invalid key) cost only ~0.3 s per key. Only the Pro primary gets a 10 s cap, so the whole loop stays within the 34 s budget and Vercel Hobby's 60 s function limit; the slowest normal outcome is ~10 s primary + ~2 s fallback. Every attempt is listed in the chat box and audit log.
- Free-tier latency of `gemini-4-hydrogen` is unpredictable (4–55 s+). The default configuration therefore relies on the fast `gemini-3.5-flash-lite` fallback for a responsive demo; if you want Hydrogen-only answers, set `GEMINI_PRO_FALLBACK_MODEL=off` and raise `GEMINI_PRO_TIMEOUT_MS` (may exceed Vercel's free function limit or feel slow).
- History and audit live in the visitor's browser (`localStorage`) — perfect for a demo, not multi-device; swap in a database + auth for production use.
