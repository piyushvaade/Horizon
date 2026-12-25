# Horizon — Credit Note, AI Architecture & Product Decisions

> **Draft Notice:** Credit conclusions below are a **draft** based on Tally XML accounting records (`2025-12-01` to `2026-11-29`) and remain subject to human underwriter and teammate review.

---

## SECTION 1: ONE-PAGE CREDIT NOTE
- **Draft Decision:** **Yes, with conditions** (`yes_with_conditions`).
- **Verified Revenue Trends:** Annual revenue (excl. GST) is **INR 65,578,062.50** (`264` Sales vouchers; gross invoiced **INR 77,382,113.75**). Monthly average is **INR 5,464,838.54** with low volatility (**7.81% CV**). Sales dipped **-12.22%** in June 2026 (`INR 4,676,652.50` vs May `INR 5,327,640.00`) and recovered above the May baseline by August 2026 (`INR 5,414,477.00`).
- **Receivables & Payment Behaviour:** Total receivables are **INR 10,577,473.39** across `34` open invoices (weighted average payment duration **41.17 days**; oldest unpaid invoice **118 days**; **INR 1,236,267.12** aged >60 days).
- **Customer Concentration:** Top-3 customers (`Ashoka Auto Components Pvt Ltd`, `Deccan Engineering Works`, `Meridian Packaging LLP`) represent **47.92%** of revenue (excl. GST).
- **Existing Debt:** `Term Loan - Sahyadri Co-op Bank` opened at **INR 2,800,000.00**, repaid **INR 1,320,000.00** principal + **INR 252,426.00** interest, leaving **INR 1,480,000.00** remaining (average monthly debt service **INR 131,035.50**).
- **Proposed Loan EMI & Repayment Capacity:** At an illustrative **12.00% p.a.** for **36 months**, an **INR 45,00,000** loan adds **INR 149,464.39/month** EMI, bringing combined debt service to **INR 280,499.89/month**. Against historical monthly operating cash available of **INR 484,426.70** (`Operating Cash Flow Estimate INR 5,813,120.35 / 12`), estimated DSCR is **1.73x** (surplus **INR 203,926.81/month**; **1.21x** under a `-30%` cash compression stress test).
- **Biggest Risk:** Customer concentration (`47.92%` in top 3), `INR 12.36 lakh` in >60-day receivables, and unverified operational cause of the June–July 2026 sales dip.
- **Additional Information Required:** 12 months of verified bank statements, Sahyadri Co-op Bank loan schedule, moulding machine vendor quotation, and audited financials/ITRs.

---

## SECTION 2: ONE-PAGE AI ARCHITECTURE
- **Stack:** Python 3.11, FastAPI, MySQL 8.x, SQLAlchemy 2.x, Alembic, `lxml`, `networkx`, LangChain (`langchain-core`), LangGraph (`StateGraph`), `langchain-google-genai` (Gemini).
- **Data Flow:** `shree_ganesh_polymers_tally.xml` -> hardened `lxml` parser (`Decimal`, signed amounts) -> SHA-256 idempotent MySQL import -> derived `networkx.MultiDiGraph` (provenance & relationships only).
- **Financial Engine & Tools:** All monetary calculations run deterministically in Python/SQL (`revenue_service`, `receivables_service`, `operations_service`, `credit_service`). Gemini never computes totals.
- **LangGraph Workflow:** 8-node `StateGraph` (`validate_request` -> `understand_intent` -> `select_tools` -> `check_authorization` -> `execute_tools` -> `validate_results` -> `generate_response` -> `validate_final_response`) with conditional edges and deterministic fallback if `GEMINI_API_KEY` is unavailable.
- **Access Control & Evaluation:** Server-validated `X-Horizon-Session` tokens, default-deny lender permissions, server-side customer anonymization (`Customer A`..`C`), and `59` automated `pytest` checks including golden XML verification and adversarial prompt-injection tests.

---

## SECTION 3: PRODUCT AND DESIGN DECISIONS
- **Owner Interface (Mr. Kulkarni):** Designed for plain-language cash-flow visibility, collection prioritization, and explicit control over what data is shared.
- **Lender Interface (Ms. Iyer):** Designed for structured underwriting (stability, concentration, ageing, DSCR) with clear `restricted` and `insufficient_information` states.
- **Intentional Exclusions:** No arbitrary credit scores, no direct SQL/XML access for AI, no silent FIFO receipt allocation, and no automated loan approval.
- **Next Steps with Real Users:** Validate collection priority thresholds with Mr. Kulkarni and credit assessment conditions with Ms. Iyer.
