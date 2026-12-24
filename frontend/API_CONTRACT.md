# Horizon Frontend — Backend API Contract (Phase 2)

> **Purpose:** Shared integration contract between the React frontend (`frontend/`) and the FastAPI + MySQL + LangGraph backend.
> **Business Context:** Shree Ganesh Polymers · Owner: Mr. Kulkarni · Lender: Ms. Iyer · Proposed Loan: INR 45,00,000 (New Moulding Machine) · Period: `2025-12-01` to `2026-11-29` (`Dec 2025 – Nov 2026`).

---

## 1. Conventions & Transport

- **Base URL:** Configured via `VITE_API_BASE_URL` (default `/api`). Vite dev server proxies `/api` to `http://localhost:8000`.
- **Mock Toggle:** `VITE_USE_MOCK_API=true` routes calls through `src/mocks/mockAdapter.ts`; `false` sends `fetch(..., { credentials: 'include' })`.
- **Monetary Values:** JSON numbers in `INR` (no formatted strings).
- **Percentages:** `25.5` represents `25.5%`.
- **Dates:** `YYYY-MM-DD`; **Months:** `YYYY-MM`.
- **Missing Values:** `null` (never an invented zero).
- **Restricted Fields:** Omitted from payload on partial responses; listed in `data.restricted_fields`.
- **Query Filters (optional on reporting GET endpoints):** `from_date`, `to_date`, `as_of` (`YYYY-MM-DD`).

### Standard Success Envelope
```json
{
  "status": "success",
  "data": {},
  "metadata": {
    "currency": "INR",
    "period_start": "2025-12-01",
    "period_end": "2026-11-29",
    "source": "Tally XML"
  }
}
```

### Restricted Envelope (`HTTP 403`)
```json
{
  "status": "restricted",
  "data": null,
  "message": "The owner has not shared this information.",
  "required_permission": "customer_identities"
}
```

### Typed Error Statuses
- `401` (`UnauthorizedError`) — missing/expired session
- `403` (`RestrictedAccessError`) — owner permission disabled (`required_permission`)
- `404` (`NotFoundError`) — resource or request ID missing
- `422` (`ValidationError`) — invalid body/query parameters (`detail[]`)
- `500` (`ServerError`) — backend failure

---

## 2. Permission Categories (`SharingCategory`)
`revenue_summary`, `receivables_summary`, `existing_debt`, `cash_flow_summary`, `customer_concentration`, `customer_identities`, `customer_transactions`, `supplier_details`, `expense_details`, `bank_details`

---

## 3. API Operations (A01 – A23)

| ID | Method | Endpoint | Trigger / Caller | Required Permission (Lender) |
| --- | --- | --- | --- | --- |
| A01 | `GET` | `/api/health` | `sessionApi.getHealth()` (startup/diagnostics) | Public |
| A02 | `POST` | `/api/session/demo` | `sessionApi.createDemoSession(role)` (portal entry/role switch) | Public |
| A03 | `GET` | `/api/overview` | `financialApi.getOverview()` (`/owner/dashboard`) | Owner only |
| A04 | `GET` | `/api/monthly-sales` | `financialApi.getMonthlySales()` (`/owner/revenue`) | Owner only |
| A05 | `GET` | `/api/sales-decline` | `financialApi.getSalesDecline()` (`/owner/revenue`) | Owner only |
| A06 | `GET` | `/api/expenses` | `financialApi.getExpenses()` (`/owner/cash-flow`) | Owner only |
| A07 | `GET` | `/api/receivables` | `financialApi.getReceivables()` (`/owner/receivables`) | Owner only |
| A08 | `GET` | `/api/payables` | `financialApi.getPayables()` (`/owner/cash-flow`) | Owner only |
| A09 | `GET` | `/api/cash-flow` | `financialApi.getCashFlow()` (`/owner/cash-flow`) | Owner only |
| A10 | `GET` | `/api/existing-loans` | `financialApi.getExistingLoans()` (`/owner/loan-affordability`, `/lender/debt`) | Owner / `existing_debt` |
| A11 | `POST` | `/api/loan-assessment` | `financialApi.assessLoanAffordability()` (`/owner/loan-affordability`, `/lender/debt`) | Owner / `cash_flow_summary` |
| A12 | `GET` | `/api/lender/credit-overview` | `financialApi.getLenderCreditOverview()` (`/lender/dashboard`) | Partial (`restricted_fields[]`) |
| A13 | `GET` | `/api/revenue-stability` | `financialApi.getRevenueStability()` (`/lender/revenue`) | `revenue_summary` |
| A14 | `GET` | `/api/customer-concentration` | `financialApi.getCustomerConcentration()` (`/lender/customers`) | `customer_concentration` (+ `customer_identities`) |
| A15 | `GET` | `/api/receivables-ageing` | `financialApi.getReceivablesAgeing()` (`/lender/payment-risk`) | `receivables_summary` |
| A16 | `GET` | `/api/lender/credit-assessment` | `financialApi.getLenderCreditAssessment()` (`/lender/credit-assessment`) | Partial (`restricted_fields[]`) |
| A17 | `GET` | `/api/sharing` | `sharingApi.getSharingPermissions()` (`/owner/sharing`) | Owner only |
| A18 | `POST` | `/api/sharing/preview` | `sharingApi.previewSharingPermissions()` (`/owner/sharing`) | Owner only |
| A19 | `PUT` | `/api/sharing` | `sharingApi.updateSharingPermissions()` (`/owner/sharing`) | Owner only |
| A20 | `GET` | `/api/data-requests` | `sharingApi.getDataRequests()` (`/owner/requests`, `/lender/requests`) | Role-scoped |
| A21 | `POST` | `/api/data-requests` | `sharingApi.createDataRequest()` (`/lender/requests`) | Lender only |
| A22 | `POST` | `/api/data-requests/{id}/respond` | `sharingApi.respondToDataRequest()` (`/owner/requests`) | Owner only |
| A23 | `POST` | `/api/chat` | `chatApi.sendChatMessage()` (`/owner/assistant`, `/lender/assistant`) | Role-scoped |

