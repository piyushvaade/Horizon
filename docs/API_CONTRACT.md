# Horizon — Backend API Contract (Phase 0 Inspection)

> **Status:** Phase 0 repository inspection complete. No backend implementation exists yet, and no frontend files were modified.
> **Source of Truth:** Derived strictly from inspecting `frontend/src/**`, `frontend/vite.config.ts`, `frontend/.env.example`, `frontend/package.json`, `frontend/tests/regression.test.mjs`, and the existing `frontend/API_CONTRACT.md`.
> **Dataset Notice:** `shree_ganesh_polymers_tally.xml` and challenge specification documents are **not present** in this repository. **No real accounting figures are stated or invented in this document.** Example JSON blocks show **exact key structures and data types**; where a shape is illustrated using a value from `frontend/src/mocks/fixtures.ts`, it is explicitly labeled as an *existing frontend synthetic mock placeholder* (not real Tally data).

---

## 1. Transport, Base URL & Environment Configuration

| Setting | Value / Behavior | Source File |
| --- | --- | --- |
| Expected Backend Base URL | `VITE_API_BASE_URL` (default `/api`) | `frontend/.env.example`, `frontend/src/config/env.ts` |
| Vite Dev Server Proxy | Proxies `/api` -> `http://localhost:8000` (`changeOrigin: true`) | `frontend/vite.config.ts` |
| Mock Mode Toggle | `VITE_USE_MOCK_API` (defaults to `true` if unset/empty; `false` calls live FastAPI and strips mock modules at build time) | `frontend/src/config/env.ts`, `frontend/src/services/api.ts`, `frontend/src/services/authApi.ts` |
| HTTP Client | Native `fetch(url, { method, headers, body, credentials: 'include', signal })` | `frontend/src/services/api.ts` |
| Request Headers Sent | `Accept: application/json`, `Content-Type: application/json` (when body present), `X-Horizon-Role: owner \| lender`, `X-Horizon-Session: <session_id>` | `frontend/src/services/api.ts` |
| Supported HTTP Methods | `GET`, `POST`, `PUT` | `frontend/src/types/api.ts` |
| Currency & Numeric Format | Plain JSON numbers in `INR` (no currency symbols or comma strings); percentages as numbers (e.g., `25.5` means `25.5%`); missing values as `null` (never fabricated `0`) | `frontend/src/types/financial.ts`, `frontend/src/utils/format.ts` |
| Date Formats | Dates: `YYYY-MM-DD`; Months: `YYYY-MM` | `frontend/src/types/api.ts`, `frontend/src/utils/format.ts` |
| State Management | React local state + module-level singletons (`api.ts`, `authApi.ts`, `sessionApi.ts`, `sharingApi.ts`) + `useSectionQuery` hook. **No** Redux/Zustand/React Query/`localStorage`/`sessionStorage`. | `frontend/src/hooks/`, `frontend/src/services/` |

### URL Deduplication Note
In `frontend/src/services/api.ts`, `buildApiPath(endpoint)` strips the leading `/api` from `endpoint` when `VITE_API_BASE_URL` already ends with `/api`. So a FastAPI app mounting routers under `/api` (e.g. `GET /api/overview`) matches both `VITE_API_BASE_URL=/api` and `VITE_API_BASE_URL=http://localhost:8000/api`.

### Standard Response Envelopes

#### Success (`HTTP 200`)
```json
{
  "status": "success",
  "data": {},
  "metadata": {
    "currency": "INR",
    "period_start": "2025-12-01",
    "period_end": "2026-11-29",
    "source": "Tally XML",
    "is_demo_data": false
  }
}
```
> Note: `api.ts` validates that the response `Content-Type` includes `application/json`, that `parsedBody` contains a `data` key, and that if `status` is present it equals `"success"`. `metadata.is_demo_data` is optional (`DemoDataNotice.tsx` displays a warning badge when `is_demo_data === true` or `ENV.useMockApi === true`).

#### Restricted (`HTTP 403`)
```json
{
  "status": "restricted",
  "data": null,
  "message": "The owner has not shared this information.",
  "required_permission": "customer_identities"
}
```
> `api.ts` also supports FastAPI's `detail` object shape (`{ "detail": { "message": "...", "required_permission": "..." } }`).

#### Typed Error Mapping (`frontend/src/services/api.ts`)
| HTTP Status | Frontend Error Class | Expected Body Shape |
| --- | --- | --- |
| `401` | `UnauthorizedError` | `{ "status": "error", "message": "..." }` or `{ "detail": "..." }` |
| `403` | `RestrictedAccessError` | `{ "status": "restricted", "data": null, "message": "...", "required_permission": "..." }` |
| `404` | `NotFoundError` | `{ "status": "error", "message": "..." }` or `{ "detail": "..." }` |
| `422` | `ValidationError` | `{ "detail": [{ "loc": ["field"], "msg": "...", "type": "..." }] }` or `{ "message": "..." }` |
| `>= 500` | `ServerError` | `{ "status": "error", "message": "..." }` or `{ "detail": "..." }` |
| Network fail | `NetworkError` (`statusCode: 0`) | Client-side fetch exception (unless `AbortError`) |

---

## 2. Permission Categories (`SharingCategory`)

Defined in `frontend/src/types/permissions.ts` and `frontend/src/config/permissions.ts`:

