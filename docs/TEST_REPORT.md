# Horizon — Phase 11 Complete Test & Verification Report

## 1. Test Execution Summary
- **Backend (`pytest -v`):** **59 passed, 0 failed, 0 skipped** in `6.37s`
- **Frontend (`npm run type-check`, `npm run lint`, `npm run build`, `npm test`):**
  - Type-check: Passed (`0` errors)
  - Lint: Passed (`0` errors)
  - Production build: Passed (`vite build` in `1.35s`)
  - Regression tests (`VITE_USE_MOCK_API=true`): **10 passed, 0 failed, 0 skipped**

## 2. Test Coverage by Group
- **A. XML & Database (`test_tally_parser.py`, `test_health.py`):**
  - Real dataset (`806` `TALLYMESSAGE` records, `761` vouchers, `34` ledgers, `11` stock items, `678` bill allocations) + synthetic XXE/malformed/duplicate/partial-payment fixtures.
  - SHA-256 idempotent MySQL import verified (`imported` on run 1, `already_imported` on run 2).
- **B. Financial Calculations (`test_revenue_service.py`, `test_receivables_service.py`, `test_operations_service.py`, `test_credit_service.py`):**
  - Revenue (excl. GST): `INR 65,578,062.50` (reconciles 100% with independent XML sum).
  - Receivables: `INR 10,577,473.39` (`reconciliation_delta = 0.00`).
  - Operating Expenses: `INR 18,723,264.00`; Cash Flow closing balance: `INR 6,738,694.35` (`delta = 0.00`).
  - Existing Debt remaining: `INR 1,480,000.00`; Proposed `INR 45,00,000` EMI: `INR 149,464.39` (`DSCR = 1.73x`).
- **C. Access Control (`test_authorization_and_sharing.py`, `test_knowledge_graph.py`):**
  - Default-deny lender access, spoofed `X-Horizon-Role` rejection, customer anonymization (`Customer A`..`C`), source redaction, and immediate revocation.
- **D. AI Evaluation (`test_langchain_tools.py`, `test_langgraph_assistant.py`, `test_ai_evaluation.py`):**
  - All 16 LangChain tools verified without Gemini API calls.
  - All 8 golden challenge questions verified against independent XML totals with mocked LLM.
  - Adversarial prompt-injection, role-override, and SQL-execution attempts blocked (`route_status = "restricted"`).
- **E. Integration (`test_owner_financial_api.py`, `test_lender_financial_api.py`):**
  - Complete owner and lender journeys, sharing workflow, information requests, and revocation verified end-to-end.

## 3. Reconciliation Differences & Known Limitations
- **Source XML Opening Balance Imbalance:** `OPENING_BALANCE_IMBALANCE` (`ledger_ob=1400000.00`, `stock_ob=-3058600.00`, `net_delta=-1658600.00`) preserved transparently.
- **Source XML Rounding Deltas:** `16` vouchers carry `±0.01` rounding deltas in the source Tally export, flagged with `is_balanced = False`.
- **Missing Underwriting Documents:** Tally XML does not include verified bank statements, Sahyadri Co-op Bank's formal repayment schedule, machine vendor quotation, or depreciation/tax schedules; credit assessment returns `CONDITIONAL` (`yes_with_conditions`) subject to human review.