---

## 4. Request & Response Schemas with Example JSON

### A01 `GET /api/health`
```json
{
  "status": "success",
  "data": {
    "service": "horizon-api",
    "status": "ok",
    "database": "connected",
    "version": "1.0.0",
    "timestamp": "2026-11-29T10:00:00Z"
  },
  "metadata": {
    "currency": "INR",
    "period_start": "2025-12-01",
    "period_end": "2026-11-29",
    "source": "Tally XML"
  }
}
```

### A02 `POST /api/session/demo`
- **Request:** `{ "role": "owner" | "lender" }`
- **Response `data`:** `{ "session_id": "string", "role": "owner" | "lender", "actor_name": "string", "business_name": "string", "active_permissions": SharingPermissions | null, "issued_at": "string" }`

### A03 `GET /api/overview`
- **Fields:** `business_name: string`, `total_revenue: number`, `operating_expenses: number`, `total_receivables: number`, `total_payables: number`, `cash_balance: number`, `existing_debt: number`
```json
{
  "status": "success",
  "data": {
    "business_name": "Shree Ganesh Polymers",
    "total_revenue": 37800000,
    "operating_expenses": 31950000,
    "total_receivables": 6420000,
    "total_payables": 3840000,
    "cash_balance": 2770000,
    "existing_debt": 1920000
  },
  "metadata": {
    "currency": "INR",
    "period_start": "2025-12-01",
    "period_end": "2026-11-29",
    "source": "Tally XML"
  }
}
```

### A04 `GET /api/monthly-sales`
- **Fields:** `monthly_sales: Array<{ month: string; revenue: number; growth_percent: number | null }>`
```json
{
  "status": "success",
  "data": {
    "monthly_sales": [
      { "month": "2025-12", "revenue": 3150000, "growth_percent": null },
      { "month": "2026-01", "revenue": 3320000, "growth_percent": 5.4 }
    ]
  },
  "metadata": { "currency": "INR", "period_start": "2025-12-01", "period_end": "2026-11-29", "source": "Tally XML" }
}
```

---

## 5. Proposed Future Authentication Endpoints (Pending Backend Agreement)

> **Status:** PROPOSED ONLY — not yet part of the agreed `A01`–`A23` backend contract. Real-mode authentication (`VITE_USE_MOCK_API=false`) invokes these endpoints in `src/services/authApi.ts` and surfaces an explicit unavailable state if unimplemented.

### Proposed `POST /api/auth/login`
- **Request:** `{ "email": "user@example.com", "password": "user-password" }`
- **Response `data`:** `{ "user_id": 1, "role": "owner" | "lender", "business_id": 1 }`

### Proposed `GET /api/auth/me`
- **Response `data`:** `{ "user_id": 1, "role": "owner" | "lender", "business_id": 1, "display_name": "string" }`

### Proposed `POST /api/auth/logout`
- **Response `data`:** `{ "logged_out": true }`