| Key | UI Label | Sensitivity | Currently Exposed via Dedicated Lender Endpoint? |
| --- | --- | --- | --- |
| `revenue_summary` | Revenue Summary | Standard | Yes (`A12`, `A13`, `A16`, `A23`) |
| `receivables_summary` | Receivables Summary & Ageing | Standard | Yes (`A12`, `A15`, `A16`, `A23`) |
| `existing_debt` | Existing Debt Obligations | Standard | Yes (`A10`, `A12`, `A16`, `A23`) |
| `cash_flow_summary` | Cash Flow & Repayment Coverage | Sensitive | Yes (`A11`, `A12`, `A16`, `A23`) |
| `customer_concentration` | Customer Concentration | Standard | Yes (`A14`, `A16`, `A23`) |
| `customer_identities` | Customer Identities | Sensitive | Yes (`A14` anonymization toggle, `A23`) |
| `customer_transactions` | Customer Transactions | Sensitive | **No dedicated endpoint** (managed in `A17`–`A22`, `A23` scope) |
| `supplier_details` | Supplier Details | Sensitive | **No dedicated endpoint** (managed in `A17`–`A22`, `A23` scope) |
| `expense_details` | Expense Details | Sensitive | **No dedicated endpoint** (managed in `A17`–`A22`, `A23` scope) |
| `bank_details` | Bank Details | Sensitive | **No dedicated endpoint** (managed in `A17`–`A22`, `A23` scope) |

---

## 3. Complete Frontend Feature & Route Inventory

### Public Routes
| Route | Page / Component | Features Implemented | API Calls |
| --- | --- | --- | --- |
| `/` | `LandingPage.tsx` + `src/components/landing/*` | Marketing/product landing page with illustrative dashboard preview, Owner/Lender sections, AI intelligence preview, consent & trust overview, CTA, footer | None (static illustrative UI) |
| `/login` | `LoginPage.tsx` -> `LoginForm.tsx` + `AuthVisual.tsx` | Email/password login form, password visibility toggle, client validation, redirect-back (`location.state.from`), mock-mode demo account quick-fill cards (stripped in real-mode builds) | Proposed: `POST /api/auth/login` (real mode); Mock: local credential check + `POST /api/session/demo` (`A02`) |
| `*` | `NotFoundPage.tsx` | 404 fallback | None |

### Auth & Layout Guards
| Component / Hook | Responsibility | Behavior |
| --- | --- | --- |
| `ProtectedRoute.tsx` | Role-isolated route guard | Redirects unauthenticated users to `/login` (`state.from`); redirects cross-role access to the user's own portal default path |
| `OwnerLayout.tsx` | Owner shell (top bar + horizontal tablet/desktop nav + mobile 5-slot bottom bar + slide-up drawer) | Uses `usePortalSession('owner')`, `RoleSwitcher`, `ErrorBoundary`, `Suspense` |
| `LenderLayout.tsx` | Lender shell (persistent desktop sidebar + mobile/tablet slide-over drawer + top header) | Uses `usePortalSession('lender')`, `RoleSwitcher`, `ErrorBoundary`, `Suspense` |
| `RoleSwitcher.tsx` | Displays active actor name, Home link, **Log out** button | Calls `authApi.logout()` (cancels in-flight requests, clears session context & caches), navigates to `/login` |
| `usePortalSession.ts` | Verifies in-memory auth state matches portal role | Does **not** call `GET /api/auth/me` on page refresh (session is lost on full browser reload) |

### Owner Portal Routes (`/owner/*`)
| Route | Page Component | Features Implemented | Endpoints Called |
| --- | --- | --- | --- |
| `/owner/dashboard` | `OwnerDashboardPage.tsx` | 6 KPI cards (revenue, expenses, receivables, payables, cash, existing debt), lazy-loaded revenue line chart & cash inflow/outflow bar chart, top-4 collection priority summary, quick actions | `A03`, `A04`, `A09`, `A07` |
| `/owner/receivables` | `OwnerReceivablesPage.tsx` | 3 summary KPIs, client-side search & priority filter, server `as_of` date filter, sortable customer table, expandable itemized unpaid/partial invoice sub-table | `A07` |
| `/owner/revenue` | `OwnerRevenuePage.tsx` | Two tabs: (1) 12-month revenue trend chart + Jun–Jul 2026 highlight banner + monthly breakdown table; (2) Lazy-fetched Sales Decline & Comparison tab with `from_month`/`to_month` selectors, monthly delta table, customer contributions, product contributions, findings, missing evidence, sources | `A04` (on load), `A05` (lazy, on `decline` tab) |
| `/owner/cash-flow` | `OwnerCashFlowPage.tsx` | 4 cash KPIs (opening, closing, total inflow, total outflow), inflow vs outflow chart, monthly net cash flow line chart (negative dots in red), operating expense category table, supplier payables table, financial basis card | `A09`, `A06`, `A08` |
| `/owner/loan-affordability` | `OwnerLoanAffordabilityPage.tsx` + `ExistingDebtSummary.tsx` + `LoanScenarioWorkbench.tsx` + `LoanAssessmentResultCard.tsx` | Existing debt KPIs + facilities table; loan scenario form (default `4500000`, `12%`, `60` months) submitting to backend; stale-result warning on input edit; obligation comparison bar; reasons, assumptions, sources | `A10`, `A11` |
| `/owner/sharing` | `OwnerSharingPage.tsx` | 10-category consent checklist with draft vs saved diff badges, bulk Select All / Deselect All / Discard Draft, **Preview Lender Access** card (reads optional `lender_overview_preview`), confirmation modal saving full 10-key map, notifies lender listeners on save | `A17`, `A18`, `A19` |
| `/owner/requests` | `OwnerRequestsPage.tsx` | Pending/Approved/Declined counters, pending request queue with Approve & Share / Decline buttons, resolved history, confirmation modal with optional `response_note` | `A20`, `A22` |
| `/owner/assistant` | `OwnerAssistantPage.tsx` + `ChatAssistant.tsx` + `AssistantMessageCard.tsx` | Role-scoped conversational UI, 5 suggested prompts, multiline composer, structured metric cards, assumptions, expandable source references, follow-up suggestions, retry & clear chat | `A02` (only if session ID missing), `A23` |

