"""Generate Phase 4C expenses, cash flow, profit, and debt validation report."""

from __future__ import annotations

import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.db.database import get_session_factory
from app.services.operations_service import (
    analyze_cash_flow,
    analyze_existing_debt,
    analyze_expenses_and_purchases,
    estimate_profit_and_cogs,
)


def main() -> int:
    with get_session_factory()() as session:
        exp = analyze_expenses_and_purchases(session, business_id=1)
        cf = analyze_cash_flow(session, business_id=1)
        prof = estimate_profit_and_cogs(session, business_id=1)
        debt = analyze_existing_debt(session, business_id=1)

    assert cf.reconciles_opening_plus_movement is True
    assert debt.reconciles_principal_rollforward is True

    lines = [
        "# Horizon — Phase 4C Expenses, Cash Flow, Profit & Debt Report",
        "",
        f"- **Business:** {exp.business_name} (ID={exp.business_id})",
        f"- **Reporting Period:** {exp.period_start} to {exp.period_end}",
        "",
        "## 1. Operating Expenses & Purchases",
        "",
        f"- **Total Operating Expenses (excl. GST, loan principal & interest):** INR {exp.total_operating_expenses:,.2f}",
        f"- **Total Loan Interest Expense:** INR {exp.total_loan_interest_expense:,.2f}",
        f"- **Total Purchases (excl. recoverable GST):** INR {exp.total_purchases_excl_gst:,.2f}",
        f"- **Total Supplier Payables:** INR {exp.total_supplier_payables:,.2f}",
        "",
        "| Category | Role | Amount (INR) | Share % |",
        "| --- | --- | ---: | ---: |",
    ]
    for c in exp.categories:
        lines.append(
            f"| {c.category} | {c.ledger_role} | {c.amount:,.2f} | {c.share_percent}% |"
        )

    lines.extend(
        [
            "",
            "## 2. Cash Flow & Bank/Cash Reconciliation",
            "",
            f"- **Opening Bank + Cash:** INR {cf.opening_total_cash_and_bank:,.2f} (Bank {cf.opening_bank_balance:,.2f} + Cash {cf.opening_cash_balance:,.2f})",
            f"- **Total Inflow:** INR {cf.total_inflow:,.2f}",
            f"- **Total Outflow:** INR {cf.total_outflow:,.2f}",
            f"- **Net Cash Movement:** INR {cf.net_cash_movement:,.2f}",
            f"- **Closing Bank + Cash:** INR {cf.closing_total_cash_and_bank:,.2f} (Bank {cf.closing_bank_balance:,.2f} + Cash {cf.closing_cash_balance:,.2f})",
            f"- **Reconciles (Opening + Movement == Closing):** {cf.reconciles_opening_plus_movement} (delta={cf.reconciliation_delta})",
            f"- **Estimated Operating Cash Flow:** INR {cf.operating_cash_flow_estimate:,.2f}",
            "",
            "## 3. Estimated Profit & COGS",
            "",
            f"- **Status:** {prof.status}",
            f"- **Revenue (Excl. GST):** INR {prof.revenue_excl_gst:,.2f}",
            f"- **Opening Inventory:** INR {prof.opening_inventory_value:,.2f}",
            f"- **Purchases (Excl. GST):** INR {prof.purchases_excl_gst:,.2f}",
            f"- **Direct Expenses:** INR {prof.direct_expenses:,.2f}",
            f"- **Closing Inventory:** INR {prof.closing_inventory_value:,.2f}",
            f"- **Estimated COGS:** INR {prof.estimated_cogs:,.2f}",
            f"- **Estimated Gross Profit:** INR {prof.estimated_gross_profit:,.2f} ({prof.estimated_gross_margin_percent}%)",
            f"- **Indirect Operating Expenses:** INR {prof.indirect_operating_expenses:,.2f}",
            f"- **Estimated Operating Profit (EBITDA proxy):** INR {prof.estimated_operating_profit_ebitda_proxy:,.2f}",
            "",
            "## 4. Existing Debt (`Term Loan - Sahyadri Co-op Bank`)",
            "",
            f"- **Opening Principal:** INR {debt.opening_principal:,.2f}",
            f"- **New Disbursements:** INR {debt.new_disbursements:,.2f}",
            f"- **Principal Repaid:** INR {debt.principal_repaid:,.2f}",
            f"- **Interest Paid:** INR {debt.interest_paid:,.2f}",
            f"- **Remaining Principal:** INR {debt.remaining_principal:,.2f}",
            f"- **Average Monthly Debt Service:** INR {debt.average_monthly_debt_service:,.2f}",
            f"- **Rollforward Reconciles:** {debt.reconciles_principal_rollforward}",
        ]
    )

    out_path = BACKEND_ROOT.parent / "docs" / "OPERATIONS_AND_DEBT_VALIDATION_REPORT.md"
    out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Report written to {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
