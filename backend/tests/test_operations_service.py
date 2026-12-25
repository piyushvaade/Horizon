"""Tests for Phase 4C expenses, cash flow, profit estimates, and existing debt."""

from __future__ import annotations

from decimal import Decimal

from app.db.database import get_session_factory
from app.services.operations_service import (
    analyze_cash_flow,
    analyze_existing_debt,
    analyze_expenses_and_purchases,
    estimate_profit_and_cogs,
)


def test_real_expenses_and_purchases_exclude_gst_and_loan_principal() -> None:
    """Verify operating expenses, loan interest, purchases, and payables."""
    with get_session_factory()() as session:
        exp = analyze_expenses_and_purchases(session, business_id=1)

    assert exp.total_operating_expenses == Decimal("18723264.00")
    assert exp.total_loan_interest_expense == Decimal("252426.00")
    assert exp.total_purchases_excl_gst == Decimal("34462382.00")
    assert exp.total_supplier_payables >= Decimal("0.00")
    assert len(exp.categories) == 6
    assert len(exp.monthly_expenses) == 12


def test_real_cash_flow_reconciles_opening_plus_movement_to_closing() -> None:
    """Verify opening bank+cash + net movement == closing bank+cash."""
    with get_session_factory()() as session:
        cf = analyze_cash_flow(session, business_id=1)

    assert cf.opening_bank_balance == Decimal("2450000.00")
    assert cf.opening_cash_balance == Decimal("48000.00")
    assert cf.opening_total_cash_and_bank == Decimal("2498000.00")
    assert cf.reconciles_opening_plus_movement is True
    assert cf.reconciliation_delta == Decimal("0.00")
    assert cf.opening_total_cash_and_bank + cf.net_cash_movement == cf.closing_total_cash_and_bank
    assert len(cf.monthly_cash_flow) == 12


def test_real_profit_estimate_and_limitations() -> None:
    """Verify COGS, Gross Profit, and Operating Profit (EBITDA proxy) with limitations."""
    with get_session_factory()() as session:
        prof = estimate_profit_and_cogs(session, business_id=1)

    assert prof.status == "estimated"
    assert prof.opening_inventory_value == Decimal("3058600.00")
    assert prof.closing_inventory_value == Decimal("3338190.00")
    assert prof.estimated_cogs is not None
    assert prof.estimated_gross_profit is not None
    assert prof.estimated_operating_profit_ebitda_proxy is not None
    assert any("depreciation" in lim.lower() for lim in prof.limitations)


def test_real_existing_debt_rollforward() -> None:
    """Verify loan opening + disbursements - principal repaid == remaining principal."""
    with get_session_factory()() as session:
        debt = analyze_existing_debt(session, business_id=1)

    assert debt.loan_ledger_name == "Term Loan - Sahyadri Co-op Bank"
    assert debt.opening_principal == Decimal("2800000.00")
    assert debt.new_disbursements == Decimal("0.00")
    assert debt.principal_repaid == Decimal("1320000.00")
    assert debt.interest_paid == Decimal("252426.00")
    assert debt.remaining_principal == Decimal("1480000.00")
    assert debt.reconciles_principal_rollforward is True
    assert len(debt.monthly_debt_service) == 12