### Lender Portal Routes (`/lender/*`)
| Route | Page Component | Features Implemented | Endpoints Called |
| --- | --- | --- | --- |
| `/lender/dashboard` | `LenderDashboardPage.tsx` | `LenderReportingFilterBar` (`from_date`/`to_date`), borrower facility header card, 4 authorized/restricted KPI cards, module links, authorized scope badges, restricted fields list with Request Access deep links, missing info notices | `A12` |
| `/lender/revenue` | `LenderRevenuePage.tsx` | Range filter bar, 4 benchmark KPIs (avg, highest, lowest, volatility CV), Jun–Jul highlight banner, revenue line chart (respects `monthly_sales` in `restricted_fields`), monthly schedule table, findings list | `A13` |
| `/lender/customers` | `LenderCustomersPage.tsx` | Range filter bar, top-3 share & combined revenue KPIs, identity disclosure status card (with Request Identities link), bar chart, ranked table (hardcodes `top_n: 3`) | `A14` |
| `/lender/payment-risk` | `LenderPaymentRiskPage.tsx` | `as_of` filter bar, 3 summary KPIs, invoice-age bucket bar chart & table, payment behaviour notes, assumptions & limitations card | `A15` |
| `/lender/debt` | `LenderDebtPage.tsx` + `ExistingDebtSummary.tsx` + `LoanScenarioWorkbench.tsx` | Range filter bar, existing debt summary (restricted if `existing_debt` disabled), loan stress-test workbench (restricted if `cash_flow_summary` disabled); clears results when owner changes permissions | `A10`, `A11` |
| `/lender/credit-assessment` | `LenderCreditAssessmentPage.tsx` | Range filter bar, recommendation banner (`yes`, `yes_with_conditions`, `no`, `insufficient_information`), 6 supporting metric cards (field-level restriction checks), strengths, risks, approval conditions, required docs, missing info, assumptions, expandable authorized sources | `A16` |
| `/lender/requests` | `LenderRequestsPage.tsx` | Pending/Approved/Declined counters, request history table, **Request Access** modal (auto-opens via `?category=<SharingCategory>` query param), prevents duplicate pending requests client-side | `A20`, `A21` |
| `/lender/assistant` | `LenderAssistantPage.tsx` + `ChatAssistant.tsx` + `AssistantMessageCard.tsx` | Lender-scoped AI Q&A, 6 suggested prompts, renders `403` restricted turn cards with `RequestAccessLink`, displays `missing_permissions` badges, clears history automatically when owner permissions change | `A02` (only if session ID missing), `A23` |

---

## 4. Detailed API Endpoint Contracts

### Summary Matrix (`A01`–`A23` Existing + `P01`–`P04` Proposed)