### A05 `GET /api/sales-decline`
- **Query Params (optional):** `from_month` (`YYYY-MM`), `to_month` (`YYYY-MM`), `from_date`, `to_date`, `as_of`
- **Fields:** `monthly_comparison[]`, `customer_contributions[]`, `product_contributions[]`, `findings: string[]`, `missing_evidence?: string[]`, `sources: string[]`
```json
{
  "status": "success",
  "data": {
    "monthly_comparison": [
      { "month": "2026-08", "revenue": 2940000, "previous_month_revenue": 3050000, "change_amount": -110000, "change_percent": -3.61 }
    ],
    "customer_contributions": [
      { "customer_id": "CUST-001", "customer_name": "Apex Auto Components Pvt. Ltd.", "earlier_period_revenue": 5750000, "recent_period_revenue": 5050000, "variance_amount": -700000, "variance_percent": -12.17 }
    ],
    "product_contributions": [
      { "product_category": "Injection Moulded Auto Housings", "earlier_period_revenue": 8900000, "recent_period_revenue": 7750000, "variance_amount": -1150000, "variance_percent": -12.92 }
    ],
    "findings": ["H2 revenue softened 12.5% compared to H1."],
    "sources": ["Sales Register Vouchers (Dec 2025 – Nov 2026)"]
  },
  "metadata": { "currency": "INR", "period_start": "2025-12-01", "period_end": "2026-11-29", "source": "Tally XML" }
}
```

---

## 5. Proposed Future Authentication Endpoints (Pending Backend Agreement)

> **Status:** PROPOSED ONLY — not yet part of the agreed `A01`–`A23` backend contract. Real-mode authentication (`VITE_USE_MOCK_API=false`) invokes these endpoints in `src/services/authApi.ts` and surfaces an explicit unavailable state if unimplemented.

### Proposed `POST /api/auth/login`
- **Request:** `{ "email": "user@example.com", "password": "user-password" }`
- **Response `data`:** `{ "user_id": 1, "role": "owner" | "lender", "business_id": 1 }`

### Proposed `GET /api/auth/me`
- **Response `data`:** `{ "user_id": 1, "role": "owner" | "lender", "business_id": 1, "display_name": "string" }`

### Proposed `POST /api/auth/logout`
- **Response `data`:** `{ "logged_out": true }`

### A06 `GET /api/expenses`
- **Fields:** `total_operating_expenses: number`, `categories: Array<{ category: string; amount: number; share_percent?: number }>`

### A07 `GET /api/receivables`
- **Fields:** `total_receivables: number`, `customers: Array<{ customer_id, customer_name, total_invoiced, total_received, outstanding, oldest_unpaid_days, unpaid_invoice_count, collection_priority: "high"|"medium"|"low", priority_reason, invoices[] }>`

### A08 `GET /api/payables`
- **Fields:** `total_payables: number`, `suppliers: Array<{ supplier_id, supplier_name, category, total_billed, total_paid, outstanding, oldest_unpaid_days, unpaid_bill_count }>`

### A09 `GET /api/cash-flow`
- **Fields:** `opening_balance: number`, `closing_balance: number`, `total_inflow: number`, `total_outflow: number`, `monthly_cash_flow: Array<{ month, inflow, outflow, net_cash_flow }>`

### A10 `GET /api/existing-loans`
- **Fields:** `opening_loan_balance: number`, `principal_repaid: number`, `interest_paid: number`, `remaining_loan_balance: number`, `average_monthly_debt_service: number`, `facilities?: ExistingLoanFacility[]`

### A11 `POST /api/loan-assessment`
- **Request:**
```json
{
  "loan_amount": 4500000,
  "annual_interest_rate": 11.5,
  "tenure_months": 60
}
```
- **Response `data`:** `new_monthly_emi`, `existing_monthly_debt_service`, `combined_monthly_debt_service`, `estimated_monthly_cash_available`, `estimated_cash_after_debt_service`, `estimated_dscr`, `assessment`, `reasons[]`, `assumptions[]`, `sources[]`

### A12 `GET /api/lender/credit-overview`
- **Fields:** `business_name`, `requested_loan_amount`, `loan_purpose`, optional shared fields (`annual_revenue`, `total_receivables`, `existing_debt`, `estimated_dscr`), `restricted_fields: string[]`, `missing_information: string[]`
```json
{
  "status": "success",
  "data": {
    "business_name": "Shree Ganesh Polymers",
    "requested_loan_amount": 4500000,
    "loan_purpose": "New Moulding Machine",
    "annual_revenue": 37800000,
    "total_receivables": 6420000,
    "existing_debt": 1920000,
    "estimated_dscr": 2.26,
    "restricted_fields": ["cash_flow_summary"],
    "missing_information": ["Detailed 12-month cash flow schedule is not yet shared by Mr. Kulkarni."]
  },
  "metadata": { "currency": "INR", "period_start": "2025-12-01", "period_end": "2026-11-29", "source": "Tally XML" }
}
```

---

## 5. Proposed Future Authentication Endpoints (Pending Backend Agreement)

