# Horizon — Backend Implementation Plan (Phase 0)

> **Status:** Planning document only. No backend files have been generated or implemented yet.
> **Stack:** Python, FastAPI, MySQL, SQLAlchemy, Pydantic, LangChain, LangGraph, Gemini.
> **Frontend Rule:** Never modify `frontend/` unless explicitly agreed for an API contract change.
> **Data Notice:** `shree_ganesh_polymers_tally.xml` and challenge documents are not present in the repository. All financial formulas and XML mapping details below are **requirements to verify against the actual XML once provided** — zero financial figures are invented here.

---

## 1. Proposed Backend Folder Structure

```text
backend/
├── app/
│   ├── main.py                      # FastAPI app factory, CORS, error handlers, router registration
│   ├── core/
│   │   ├── config.py                # Pydantic BaseSettings (.env: DB URL, Gemini key, session secret, CORS)
│   │   ├── database.py              # SQLAlchemy engine, SessionLocal, get_db dependency
│   │   ├── security.py              # Password hashing (bcrypt/argon2), HttpOnly session cookie & token helpers
│   │   ├── dependencies.py          # Auth & role guards (get_current_user, require_owner, require_lender)
│   │   └── exceptions.py            # Horizon API exceptions & standard 403/404/422/500 envelope handlers
│   ├── models/                      # SQLAlchemy ORM models (MySQL)
│   │   ├── auth.py                  # users, sessions, businesses
│   │   ├── accounting.py            # ledgers, ledger_groups, vouchers, voucher_lines, inventory_items, loan_facilities
│   │   ├── sharing.py               # sharing_permissions, sharing_audit_logs, data_requests
│   │   └── chat.py                  # chat_sessions, chat_messages
│   ├── schemas/                     # Pydantic v2 request/response contracts (matching frontend/src/types/*)
│   │   ├── common.py                # ApiSuccessResponse[T], ApiRestrictedResponse, ResponseMetadata
│   │   ├── auth.py                  # LoginCredentials, AuthUser, DemoSessionRequest/Data, HealthData
│   │   ├── financial.py             # A03–A16 response & request schemas
│   │   ├── sharing.py               # SharingPermissions, preview, data requests (A17–A22)
│   │   └── chat.py                  # ChatRequest, ChatResponseData (A23)
│   ├── ingestion/
│   │   ├── tally_parser.py          # Streaming/safe XML parser (defusedxml) for shree_ganesh_polymers_tally.xml
│   │   ├── ledger_classifier.py     # Maps Tally parent groups/ledgers -> revenue, expense, cash, bank, AR, AP, loan
│   │   └── ingest_cli.py            # Idempotent CLI loader into MySQL
│   ├── services/
│   │   ├── auth_service.py          # Login/logout/me + optional demo session issuer
│   │   ├── permission_service.py    # Central RBAC + SharingPermissions resolver & audit logger
│   │   ├── financial_service.py     # Authoritative SQL/Python financial calculations (no LLM math)
│   │   ├── credit_service.py        # Rule-based credit assessment, risk flags, conditions, missing info
│   │   ├── sharing_service.py       # Get/Preview/Update permissions + approve/decline data requests
│   │   └── chat_service.py          # Orchestrates LangGraph agent & session history
│   ├── ai/
│   │   ├── state.py                 # LangGraph state schema (role, business_id, permissions, tool outputs, sources)
│   │   ├── tools.py                 # Permission-gated read-only financial tools (call financial_service, never raw SQL)
│   │   ├── prompts.py               # Separate Owner vs Lender system prompts with strict grounding rules
│   │   └── graph.py                 # LangGraph workflow: intent -> permission gate -> tool call -> Gemini synthesis -> citation check
│   └── routers/
│       ├── health.py                # A01 GET /api/health
│       ├── auth.py                  # P01–P03 /api/auth/* + A02 POST /api/session/demo
│       ├── owner_financial.py       # A03–A09
│       ├── shared_loans.py          # A10–A11
│       ├── lender_financial.py      # A12–A16
│       ├── sharing.py               # A17–A22
│       └── chat.py                  # A23 POST /api/chat
├── alembic/                         # Database migrations
├── tests/
│   ├── test_tally_parser.py
│   ├── test_financial_calculations.py
│   ├── test_permissions_and_leakage.py
│   ├── test_api_contracts.py
│   └── test_chat_access_control.py
├── alembic.ini
├── pyproject.toml / requirements.txt
└── .env.example
```