| ID | Status | Method | Endpoint | Caller (`src/services/*`) | When Called | Access Permission |
| --- | --- | --- | --- | --- | --- | --- |
| A01 | Existing contract | `GET` | `/api/health` | `sessionApi.getHealth()` | **Not called by any UI page yet** (only used by `regression.test.mjs` / diagnostics) | Public |
| A02 | Existing contract | `POST` | `/api/session/demo` | `sessionApi.createDemoSession(role)` | Mock login; `ChatAssistant` if `sessionId` absent | Public (demo mode) |
| A03 | Existing contract | `GET` | `/api/overview` | `financialApi.getOverview()` | `/owner/dashboard` mount / refresh | Owner only |
| A04 | Existing contract | `GET` | `/api/monthly-sales` | `financialApi.getMonthlySales()` | `/owner/dashboard`, `/owner/revenue` | Owner only |
| A05 | Existing contract | `GET` | `/api/sales-decline` | `financialApi.getSalesDecline()` | `/owner/revenue` (`decline` tab only) | Owner only |
| A06 | Existing contract | `GET` | `/api/expenses` | `financialApi.getExpenses()` | `/owner/cash-flow` | Owner only |
| A07 | Existing contract | `GET` | `/api/receivables` | `financialApi.getReceivables()` | `/owner/dashboard`, `/owner/receivables` | Owner only |
| A08 | Existing contract | `GET` | `/api/payables` | `financialApi.getPayables()` | `/owner/cash-flow` | Owner only |
| A09 | Existing contract | `GET` | `/api/cash-flow` | `financialApi.getCashFlow()` | `/owner/dashboard`, `/owner/cash-flow` | Owner only |
| A10 | Existing contract | `GET` | `/api/existing-loans` | `financialApi.getExistingLoans()` | `/owner/loan-affordability`, `/lender/debt` | Owner, or Lender w/ `existing_debt` |
| A11 | Existing contract | `POST` | `/api/loan-assessment` | `financialApi.assessLoanAffordability()` | Form submit on `/owner/loan-affordability` & `/lender/debt` | Owner, or Lender w/ `cash_flow_summary` |
| A12 | Existing contract | `GET` | `/api/lender/credit-overview` | `financialApi.getLenderCreditOverview()` | `/lender/dashboard` (+ permission change) | Authenticated Lender (partial via `restricted_fields[]`) |
| A13 | Existing contract | `GET` | `/api/revenue-stability` | `financialApi.getRevenueStability()` | `/lender/revenue` (+ permission change) | Lender w/ `revenue_summary` |
| A14 | Existing contract | `GET` | `/api/customer-concentration` | `financialApi.getCustomerConcentration()` | `/lender/customers` (+ permission change) | Lender w/ `customer_concentration` (+ `customer_identities` to deanonymize) |
| A15 | Existing contract | `GET` | `/api/receivables-ageing` | `financialApi.getReceivablesAgeing()` | `/lender/payment-risk` (+ permission change) | Lender w/ `receivables_summary` |
| A16 | Existing contract | `GET` | `/api/lender/credit-assessment` | `financialApi.getLenderCreditAssessment()` | `/lender/credit-assessment` (+ permission change) | Authenticated Lender (partial via `restricted_fields[]`) |
| A17 | Existing contract | `GET` | `/api/sharing` | `sharingApi.getSharingPermissions()` | `/owner/sharing` | Owner only |
| A18 | Existing contract | `POST` | `/api/sharing/preview` | `sharingApi.previewSharingPermissions()` | Clicking **Preview Lender Access** on `/owner/sharing` | Owner only |
| A19 | Existing contract | `PUT` | `/api/sharing` | `sharingApi.updateSharingPermissions()` | Confirm modal on `/owner/sharing` | Owner only |
| A20 | Existing contract | `GET` | `/api/data-requests` | `sharingApi.getDataRequests()` | `/owner/requests`, `/lender/requests` | Authenticated Owner or Lender |
| A21 | Existing contract | `POST` | `/api/data-requests` | `sharingApi.createDataRequest()` | Form submit on `/lender/requests` | Lender only |
| A22 | Existing contract | `POST` | `/api/data-requests/{id}/respond` | `sharingApi.respondToDataRequest()` | Confirm modal on `/owner/requests` | Owner only |
| A23 | Existing contract | `POST` | `/api/chat` | `chatApi.sendChatMessage()` | Send prompt / click suggestion on `/owner/assistant` or `/lender/assistant` | Role-scoped; Lender respects active `SharingPermissions` |
| P01 | **PROPOSED** (already called in `authApi.ts`) | `POST` | `/api/auth/login` | `authApi.loginWithCredentials()` | Submit login form when `VITE_USE_MOCK_API=false` | Public |
| P02 | **PROPOSED** (already exported in `authApi.ts`) | `GET` | `/api/auth/me` | `authApi.fetchCurrentAuthUser()` | **Currently unused in UI** (intended for session restore on reload) | Authenticated |
| P03 | **PROPOSED** (already called in `authApi.ts`) | `POST` | `/api/auth/logout` | `authApi.logout()` | Clicking **Log out** in `RoleSwitcher` when `VITE_USE_MOCK_API=false` | Authenticated |
| P04 | **PROPOSED** (backend ops only) | `POST` | `/api/admin/ingest-tally` | None (CLI/admin only) | Manual/scheduled XML ingestion into MySQL | Admin/CLI only |

---

### Per-Endpoint Request & Response Schemas

All endpoints below return the standard envelope `{ "status": "success", "data": <schema>, "metadata": ResponseMetadata }`. Only the `data` object (and query/body inputs) are detailed below.

#### A01 — `GET /api/health`
- **Query/Body:** None.
- **Response `data` (`HealthData`):**
```json
{
  "service": "string (e.g. horizon-api)",
  "status": "ok | degraded",
  "database": "connected | mocked",
  "version": "string",
  "timestamp": "ISO-8601 string"
}
```
- **States:** No UI consumer currently renders this endpoint.

#### A02 — `POST /api/session/demo`
- **Request Body (`DemoSessionRequest`):** `{ "role": "owner" | "lender" }`
- **Response `data` (`DemoSessionData`):**
```json
{
  "session_id": "string",
  "role": "owner | lender",
  "actor_name": "string",
  "business_name": "string",
  "active_permissions": { "<SharingCategory>": true },
  "issued_at": "ISO-8601 string"
}
```
  - Note: `active_permissions` is `null` for `role: "lender"`.
- **Errors:** `422` if `role` is invalid.

#### A03 — `GET /api/overview`
- **Query (optional):** `from_date`, `to_date`, `as_of` (`YYYY-MM-DD`).
- **Response `data` (`OverviewData`):**
```json
{
  "business_name": "string",
  "total_revenue": 0,
  "operating_expenses": 0,
  "total_receivables": 0,
  "total_payables": 0,
  "cash_balance": 0,
  "existing_debt": 0
}
```
- **Access:** Owner only (`403` for Lender).
- **UI States:** Loading card skeletons (`MetricCard`), `ErrorState` with retry, `RestrictedDataCard`, `null` displays `"Unavailable"`.

