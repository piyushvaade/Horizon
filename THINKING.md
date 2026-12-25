# Horizon: Credit Note, AI Architecture & Product Decisions

## Section 1: One-Page Credit Note
- **Recommendation:** **Yes, with conditions** (`yes_with_conditions`).
- **Revenue Trends:** Annual revenue (excl. GST) is **INR 65,578,062.50** across `264` sales vouchers (gross invoiced **INR 77,382,113.75**). Monthly revenue averages **INR 5,464,838.54** with low volatility (**7.81% CV**). Sales dipped **-12.22%** in June 2026 (**INR 4,676,652.50** vs. May **INR 5,327,640.00**) and recovered above the May baseline by August 2026 (**INR 5,414,477.00**).
- **Receivables & Payment Behaviour:** Total receivables stand at **INR 10,577,473.39** across `34` open invoices. Weighted average payment duration is **41.17 days**, the oldest unpaid invoice is **118 days**, and **INR 1,236,267.12** is aged past 60 days.
- **Customer Concentration:** The top 3 customers (`Ashoka Auto Components Pvt Ltd`, `Deccan Engineering Works`, `Meridian Packaging LLP`) account for **47.92%** of revenue (excl. GST).
- **Existing Debt:** `Term Loan - Sahyadri Co-op Bank` opened at **INR 2,800,000.00**. The business repaid **INR 1,320,000.00** in principal and **INR 252,426.00** in interest, leaving **INR 1,480,000.00** outstanding (average monthly debt service **INR 131,035.50**).
- **Proposed Loan & Repayment Capacity:** At an illustrative **12.00% p.a.** for **36 months**, a new **INR 45,00,000** loan adds **INR 149,464.39/month** in EMI, bringing combined debt service to **INR 280,499.89/month**. Against historical monthly operating cash available of **INR 484,426.70** (`Operating Cash Flow Estimate INR 5,813,120.35 / 12`), estimated DSCR is **1.73x** (monthly surplus **INR 203,926.81**; **1.21x** under a `-30%` cash compression stress test).
- **Biggest Risk:** Customer concentration (**47.92%** in the top 3 accounts), **INR 12.36 lakh** in receivables aged over 60 days, and no documented operational explanation for the June–July 2026 sales dip.
- **Required Before Final Offer:** 12 months of verified bank statements, Sahyadri Co-op Bank's formal repayment schedule, the moulding machine vendor quotation, and audited financials or ITRs.

---

## Section 2: One-Page AI Architecture

### System Overview & Data Flow

```mermaid
flowchart LR
  XML["Tally XML Export\n(shree_ganesh_polymers_tally.xml)"] --> Parser["Hardened lxml Parser\n(Decimal, signed amounts)"]
  Parser --> MySQL["MySQL 8.x\n(Vouchers, Ledgers, Bills, Permissions)"]
  MySQL --> KG["NetworkX MultiDiGraph\n(Provenance & Relationships)"]
  MySQL --> FinSvc["Deterministic Services\n(revenue, receivables, operations, credit)"]
  FinSvc --> Tools["Role-Scoped LangChain Tools"]
  KG --> Tools
  MySQL --> Auth["Session & Permission Gate\n(X-Horizon-Session / Cookies)"]
  Auth --> Graph["LangGraph 8-Node StateGraph\n+ Gemini (gemini-3.5-flash-lite)"]
  Tools --> Graph
  Graph --> UI["React + TypeScript UI\n(Owner & Lender Portals)"]
```

- **Stack:** Python 3.11+, FastAPI, MySQL 8.x, SQLAlchemy 2.x, Alembic, `lxml`, `networkx`, LangChain (`langchain-core`), LangGraph (`StateGraph`), and `langchain-google-genai` (Gemini).
- **Data Model:** The Tally XML export is parsed with `lxml` using `Decimal` arithmetic and loaded idempotently into normalized MySQL tables (`vouchers`, `ledger_entries`, `bill_allocations`, `sharing_permissions`, `user_sessions`) keyed by `(business_id, file_sha256)`. A derived `networkx.MultiDiGraph` stores entity relationships and source voucher references for provenance tracing.
- **Answering Questions:** All financial math runs in deterministic Python/SQL services (`revenue_service`, `receivables_service`, `operations_service`, `credit_service`), never in the LLM. The 8-node LangGraph `StateGraph` (`validate_request` -> `understand_intent` -> `select_tools` -> `check_authorization` -> `execute_tools` -> `validate_results` -> `generate_response` -> `validate_final_response`) calls only authorized tools and falls back cleanly if `GEMINI_API_KEY` is missing.
- **Correctness & Testing:** Accounting totals are verified against parsed XML totals on import (`All Checks Match: True`), and `59` `pytest` checks cover golden XML calculations, reconciliation warnings, and adversarial prompt-injection cases.
- **Access Control:** Server-validated sessions (`horizon_session` cookie / `X-Horizon-Session` header) enforce default-deny lender permissions and server-side customer anonymization (`Customer A`..`C`) before any financial data or tool output reaches the model or browser.

---

## Section 3: Product and Design Decisions
- **Who We Designed For:** Mr. Kulkarni needs plain-language cash visibility, collection priorities, and English/Hindi/Marathi support with ₹ and lakh formatting that works on a phone. Ms. Iyer needs a 20-minute underwriting workspace focused on stability, concentration, ageing, DSCR, and clear `restricted` or `insufficient_information` flags.
- **What We Left Out and Why:** We excluded arbitrary credit scores, direct SQL or XML access for the AI, silent FIFO receipt allocation, and automated loan approvals because lending decisions require transparent calculations and human sign-off.
- **What We Would Test Next:** Validate collection priority thresholds and Hindi/Marathi financial phrasing with Mr. Kulkarni, and review the conditional approval checklist and document request flow with Ms. Iyer on a live case.