---

## 2. Database Design (MySQL + SQLAlchemy)

### Core Tables
1. **`businesses`**
   - `id` (PK), `name` (e.g., Shree Ganesh Polymers), `currency` (`CHAR(3)`, default `INR`), `period_start` (`DATE`), `period_end` (`DATE`), `requested_loan_amount` (`DECIMAL(18,2)`), `loan_purpose` (`VARCHAR(255)`), `data_source` (`VARCHAR(120)`), `created_at`.
2. **`users`**
   - `id` (PK), `business_id` (FK -> `businesses.id`), `email` (unique), `password_hash`, `display_name`, `role` (`ENUM('owner', 'lender')`), `is_active`, `created_at`.
3. **`user_sessions`**
   - `session_id` (PK, opaque random token), `user_id` (FK -> `users.id`), `role` (`ENUM('owner', 'lender')`), `business_id` (FK), `is_demo` (`BOOLEAN`), `expires_at`, `revoked_at`, `created_at`.
   - *Design rule:* Session role & `business_id` are resolved exclusively server-side from `user_sessions` (cookie or `X-Horizon-Session`), never trusted from `X-Horizon-Role`.
4. **`tally_imports`**
   - `id` (PK), `business_id` (FK), `source_filename`, `file_sha256` (for idempotency), `voucher_count`, `ledger_count`, `min_date`, `max_date`, `imported_at`.
5. **`ledgers`**
   - `id` (PK), `business_id` (FK), `external_guid` (unique per business), `name`, `parent_group`, `category` (`ENUM('sales', 'expense', 'customer', 'supplier', 'cash', 'bank', 'loan', 'tax', 'equity', 'other')`), `opening_balance` (`DECIMAL(18,2)`), `opening_balance_is_debit` (`BOOLEAN`), `product_hint` (`VARCHAR(255)`, nullable).
6. **`vouchers`**
   - `id` (PK), `business_id` (FK), `import_id` (FK), `external_guid` (unique per business), `voucher_number`, `voucher_type` (`Sales`, `Receipt`, `Purchase`, `Payment`, `Journal`, `Contra`, `Credit Note`, `Debit Note`, etc.), `voucher_date` (`DATE`), `party_ledger_id` (FK -> `ledgers.id`, nullable), `narration` (`TEXT`), `is_cancelled` (`BOOLEAN`), `is_optional` (`BOOLEAN`).
   - Indexes: `(business_id, voucher_date)`, `(business_id, voucher_type, voucher_date)`, `(business_id, party_ledger_id)`.
7. **`voucher_entries`**
   - `id` (PK), `voucher_id` (FK -> `vouchers.id`), `ledger_id` (FK -> `ledgers.id`), `amount` (`DECIMAL(18,2)`), `is_debit` (`BOOLEAN`).
   - Index: `(ledger_id, voucher_id)`.
8. **`bill_allocations`** (crucial for accurate invoice-level AR/AP & ageing)
   - `id` (PK), `voucher_entry_id` (FK), `bill_type` (`New Ref`, `Agst Ref`, `Advance`, `On Account`), `bill_name` (invoice/bill number), `amount` (`DECIMAL(18,2)`), `is_debit` (`BOOLEAN`), `credit_period_days` (`INT`, nullable), `due_date` (`DATE`, nullable).
   - Index: `(bill_name, bill_type)`.