#### A04 — `GET /api/monthly-sales`
- **Query (optional):** `from_date`, `to_date`, `as_of` (`YYYY-MM-DD`).
- **Response `data` (`MonthlySalesData`):**
```json
{
  "monthly_sales": [
    { "month": "YYYY-MM", "revenue": 0, "growth_percent": null }
  ]
}
```
- **Access:** Owner only.
- **UI States:** Chart loading skeleton, `EmptyState` when array is empty, `ErrorState` with retry, `RestrictedDataCard`, `"Baseline"` label when `growth_percent` is `null`.

#### A05 — `GET /api/sales-decline`
- **Query (optional):** `from_month` (`YYYY-MM`), `to_month` (`YYYY-MM`), `from_date`, `to_date`, `as_of` (`YYYY-MM-DD`). `OwnerRevenuePage` defaults to `from_month=2026-05`, `to_month=2026-07`.
- **Response `data` (`SalesDeclineData`):**
```json
{
  "monthly_comparison": [
    {
      "month": "YYYY-MM",
      "revenue": 0,
      "previous_month_revenue": null,
      "change_amount": null,
      "change_percent": null
    }
  ],
  "customer_contributions": [
    {
      "customer_id": "string",
      "customer_name": "string",
      "earlier_period_revenue": 0,
      "recent_period_revenue": 0,
      "variance_amount": 0,
      "variance_percent": null
    }
  ],
  "product_contributions": [
    {
      "product_category": "string",
      "earlier_period_revenue": 0,
      "recent_period_revenue": 0,
      "variance_amount": 0,
      "variance_percent": null
    }
  ],
  "findings": ["string"],
  "missing_evidence": ["string"],
  "sources": ["string"]
}
```
- **Validation:** `422` if `from_month > to_month`.
- **Access:** Owner only.
- **UI States:** Idle/Loading skeletons, `EmptyState` for missing tables, `ErrorState`, `RestrictedDataCard`. Note: `missing_evidence` is optional.

#### A06 — `GET /api/expenses`
- **Query (optional):** `from_date`, `to_date`, `as_of`.
- **Response `data` (`ExpensesData`):**
```json
{
  "total_operating_expenses": 0,
  "categories": [
    { "category": "string", "amount": 0, "share_percent": 0 }
  ]
}
```
  - `share_percent` is optional; UI prints `"Unavailable"` if omitted/null.
- **Access:** Owner only.

#### A07 — `GET /api/receivables`
- **Query (optional):** `as_of` (sent by `OwnerReceivablesPage`), `from_date`, `to_date`.
- **Response `data` (`ReceivablesData`):**
```json
{
  "total_receivables": 0,
  "customers": [
    {
      "customer_id": "string",
      "customer_name": "string",
      "total_invoiced": 0,
      "total_received": 0,
      "outstanding": 0,
      "oldest_unpaid_days": 0,
      "unpaid_invoice_count": 0,
      "collection_priority": "high | medium | low",
      "priority_reason": "string",
      "invoices": [
        {
          "invoice_number": "string",
          "invoice_date": "YYYY-MM-DD",
          "due_date": "YYYY-MM-DD",
          "amount": 0,
          "paid_amount": 0,
          "outstanding_amount": 0,
          "days_overdue": 0,
          "status": "unpaid | partial"
        }
      ]
    }
  ]
}
```
- **Access:** Owner only.
- **UI States:** If `due_date` is blank/missing, UI renders `"Credit terms unavailable"`. Empty customer list shows `EmptyState`. Empty filtered search shows clear-filter action.

#### A08 — `GET /api/payables`
- **Query (optional):** `from_date`, `to_date`, `as_of`.
- **Response `data` (`PayablesData`):**
```json
{
  "total_payables": 0,
  "suppliers": [
    {
      "supplier_id": "string",
      "supplier_name": "string",
      "category": "string",
      "total_billed": 0,
      "total_paid": 0,
      "outstanding": 0,
      "oldest_unpaid_days": 0,
      "unpaid_bill_count": 0
    }
  ]
}
```
- **Access:** Owner only.

#### A09 — `GET /api/cash-flow`
- **Query (optional):** `from_date`, `to_date`, `as_of`.
- **Response `data` (`CashFlowData`):**
```json
{
  "opening_balance": 0,
  "closing_balance": 0,
  "total_inflow": 0,
  "total_outflow": 0,
  "monthly_cash_flow": [
    { "month": "YYYY-MM", "inflow": 0, "outflow": 0, "net_cash_flow": 0 }
  ]
}
```
- **Access:** Owner only.

#### A10 — `GET /api/existing-loans`
- **Query (optional):** `from_date`, `to_date`, `as_of`.
- **Response `data` (`ExistingLoansData`):**
```json
{
  "opening_loan_balance": 0,
  "principal_repaid": 0,
  "interest_paid": 0,
  "remaining_loan_balance": 0,
  "average_monthly_debt_service": 0,
  "facilities": [
    {
      "facility_id": "string",
      "lender_name": "string",
      "facility_type": "string",
      "opening_balance": 0,
      "remaining_balance": 0,
      "monthly_emi": 0,
      "interest_rate_percent": 0
    }
  ]
}
```
  - `facilities` is optional; table renders only when non-empty.