> **Status:** PROPOSED ONLY — not yet part of the agreed `A01`–`A23` backend contract. Real-mode authentication (`VITE_USE_MOCK_API=false`) invokes these endpoints in `src/services/authApi.ts` and surfaces an explicit unavailable state if unimplemented.

### Proposed `POST /api/auth/login`
- **Request:** `{ "email": "user@example.com", "password": "user-password" }`
- **Response `data`:** `{ "user_id": 1, "role": "owner" | "lender", "business_id": 1 }`

### Proposed `GET /api/auth/me`
- **Response `data`:** `{ "user_id": 1, "role": "owner" | "lender", "business_id": 1, "display_name": "string" }`

### Proposed `POST /api/auth/logout`
- **Response `data`:** `{ "logged_out": true }`

### A13 `GET /api/revenue-stability`
- **Fields:** `average_monthly_revenue`, `highest_revenue_month: { month, revenue }`, `lowest_revenue_month: { month, revenue }`, `revenue_volatility_percent`, `monthly_sales[]`, `findings[]`, `restricted_fields?: string[]`

### A14 `GET /api/customer-concentration`
- **Query Params (optional):** `top_n` (integer, e.g. `3`), `from_date`, `to_date`, `as_of`
- **Fields:** `top_3_share_percent: number`, `identities_shared: boolean`, `customers: Array<{ display_name, revenue, revenue_share_percent }>`, `restricted_fields?: string[]`

### A15 `GET /api/receivables-ageing`
- **Fields:** `total_receivables: number`, `ageing_buckets: Array<{ bucket, amount, invoice_count, share_percent }>`, `average_payment_days: number`, `payment_behaviour: string[]`, `assumptions: string[]`

### A16 `GET /api/lender/credit-assessment`
- **Fields:** `business_name?`, `requested_loan_amount?`, `loan_purpose?`, `recommendation: "yes"|"no"|"yes_with_conditions"|"insufficient_information"`, `positive_factors[]`, `risk_factors[]`, `supporting_metrics`, `conditions[]`, `required_documents[]`, `assumptions[]`, `sources[]`, `restricted_fields?: string[]`, `missing_information?: string[]`

### A17 `GET /api/sharing` & A19 `PUT /api/sharing`
- **PUT Request:** `{ "permissions": SharingPermissions }`
- **Response `data`:** `{ "permissions": SharingPermissions, "updated_at": "YYYY-MM-DD", "updated_by": "string" }`

### A18 `POST /api/sharing/preview`
- **Request:** `{ "permissions": SharingPermissions }`
- **Response `data`:** `{ "permissions": SharingPermissions, "visible_to_lender": SharingCategory[], "hidden_from_lender": SharingCategory[], "restricted_lender_fields": string[], "summary_note": "string" }`

### A20 `GET /api/data-requests`
- **Response `data`:** `{ "requests": Array<{ id, category, reason, status: "pending"|"approved"|"declined", created_at, requested_by, responded_at, response_note }> }`

### A21 `POST /api/data-requests`
- **Request:** `{ "category": SharingCategory, "reason": "string" }`
- **Response `data`:** `DataRequestItem`

### A22 `POST /api/data-requests/{id}/respond`
- **Request:** `{ "decision": "approve" | "decline", "response_note"?: "string" }`
- **Response `data`:** Updated `DataRequestItem` (`status`: `"approved"` | `"declined"`)

### A23 `POST /api/chat`
- **Request:** `{ "session_id": "string", "question": "string" }`
- **Response `data`:**
```json
{
  "status": "success",
  "data": {
    "answer": "string",
    "metrics": { "total_revenue": 37800000 },
    "sources": ["Tally XML Ledger Summary"],
    "suggested_questions": ["Which customers should we follow up with first?"],
    "missing_permissions": [],
    "assumptions": ["Response generated from authorized backend records."]
  },
  "metadata": { "currency": "INR", "period_start": "2025-12-01", "period_end": "2026-11-29", "source": "Tally XML" }
}
```

---

## 5. Proposed Future Authentication Endpoints (Pending Backend Agreement)

> **Status:** PROPOSED ONLY — not yet part of the agreed `A01`–`A23` backend contract. Real-mode authentication (`VITE_USE_MOCK_API=false`) invokes these endpoints in `src/services/authApi.ts` and surfaces an explicit unavailable state if unimplemented.

### Proposed `POST /api/auth/login`
- **Request:** `{ "email": "user@example.com", "password": "user-password" }`
- **Response `data`:** `{ "user_id": 1, "role": "owner" | "lender", "business_id": 1 }`

### Proposed `GET /api/auth/me`
- **Response `data`:** `{ "user_id": 1, "role": "owner" | "lender", "business_id": 1, "display_name": "string" }`

### Proposed `POST /api/auth/logout`
- **Response `data`:** `{ "logged_out": true }`