9. **`inventory_entries`** (for `product_contributions` in `A05 GET /api/sales-decline`)
   - `id` (PK), `voucher_id` (FK), `stock_item_name`, `stock_group`, `quantity` (`DECIMAL(18,4)`), `unit`, `rate` (`DECIMAL(18,4)`), `amount` (`DECIMAL(18,2)`).
10. **`loan_facilities`** (optional structured metadata complementing Tally loan ledgers)
    - `id` (PK), `business_id` (FK), `ledger_id` (FK -> `ledgers.id`, nullable), `facility_code`, `lender_name`, `facility_type`, `opening_balance`, `remaining_balance`, `monthly_emi`, `interest_rate_percent`.
11. **`sharing_permissions`**
    - `id` (PK), `business_id` (FK), `lender_user_id` (FK, nullable for single-lender scope), `category` (`VARCHAR(64)` matching `SharingCategory`), `is_enabled` (`BOOLEAN`), `updated_by_user_id` (FK), `updated_at`.
    - Unique constraint: `(business_id, lender_user_id, category)`.
12. **`sharing_audit_logs`**
    - `id` (PK), `business_id` (FK), `actor_user_id` (FK), `category`, `old_value`, `new_value`, `source` (`'owner_toggle' | 'request_approval'`), `request_id` (nullable), `created_at`.
13. **`data_requests`**
    - `id` (PK, e.g. `REQ-1001` or UUID + display code), `business_id` (FK), `requested_by_user_id` (FK), `category` (`VARCHAR(64)`), `reason` (`TEXT`), `status` (`ENUM('pending', 'approved', 'declined')`), `responded_by_user_id` (FK, nullable), `response_note` (`TEXT`, nullable), `created_at`, `responded_at`.
    - Partial/service invariant: At most one `pending` request per `(business_id, requested_by_user_id, category)`.
14. **`chat_sessions`** & **`chat_messages`**
    - `chat_sessions`: `session_id` (PK), `user_id`, `role`, `business_id`, `permissions_snapshot_hash`, `created_at`, `invalidated_at`.
    - `chat_messages`: `id` (PK), `session_id` (FK), `sender` (`'user' | 'assistant'`), `content` (`TEXT`), `metrics_json`, `sources_json`, `missing_permissions_json`, `assumptions_json`, `created_at`.
    - *Security rule:* If `sharing_permissions` changes, lender `chat_sessions` / history context must NOT leak previously retrieved restricted facts into future LLM prompts.

---

## 3. Financial Calculation Requirements

> All authoritative calculations MUST run in Python/SQL inside `financial_service.py` using `Decimal` arithmetic (converted to rounded floats/ints only at Pydantic serialization). **Never let Gemini compute totals, growth rates, EMI, DSCR, or ageing.**