- **Access:** Owner (always); Lender requires `existing_debt` (`403` with `required_permission: "existing_debt"` otherwise).

#### A11 — `POST /api/loan-assessment`
- **Request Body (`LoanAssessmentRequest`):**
```json
{
  "loan_amount": 4500000,
  "annual_interest_rate": 12,
  "tenure_months": 60
}
```
  - Frontend defaults: `4500000` (proposed loan from project context), `12` (% p.a. illustrative), `60` (months illustrative).
  - Client validation: `loan_amount` in `(0, 1e12]`, `annual_interest_rate` in `[0, 100]`, `tenure_months` integer in `[1, 360]`.
- **Response `data` (`LoanAssessmentData`):**
```json
{
  "new_monthly_emi": 0,
  "existing_monthly_debt_service": 0,
  "combined_monthly_debt_service": 0,
  "estimated_monthly_cash_available": 0,
  "estimated_cash_after_debt_service": 0,
  "estimated_dscr": null,
  "assessment": "comfortable | manageable_with_tight_liquidity | strained",
  "reasons": ["string"],
  "assumptions": ["string"],
  "sources": ["string"]
}
```
- **Access:** Owner (always); Lender requires `cash_flow_summary` (`403` with `required_permission: "cash_flow_summary"` otherwise).
- **UI States:** Idle empty prompt, loading button, stale-result banner when inputs edited, restricted card w/ Request Access link (lender), `ErrorState`, `"Unavailable"` when `estimated_dscr` is `null`.

#### A12 — `GET /api/lender/credit-overview`
- **Query (optional):** `from_date`, `to_date`, `as_of`.
- **Response `data` (`LenderCreditOverviewData`):**
```json
{
  "business_name": "string",
  "requested_loan_amount": 0,
  "loan_purpose": "string",
  "annual_revenue": null,
  "total_receivables": null,
  "existing_debt": null,
  "estimated_dscr": null,
  "restricted_fields": ["estimated_dscr", "cash_flow_summary"],
  "missing_information": ["string"]
}
```
- **Access:** Authenticated Lender. **Do NOT include restricted metric values in JSON** — omit them or set `null` and list keys in `restricted_fields[]`.

#### A13 — `GET /api/revenue-stability`
- **Query (optional):** `from_date`, `to_date`, `as_of`.
- **Response `data` (`RevenueStabilityData`):**
```json
{
  "average_monthly_revenue": null,
  "highest_revenue_month": { "month": "YYYY-MM", "revenue": 0 },
  "lowest_revenue_month": { "month": "YYYY-MM", "revenue": 0 },
  "revenue_volatility_percent": null,
  "monthly_sales": [{ "month": "YYYY-MM", "revenue": 0, "growth_percent": null }],
  "findings": ["string"],
  "restricted_fields": []
}
```
- **Access:** Lender requires `revenue_summary` (`403` otherwise). Supports partial restriction of `monthly_sales` via `restricted_fields: ["monthly_sales"]`.

#### A14 — `GET /api/customer-concentration`
- **Query (optional):** `top_n` (integer; `LenderCustomersPage` sends `top_n=3`), `from_date`, `to_date`, `as_of`.
- **Response `data` (`CustomerConcentrationData`):**
```json
{
  "top_3_share_percent": 0,
  "identities_shared": false,
  "customers": [
    { "display_name": "Customer A", "revenue": 0, "revenue_share_percent": 0 }
  ],
  "restricted_fields": ["customer_identities"]
}
```
- **Access:** Lender requires `customer_concentration` (`403` otherwise). When `customer_identities` is `false`, backend **must** anonymize `display_name` (e.g., `"Customer A"`, `"Customer B"`) and set `identities_shared: false`.

#### A15 — `GET /api/receivables-ageing`
- **Query (optional):** `as_of` (sent by `LenderPaymentRiskPage`), `from_date`, `to_date`.
- **Response `data` (`ReceivablesAgeingData`):**
```json
{
  "total_receivables": null,
  "ageing_buckets": [
    { "bucket": "0–30 days", "amount": 0, "invoice_count": 0, "share_percent": 0 }
  ],
  "average_payment_days": null,
  "payment_behaviour": ["string"],
  "assumptions": ["string"],
  "restricted_fields": []
}
```
- **Access:** Lender requires `receivables_summary` (`403` otherwise).

#### A16 — `GET /api/lender/credit-assessment`
- **Query (optional):** `from_date`, `to_date`, `as_of`.
- **Response `data` (`CreditAssessmentData`):**
```json
{
  "business_name": "string",
  "requested_loan_amount": 0,
  "loan_purpose": "string",
  "recommendation": "yes | no | yes_with_conditions | insufficient_information",
  "positive_factors": ["string"],
  "risk_factors": ["string"],
  "supporting_metrics": {
    "annual_revenue": null,
    "estimated_dscr": null,
    "existing_debt": null,
    "top_3_customer_share_percent": null,
    "average_payment_days": null,
    "overdue_over_60_days_amount": null
  },
  "conditions": ["string"],
  "required_documents": ["string"],
  "assumptions": ["string"],
  "sources": ["string"],
  "restricted_fields": [],
  "missing_information": []
}
```
- **Access:** Authenticated Lender. Must exclude unshared metrics, factors, and source citations from the payload and list restricted categories/fields in `restricted_fields[]`.

#### A17 — `GET /api/sharing`
- **Response `data` (`SharingStateData`):**
```json
{
  "permissions": {
    "revenue_summary": true,
    "receivables_summary": true,
    "existing_debt": true,
    "cash_flow_summary": false,
    "customer_concentration": true,
    "customer_identities": false,
    "customer_transactions": false,
    "supplier_details": false,
    "expense_details": false,
    "bank_details": false
  },
  "updated_at": "YYYY-MM-DD",
  "updated_by": "string"
}
```
- **Access:** Owner only.

#### A18 — `POST /api/sharing/preview`
- **Request Body (`SharingPreviewRequest`):** `{ "permissions": SharingPermissions }` (all 10 boolean keys required).
- **Response `data` (`SharingPreviewData`):**
```json
{
  "permissions": {},
  "visible_to_lender": ["revenue_summary"],
  "hidden_from_lender": ["cash_flow_summary"],
  "restricted_lender_fields": ["estimated_dscr", "cash_flow_summary"],
  "summary_note": "string",
  "lender_overview_preview": {}
}
```
  - **Contract Note:** `lender_overview_preview` (`LenderCreditOverviewData`) is **omitted from the existing `frontend/API_CONTRACT.md`**, but `OwnerSharingPage.tsx` actively renders it if present. Backend should include it!
- **Access:** Owner only. Must **not** persist changes.

#### A19 — `PUT /api/sharing`
- **Request Body (`SharingPreviewRequest`):** `{ "permissions": SharingPermissions }` (all 10 boolean keys required).
- **Response `data` (`SharingStateData`):** Same as `A17`.
- **Access:** Owner only. Side effect in frontend: clears cached lender session ID and triggers refetch of lender views (`subscribeToPermissionUpdates`).

#### A20 — `GET /api/data-requests`
- **Response `data` (`DataRequestListData`):**
```json
{
  "requests": [
    {
      "id": "REQ-1001",
      "category": "cash_flow_summary",
      "reason": "string",
      "status": "pending | approved | declined",
      "created_at": "YYYY-MM-DD",
      "requested_by": "string",
      "responded_at": null,
      "response_note": null
    }
  ]
}
```
- **Access:** Role-scoped (Owner sees requests for their business; Lender sees their own submitted requests).

#### A21 — `POST /api/data-requests`
- **Request Body (`CreateDataRequestPayload`):** `{ "category": SharingCategory, "reason": "string" }`
- **Response `data` (`DataRequestItem`):** Created item.
- **Validation:** `422` if `category` invalid, `reason` empty, a `pending` request already exists for that category, or the category is already enabled.
- **Access:** Lender only.

#### A22 — `POST /api/data-requests/{id}/respond`
- **Request Body (`RespondDataRequestPayload`):** `{ "decision": "approve" | "decline", "response_note"?: "string" }`
- **Response `data` (`DataRequestItem`):** Updated item (`status: "approved" | "declined"`).
- **Side Effect Required:** When `decision === "approve"`, backend **must** atomically set `permissions[request.category] = true` (matches UI copy in `OwnerRequestsPage.tsx`).
- **Errors:** `404` if request ID missing; `422` if invalid decision or request already resolved.
- **Access:** Owner only.

#### A23 — `POST /api/chat`
- **Request Body (`ChatRequest`):** `{ "session_id": "string", "question": "string" }`
- **Response `data` (`ChatResponseData`):**
```json
{
  "answer": "string",
  "metrics": { "example_key": null },
  "sources": ["string"],
  "suggested_questions": ["string"],
  "missing_permissions": ["cash_flow_summary"],
  "assumptions": ["string"]
}
```
  - `metrics` values are `number | string | null`. Note that `AssistantMessageCard.tsx` heuristically formats values based on key substrings:
    - Currency: `revenue`, `cash`, `debt`, `emi`, `receivable`, `payable`, `loan`, `amount`, `balance`, `outstanding`, `principal`, `interest_paid`, `service`
    - Multiplier (`x`): `dscr`
    - Percent (`%`): `percent`, `share`, `volatility`
    - Days: `days`
- **Access:** Role-scoped. If a Lender asks for a restricted category directly, backend should return `HTTP 403` with `{ "status": "restricted", "data": null, "message": "...", "required_permission": "<SharingCategory>" }` (or refuse cleanly and populate `missing_permissions[]` if partially answerable).

#### P01 — `[PROPOSED]` `POST /api/auth/login`
- Already wired in `frontend/src/services/authApi.ts` (live mode).
- **Request Body (`LoginCredentials`):** `{ "email": "string", "password": "string" }`
- **Response `data` (`FutureAuthLoginResponseData`):**
```json
{
  "user_id": 1,
  "role": "owner | lender",
  "business_id": 1,
  "session_id": "string"
}
```
- **Recommendation:** Also set an `HttpOnly; SameSite=Lax` session cookie and consider adding `display_name` (currently `authApi.ts` falls back to `'Business Owner'` / `'Credit Underwriter'` because `display_name` is missing on `FutureAuthLoginResponseData`).
- **Errors:** `401` invalid credentials; `422` missing email/password; `404` is mapped to `503` unavailable in `authApi.ts`.