| Area / Endpoint | Required Rules & Edge Cases |
| --- | --- |
| **Tally Ledger Classification** | Classify ledgers using Tally `<PARENT>` group hierarchy (Sales Accounts, Direct/Indirect Expenses, Sundry Debtors, Sundry Creditors, Cash-in-Hand, Bank Accounts, Loans/Secured/Unsecured, Duties & Taxes). Exclude cancelled/optional vouchers and handle Credit Notes / Debit Notes cleanly. Verify GST exclusion/inclusion basis once `shree_ganesh_polymers_tally.xml` is inspected. |
| **Overview (`A03`)** | Invoiced revenue (accrual basis, distinct from cash receipts), operating expenses, net AR, net AP, closing cash + bank balance (opening + movement), closing loan balance. Respect optional `from_date`, `to_date`, `as_of`. |
| **Monthly Sales (`A04`)** | Group sales vouchers by `YYYY-MM`. Compute MoM `growth_percent = ((rev_t - rev_{t-1}) / rev_{t-1}) * 100`; `null` for baseline month or zero prior revenue. |
| **Sales Decline (`A05`)** | Filter `monthly_comparison` by `from_month`..`to_month`. Compute `earlier_period` vs `recent_period` variance by customer and by stock item/product category. Output factual quantitative `findings[]`, explicit `missing_evidence[]` (e.g. non-ledger qualitative causes), and voucher `sources[]`. |
| **Expenses (`A06`)** | Aggregate expense vouchers by ledger/group category; compute `share_percent` of `total_operating_expenses`. |
| **Receivables & Priority (`A07`)** | Match `Sales` / `New Ref` bills against `Receipt` / `Agst Ref` allocations up to `as_of`. Handle `partial` vs `unpaid` and `On Account` receipts. Compute `days_overdue` from `due_date` when credit terms exist; **if `due_date` is absent, leave blank and document invoice-age assumption**. Rank `collection_priority` (`high`/`medium`/`low`) deterministically with explainable `priority_reason`. |
| **Payables (`A08`)** | Same bill-matching logic on Sundry Creditors (`Purchase` vs `Payment`). |
| **Cash Flow (`A09`)** | Track actual Cash-in-Hand + Bank ledger movements (excluding contra transfers between cash & bank!). Return opening balance, closing balance, total inflow/outflow, and monthly `inflow`, `outflow`, `net_cash_flow`. |
| **Existing Loans (`A10`)** | Derive opening loan balance, principal repaid, interest paid (separate interest expense ledger vs loan principal debit), remaining balance, and `average_monthly_debt_service`. Verify whether multiple facilities exist in XML. |
| **Loan Assessment (`A11`)** | Standard reducing-balance EMI: $EMI = P \cdot r \cdot (1+r)^n / ((1+r)^n - 1)$ (handle `r == 0` -> `P / n`). Combine with `existing_monthly_debt_service`. Compute `estimated_monthly_cash_available` from verified operating cash surplus (document exact formula — e.g., before vs after existing debt service to avoid double-counting!). `estimated_dscr = available / combined` (or `null` if unavailable/zero). Map to `comfortable`, `manageable_with_tight_liquidity`, or `strained` using explicit, documented thresholds. |
| **Revenue Stability (`A13`)** | Average monthly revenue, highest/lowest month, coefficient of variation (`std_dev / mean * 100`) as `revenue_volatility_percent`, authorized `monthly_sales[]`, factual `findings[]`. |
| **Customer Concentration (`A14`)** | Sort customers by revenue descending; apply `top_n` (frontend sends `3`). Compute `top_3_share_percent` against **total** revenue (not just top-N sum). If `customer_identities` is disabled, replace names server-side with `Customer A`, `Customer B`, etc. |
| **Receivables Ageing (`A15`)** | Bucket open receivables as of `as_of` into `0–30 days`, `31–60 days`, `61–90 days`, `90+ days` (verify bucket definitions against challenge brief). Compute weighted `average_payment_days` and note explicitly whether buckets reflect invoice age vs contractual due date. |
| **Credit Assessment (`A16`)** | Rule-based evaluation returning `yes`, `no`, `yes_with_conditions`, or `insufficient_information`. If core permissions (`revenue_summary`, `existing_debt`, `cash_flow_summary`) are off, return `insufficient_information` without leaking hidden data into `positive_factors`, `risk_factors`, or `sources`. |

---

## 4. AI Architecture (LangChain + LangGraph + Gemini)

### Core Principles
1. **Zero LLM Math:** Gemini never calculates aggregates, EMIs, DSCR, or percentages — it only explains structured outputs returned by deterministic Python tools.
2. **Hard Permission Gate Before Tool Execution:** The graph injects `(role, business_id, active_permissions)` from the authenticated DB session into state — never from the user prompt or request headers.
3. **Zero Data Leakage:** For a Lender, restricted tools immediately return a structured `RESTRICTED(category)` signal (never raw DB rows). The response lists `missing_permissions[]` and never leaks restricted numbers, customer names, or source citations.
4. **Role-Isolated Memory:** Owner and Lender conversation histories live in separate `chat_sessions`. Whenever `PUT /api/sharing` or an approved data request alters permissions, invalidate active lender `chat_sessions` (or strip stale tool outputs) so revoked disclosures cannot be repeated from memory.

### LangGraph Workflow
```text
[POST /api/chat]
      │
      ▼
1. Load authenticated session + current SharingPermissions from MySQL
      │
      ▼
2. Intent & Required-Category Router (classify question -> tool(s) + required SharingCategory set)
      │
      ├──► (Lender + requested category disabled) ──► Return HTTP 403 ApiRestrictedResponse
      │                                               (or graceful refusal w/ missing_permissions[])
      ▼
3. Authorized Tool Execution Node (calls financial_service / credit_service / sharing_service)
      │
      ▼
4. Gemini Synthesis Node (role-specific system prompt + JSON tool outputs only; strict no-fabrication rules)
      │
      ▼
5. Output Guardrail Node (verify response schema, populate metrics/sources/assumptions/missing_permissions,
                            strip any unreferenced or restricted identifiers, persist turn)
      │
      ▼
[ApiSuccessResponse<ChatResponseData>]
```

### Tool Inventory (Read-Only)
- **Owner-only tools:** `get_overview`, `get_monthly_sales`, `get_sales_decline`, `get_expenses`, `get_receivables` (with priority ranking), `get_payables`, `get_cash_flow`.
- **Shared tools (permission-checked for Lender):** `get_existing_loans` (`existing_debt`), `assess_loan_affordability` (`cash_flow_summary`).
- **Lender-only tools (permission-checked):** `get_revenue_stability` (`revenue_summary`), `get_customer_concentration` (`customer_concentration` + `customer_identities`), `get_receivables_ageing` (`receivables_summary`), `get_credit_assessment` (partial scope), `list_missing_permissions`.

---

## 5. Proposed Implementation Phases

1. **Phase 1 — Backend Foundation & Database:** FastAPI app scaffold, `.env` config, SQLAlchemy + Alembic migrations, `GET /api/health` (`A01`), standard response/error envelopes, CORS & cookie settings.
2. **Phase 2 — Authentication & Sessions:** User seeding, password hashing, `POST /api/auth/login` (`P01`), `GET /api/auth/me` (`P02`), `POST /api/auth/logout` (`P03`), demo mode gate for `POST /api/session/demo` (`A02`), server-side role guards (never trusting `X-Horizon-Role`).
3. **Phase 3 — Tally XML Ingestion:** Inspect `shree_ganesh_polymers_tally.xml`, build idempotent `tally_parser.py` + `ledger_classifier.py`, load into MySQL, run reconciliation checks (trial balance, debit = credit per voucher, AR/AP sums).
4. **Phase 4 — Owner Financial Endpoints (`A03`–`A11`):** Implement deterministic SQL/Python services and routers with date filters (`from_date`, `to_date`, `as_of`, `from_month`, `to_month`).
5. **Phase 5 — Sharing Permissions & Data Requests (`A17`–`A22`):** Implement permission CRUD, audit logs, non-mutating preview (including `lender_overview_preview`), request creation, atomic approval -> permission grant, duplicate pending protection.
6. **Phase 6 — Lender Endpoints & Access Control (`A12`–`A16`):** Implement partial-response masking, server-side customer anonymization, `restricted_fields[]`, `missing_information[]`, and leakage tests proving no hidden values ever appear in HTTP payloads.
7. **Phase 7 — LangGraph + Gemini Assistant (`A23`):** Implement permission-gated tools, role-specific prompts, structured `ChatResponseData` output, session invalidation on permission changes, and prompt-injection/leakage tests.
8. **Phase 8 — Frontend Integration & End-to-End Verification:** Switch `frontend/.env` to `VITE_USE_MOCK_API=false`, verify all 16 routes, run frontend tests + backend pytest suite, fix any contract drift.

---

## 6. Integration Risks & Unresolved Questions