#### P02 — `[PROPOSED]` `GET /api/auth/me`
- Already exported in `frontend/src/services/authApi.ts` as `fetchCurrentAuthUser()`, though **not yet invoked by the UI on startup**.
- **Response `data` (`FutureAuthMeResponseData`):**
```json
{
  "user_id": 1,
  "role": "owner | lender",
  "business_id": 1,
  "display_name": "string"
}
```

#### P03 — `[PROPOSED]` `POST /api/auth/logout`
- Already invoked by `authApi.logout()` in live mode.
- **Response `data` (`FutureAuthLogoutResponseData`):** `{ "logged_out": true }`

#### P04 — `[PROPOSED]` `POST /api/admin/ingest-tally` (Backend Operations Only)
- Not called by the frontend; proposed for ingesting `shree_ganesh_polymers_tally.xml` into MySQL once provided.

---

## 5. Existing Mock Data & Hardcoded Illustrative Values

### Synthetic Mock Layer (`frontend/src/mocks/`)
| File | Contents |
| --- | --- |
| `frontend/src/mocks/fixtures.ts` | All synthetic dataset constants (`DEMO_METADATA`, `DEMO_MONTHLY_SALES`, `DEMO_MONTHLY_CASH_FLOW`, `DEMO_CASH_FLOW`, `DEMO_OVERVIEW`, `DEMO_EXPENSES`, `DEMO_RECEIVABLES`, `DEMO_AGEING_BUCKETS`, `DEMO_PAYABLES`, `DEMO_EXISTING_LOANS`, `DEMO_SALES_DECLINE`, `DEFAULT_DEMO_SHARING_PERMISSIONS`, `INITIAL_DEMO_DATA_REQUESTS`) |
| `frontend/src/mocks/mockAdapter.ts` | In-memory HTTP dispatcher for `A01`–`A23`, including synthetic loan EMI/DSCR formula (`computeDemoLoanAssessment`, hardcoded cash proxy `405_000`), permission enforcement, anonymization, and validation |
| `frontend/src/mocks/mockAuth.ts` | Two synthetic demo accounts (`owner@horizon.example`, `lender@horizon.example`) excluded from `VITE_USE_MOCK_API=false` builds |
| `frontend/src/mocks/mockChat.ts` | Keyword-matched synthetic Q&A responses for Owner and Lender |
| `frontend/src/mocks/mockStore.ts` | Mutable in-memory store for sharing permissions, data requests, and demo role sessions |

### Hardcoded Text / Defaults Outside `src/mocks/`
| File | What Is Hardcoded |
| --- | --- |
| `frontend/src/config/routes.ts` | `PROJECT_CONTEXT` strings (`Shree Ganesh Polymers`, `Mr. Kulkarni`, `Ms. Iyer`, `INR 45,00,000 · New Moulding Machine`, `Dec 2025 – Nov 2026`, `Tally XML Accounting Records`) |
| `frontend/src/components/landing/HeroDashboardPreview.tsx` | Illustrative sample preview values (`₹36.8 L`, `₹9.4 L`, `₹5.6 L`, 3 sample debtors) |
| `frontend/src/components/landing/BusinessOwnerSection.tsx` | Illustrative preview values (`₹31.4 L`, `₹9.4 L`, `1.74x DSCR`, 2 sample debtors) |
| `frontend/src/components/landing/LenderSection.tsx` | Illustrative preview value (`₹12.5 L`) |
| `frontend/src/components/landing/AIIntelligenceSection.tsx` | Illustrative preview prompt metrics (`₹9.4 L across 3 accounts`) |
| `frontend/src/components/financial/LoanScenarioWorkbench.tsx` | Default form inputs: `4500000`, `12` (% p.a.), `60` (months) |
| `frontend/src/pages/owner/OwnerRevenuePage.tsx` | Default comparison range `2026-05` to `2026-07`, `FALLBACK_MONTH_OPTIONS` (`2025-12`–`2026-11`), Jun–Jul highlight range |
| `frontend/src/pages/lender/LenderRevenuePage.tsx` | Jun–Jul 2026 highlight range |
| `frontend/src/pages/lender/LenderCustomersPage.tsx` | Hardcoded `top_n: 3` query parameter |
| `frontend/src/pages/lender/LenderCreditAssessmentPage.tsx` | Fallback label `'INR 45,00,000'` and `'New Moulding Machine'` when API omits them |
| `frontend/src/pages/owner/OwnerSharingPage.tsx` | Confirmation button text hardcodes `formatIndianCurrency(4_500_000, { compact: true })` |

---

## 6. Missing Backend Dependencies & Repository Gaps

1. **No `backend/` directory exists** in this repository.
2. **Missing source dataset:** `shree_ganesh_polymers_tally.xml` is not in the repository (needed before finalizing Tally XML parser mappings, ledger classifications, voucher types, and real reporting date bounds).
3. **Missing challenge specification documents:** No PDF/DOCX/MD challenge brief exists in the repository.
4. **No Python tooling config:** No `requirements.txt`, `pyproject.toml`, Alembic migrations, `.env.example`, or Docker Compose setup exists for Python/FastAPI/MySQL.
5. **Existing doc bug:** `frontend/API_CONTRACT.md` contains the section `## 5. Proposed Future Authentication Endpoints` pasted **three times**, interleaving `A05`–`A23`.
6. **No session persistence in frontend:** `GET /api/auth/me` (`fetchCurrentAuthUser`) is defined but never called on app boot.