### Risks
1. **Header Spoofing Risk:** `frontend/src/services/api.ts` sends `X-Horizon-Role` and `X-Horizon-Session`. Backend must **never** authorize based on `X-Horizon-Role` alone — derive identity/role from server-side session cookie or verified token.
2. **Reload Session Loss in Frontend:** `fetchCurrentAuthUser()` (`GET /api/auth/me`) is exported in `authApi.ts` but never called on app mount, so browser refresh currently redirects authenticated users to `/login` (needs a coordinated frontend update later if persistence on reload is required).
3. **Missing `display_name` in Login Response:** `POST /api/auth/login` contract (`FutureAuthLoginResponseData`) lacks `display_name`, so real-mode UI displays generic `'Business Owner'` / `'Credit Underwriter'` unless added (safe backwards-compatible field).
4. **Existing `frontend/API_CONTRACT.md` Corruption:** Contains 3 duplicate copies of `## 5. Proposed Future Authentication Endpoints` and omits `lender_overview_preview` on `A18`. Treat `docs/API_CONTRACT.md` and `frontend/src/types/*.ts` as authoritative.
5. **Double-Counting Debt Service in DSCR:** Must verify whether `estimated_monthly_cash_available` is operating cash flow *before* existing debt service (correct when dividing by `existing + proposed`) vs *after* existing debt service.
6. **Contractual Credit Terms vs Invoice Age:** Tally XML may lack explicit per-customer credit days/due dates; confirm how `due_date`, `days_overdue`, and ageing buckets should be computed and labelled.
7. **Credit Assessment Restriction Keys:** `LenderCreditAssessmentPage.tsx` checks specific keys in `restricted_fields` (`annual_revenue`, `revenue_summary`, `estimated_dscr`, `cash_flow_summary`, `existing_debt`, `customer_concentration`, `total_receivables`, `receivables_summary`). Backend must emit consistent matching keys.
8. **Four Unexposed Permission Categories:** `customer_transactions`, `supplier_details`, `expense_details`, and `bank_details` can be toggled and requested in the UI, but no dedicated lender endpoints currently serve them — decide whether they only affect `A23` chat answers or need future endpoints.
9. **AI Metric Formatting Keys:** `AssistantMessageCard.tsx` formats numbers based on key substrings (e.g., `revenue`, `dscr`, `percent`, `days`). Keep tool metric keys aligned to those naming patterns.
10. **CORS / Cookie SameSite:** Vite dev proxy (`/api` -> `http://localhost:8000`) makes requests same-origin in dev, avoiding CORS issues; production deployments must configure `CORSMiddleware` with explicit origin + `allow_credentials=True` and appropriate cookie flags (`Secure`, `SameSite`).

### Unresolved Questions (Need Input Before Phase 3)
1. **Where are `shree_ganesh_polymers_tally.xml` and the challenge brief?** Please add them to the repo or specify their location.
2. **Exact accounting rules from the challenge brief:**
   - Revenue basis: GST-exclusive or GST-inclusive?
   - DSCR thresholds for `comfortable` vs `manageable_with_tight_liquidity` vs `strained`?
   - Exact definition of `average_payment_days` and ageing bucket cutoffs?
   - Should `estimated_monthly_cash_available` use mean monthly operating cash flow, trailing 6 months, or median?
3. **Demo vs Real Auth (`A02` vs `P01`–`P03`):** Should `POST /api/session/demo` remain enabled in local/challenge deployments alongside `/api/auth/*`, or be disabled behind an env flag?
4. **Role/Permission persistence:** Are `sharing_permissions` scoped globally per business (single lender Ms. Iyer) or per `(business_id, lender_user_id)` pair?
5. **Single vs multiple `ChatAssistant` sessions:** Should a lender keep separate `chat_sessions` per tab, or should backend invalidate all lender `chat_sessions` whenever permissions change?
6. **GitHub repo cleanup:** Should the teammate clean up the duplicated section in `frontend/API_CONTRACT.md` and wire `GET /api/auth/me` on startup?
