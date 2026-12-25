"""Authoritative expense, cash flow, profit estimate, and existing debt services."""

from __future__ import annotations

from collections import defaultdict
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.accounting import (
    LedgerEntryModel,
    LedgerMasterModel,
    StockItemModel,
    VoucherModel,
)
from app.models.business import Business
from app.services.operations_models import (
    CashFlowAnalysisResult,
    ExistingDebtResult,
    ExpenseAnalysisResult,
    ExpenseCategoryItem,
    MonthlyCashFlowPoint,
    MonthlyDebtServicePoint,
    MonthlyExpensePoint,
    ProfitEstimateResult,
)
from app.services.revenue_service import get_revenue_overview

TWO_DP = Decimal("0.01")
HUNDRED = Decimal("100")


def _q2(value: Decimal) -> Decimal:
    return value.quantize(TWO_DP, rounding=ROUND_HALF_UP)


def _month_key(d: date) -> str:
    return f"{d.year:04d}-{d.month:02d}"


def _date_filters(
    business_id: int,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    as_of: Optional[date] = None,
) -> list:
    filters = [
        VoucherModel.business_id == business_id,
        VoucherModel.voucher_date.is_not(None),
    ]
    if from_date is not None:
        filters.append(VoucherModel.voucher_date >= from_date)
    end_d = min(d for d in (to_date, as_of) if d is not None) if (to_date or as_of) else None
    if end_d is not None:
        filters.append(VoucherModel.voucher_date <= end_d)
    return filters


def analyze_expenses_and_purchases(
    session: Session,
    business_id: int,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    as_of: Optional[date] = None,
) -> ExpenseAnalysisResult:
    """Compute operating expenses (excl. GST/loan/supplier payments), purchases, and payables."""
    business = session.get(Business, business_id)
    if business is None:
        raise ValueError(f"Business id={business_id} not found.")

    v_filters = _date_filters(business_id, from_date, to_date, as_of)

    exp_rows = session.execute(
        select(
            LedgerMasterModel.id,
            LedgerMasterModel.name,
            LedgerMasterModel.ledger_role,
            VoucherModel.voucher_date,
            LedgerEntryModel.amount,
        )
        .join(LedgerEntryModel, LedgerMasterModel.id == LedgerEntryModel.ledger_id)
        .join(VoucherModel, LedgerEntryModel.voucher_id == VoucherModel.id)
        .where(
            *v_filters,
            LedgerMasterModel.ledger_role.in_(
                ["direct_expense", "indirect_expense", "loan_interest"]
            ),
        )
    ).all()

    cat_totals: dict[tuple[int, str, str], Decimal] = defaultdict(lambda: Decimal("0.00"))
    monthly_opex: dict[str, Decimal] = defaultdict(lambda: Decimal("0.00"))
    monthly_int: dict[str, Decimal] = defaultdict(lambda: Decimal("0.00"))
    total_interest = Decimal("0.00")

    for lid, lname, role, vdate, amt in exp_rows:
        # Expenses are debits (negative in Tally XML); negate for positive expense magnitude
        exp_amt = -Decimal(amt or 0)
        m_key = _month_key(vdate)
        if role == "loan_interest":
            total_interest += exp_amt
            monthly_int[m_key] += exp_amt
        else:
            cat_totals[(lid, lname, role)] += exp_amt
            monthly_opex[m_key] += exp_amt

    total_opex = _q2(sum(cat_totals.values(), Decimal("0.00")))
    total_interest = _q2(total_interest)

    categories: list[ExpenseCategoryItem] = []
    for (lid, lname, role), amt in cat_totals.items():
        amt_q = _q2(amt)
        share = (
            _q2((amt_q / total_opex) * HUNDRED)
            if total_opex > Decimal("0")
            else None
        )
        categories.append(
            ExpenseCategoryItem(
                ledger_id=lid,
                category=lname,
                ledger_role=role,
                amount=amt_q,
                share_percent=share,
            )
        )
    categories.sort(key=lambda c: (-c.amount, c.category))

    all_months = sorted(set(monthly_opex.keys()) | set(monthly_int.keys()))
    monthly_expenses = [
        MonthlyExpensePoint(
            month=m,
            operating_expenses=_q2(monthly_opex[m]),
            loan_interest=_q2(monthly_int[m]),
        )
        for m in all_months
    ]

    # Purchases excluding recoverable GST
    purchases_raw = session.scalar(
        select(func.coalesce(func.sum(VoucherModel.taxable_amount), 0)).where(
            *v_filters,
            VoucherModel.voucher_type == "Purchase",
        )
    )
    total_purchases = _q2(-Decimal(purchases_raw or 0))

    # Supplier outstanding balances (opening + net movements; positive = credit/payable)
    supplier_ledgers = session.scalars(
        select(LedgerMasterModel).where(
            LedgerMasterModel.business_id == business_id,
            LedgerMasterModel.ledger_role == "supplier",
        )
    ).all()
    supplier_ids = [s.id for s in supplier_ledgers]
    supplier_moves = dict(
        session.execute(
            select(
                LedgerEntryModel.ledger_id,
                func.coalesce(func.sum(LedgerEntryModel.amount), 0),
            )
            .join(VoucherModel, LedgerEntryModel.voucher_id == VoucherModel.id)
            .where(*v_filters, LedgerEntryModel.ledger_id.in_(supplier_ids))
            .group_by(LedgerEntryModel.ledger_id)
        ).all()
    ) if supplier_ids else {}

    total_payables = _q2(
        sum(
            (
                Decimal(s.opening_balance or 0) + Decimal(supplier_moves.get(s.id, 0))
                for s in supplier_ledgers
            ),
            Decimal("0.00"),
        )
    )

    return ExpenseAnalysisResult(
        business_id=business_id,
        business_name=business.name,
        period_start=from_date or business.period_start,
        period_end=as_of or to_date or business.period_end,
        total_operating_expenses=total_opex,
        total_loan_interest_expense=total_interest,
        total_purchases_excl_gst=total_purchases,
        total_supplier_payables=total_payables,
        categories=categories,
        monthly_expenses=monthly_expenses,
        assumptions=[
            "Operating expenses include Direct Expenses and Indirect Expenses excluding Loan Interest, GST, and supplier/loan principal payments.",
            "Purchases exclude recoverable Input CGST/SGST.",
        ],
        sources=["Payment & Purchase vouchers in MySQL"],
    )


def analyze_cash_flow(
    session: Session,
    business_id: int,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    as_of: Optional[date] = None,
) -> CashFlowAnalysisResult:
    """Compute bank & cash opening/closing reconciliation and monthly cash inflows/outflows."""
    business = session.get(Business, business_id)
    if business is None:
        raise ValueError(f"Business id={business_id} not found.")

    cb_ledgers = session.scalars(
        select(LedgerMasterModel).where(
            LedgerMasterModel.business_id == business_id,
            LedgerMasterModel.ledger_role.in_(["bank", "cash"]),
        )
    ).all()
    bank_ids = {l.id for l in cb_ledgers if l.ledger_role == "bank"}
    cash_ids = {l.id for l in cb_ledgers if l.ledger_role == "cash"}
    all_cb_ids = bank_ids | cash_ids

    # In Tally, asset opening balances are negative (debit); negate for positive cash asset
    opening_bank = _q2(
        sum((-Decimal(l.opening_balance or 0) for l in cb_ledgers if l.id in bank_ids), Decimal("0.00"))
    )
    opening_cash = _q2(
        sum((-Decimal(l.opening_balance or 0) for l in cb_ledgers if l.id in cash_ids), Decimal("0.00"))
    )
    opening_total = _q2(opening_bank + opening_cash)

    v_filters = _date_filters(business_id, from_date, to_date, as_of)
    cb_entries = session.execute(
        select(
            VoucherModel.id,
            VoucherModel.voucher_date,
            LedgerEntryModel.ledger_id,
            LedgerEntryModel.amount,
        )
        .join(VoucherModel, LedgerEntryModel.voucher_id == VoucherModel.id)
        .where(*v_filters, LedgerEntryModel.ledger_id.in_(all_cb_ids))
        .order_by(VoucherModel.voucher_date.asc(), VoucherModel.id.asc())
    ).all()

    # Group by voucher_id to detect internal cash<->bank contra transfers
    by_voucher: dict[int, list[tuple[date, int, Decimal]]] = defaultdict(list)
    for vid, vdate, lid, amt in cb_entries:
        # Negate Tally sign: negative (debit) = cash inflow (+); positive (credit) = cash outflow (-)
        by_voucher[vid].append((vdate, lid, -Decimal(amt or 0)))

    monthly_in: dict[str, Decimal] = defaultdict(lambda: Decimal("0.00"))
    monthly_out: dict[str, Decimal] = defaultdict(lambda: Decimal("0.00"))
    bank_move = Decimal("0.00")
    cash_move = Decimal("0.00")

    for vid, legs in by_voucher.items():
        net_voucher_cb = sum((a for _, _, a in legs), Decimal("0.00"))
        for vdate, lid, a in legs:
            if lid in bank_ids:
                bank_move += a
            else:
                cash_move += a
        # Exclude pure internal transfers where net cash+bank impact is zero
        if net_voucher_cb == Decimal("0.00"):
            continue
        m_key = _month_key(legs[0][0])
        if net_voucher_cb > Decimal("0.00"):
            monthly_in[m_key] += net_voucher_cb
        else:
            monthly_out[m_key] += -net_voucher_cb

    all_months = sorted(set(monthly_in.keys()) | set(monthly_out.keys()))
    monthly_cf: list[MonthlyCashFlowPoint] = []
    for m in all_months:
        inflow = _q2(monthly_in[m])
        outflow = _q2(monthly_out[m])
        monthly_cf.append(
            MonthlyCashFlowPoint(
                month=m,
                inflow=inflow,
                outflow=outflow,
                net_cash_flow=_q2(inflow - outflow),
            )
        )

    total_inflow = _q2(sum((m.inflow for m in monthly_cf), Decimal("0.00")))
    total_outflow = _q2(sum((m.outflow for m in monthly_cf), Decimal("0.00")))
    net_movement = _q2(total_inflow - total_outflow)
    closing_bank = _q2(opening_bank + bank_move)
    closing_cash = _q2(opening_cash + cash_move)
    closing_total = _q2(closing_bank + closing_cash)
    delta = _q2((opening_total + net_movement) - closing_total)

    # Financing cash outflow (loan principal + interest) to estimate operating cash flow
    debt = analyze_existing_debt(session, business_id, from_date, to_date, as_of)
    financing_outflow = _q2(debt.principal_repaid + debt.interest_paid)
    op_cf_estimate = _q2(net_movement + financing_outflow)

    return CashFlowAnalysisResult(
        business_id=business_id,
        business_name=business.name,
        period_start=from_date or business.period_start,
        period_end=as_of or to_date or business.period_end,
        opening_bank_balance=opening_bank,
        opening_cash_balance=opening_cash,
        opening_total_cash_and_bank=opening_total,
        total_inflow=total_inflow,
        total_outflow=total_outflow,
        net_cash_movement=net_movement,
        closing_bank_balance=closing_bank,
        closing_cash_balance=closing_cash,
        closing_total_cash_and_bank=closing_total,
        reconciles_opening_plus_movement=(delta == Decimal("0.00")),
        reconciliation_delta=delta,
        operating_cash_flow_estimate=op_cf_estimate,
        monthly_cash_flow=monthly_cf,
        assumptions=[
            "Internal transfers between Bank and Cash (net zero across cash+bank) are excluded from inflows/outflows.",
            "Operating cash flow estimate = Net Cash Movement + Financing Debt Service (principal + interest) since no capex/equity cash flows were present.",
        ],
        sources=["Receipt & Payment vouchers affecting Bank Accounts and Cash-in-Hand"],
    )


def estimate_profit_and_cogs(
    session: Session,
    business_id: int,
) -> ProfitEstimateResult:
    """Estimate COGS, Gross Profit, and Operating Profit with explicit limitations."""
    business = session.get(Business, business_id)
    if business is None:
        raise ValueError(f"Business id={business_id} not found.")

    rev = get_revenue_overview(session, business_id)
    exp = analyze_expenses_and_purchases(session, business_id)

    stock_rows = session.scalars(
        select(StockItemModel).where(StockItemModel.business_id == business_id)
    ).all()
    has_inv = bool(stock_rows) and all(
        s.opening_value is not None and s.closing_value is not None for s in stock_rows
    )

    direct_exp = _q2(
        sum(
            (c.amount for c in exp.categories if c.ledger_role == "direct_expense"),
            Decimal("0.00"),
        )
    )
    indirect_exp = _q2(
        sum(
            (c.amount for c in exp.categories if c.ledger_role == "indirect_expense"),
            Decimal("0.00"),
        )
    )

    if not has_inv:
        return ProfitEstimateResult(
            business_id=business_id,
            business_name=business.name,
            period_start=business.period_start,
            period_end=business.period_end,
            status="insufficient_data",
            revenue_excl_gst=rev.total_revenue_excl_gst,
            purchases_excl_gst=exp.total_purchases_excl_gst,
            direct_expenses=direct_exp,
            indirect_operating_expenses=indirect_exp,
            loan_interest_expense=exp.total_loan_interest_expense,
            limitations=[
                "Opening and/or closing inventory values are missing; COGS and Gross Profit cannot be reliably estimated."
            ],
            sources=["Sales, Purchase, Direct/Indirect Expense ledgers"],
        )

    # Stock values are negative (debit/asset) in Tally XML; negate for positive asset values
    opening_inv = _q2(sum((-Decimal(s.opening_value or 0) for s in stock_rows), Decimal("0.00")))
    closing_inv = _q2(sum((-Decimal(s.closing_value or 0) for s in stock_rows), Decimal("0.00")))

    est_cogs = _q2(opening_inv + exp.total_purchases_excl_gst + direct_exp - closing_inv)
    est_gp = _q2(rev.total_revenue_excl_gst - est_cogs)
    est_gm_pct = (
        _q2((est_gp / rev.total_revenue_excl_gst) * HUNDRED)
        if rev.total_revenue_excl_gst > Decimal("0")
        else None
    )
    est_op_profit = _q2(est_gp - indirect_exp)

    return ProfitEstimateResult(
        business_id=business_id,
        business_name=business.name,
        period_start=business.period_start,
        period_end=business.period_end,
        status="estimated",
        revenue_excl_gst=rev.total_revenue_excl_gst,
        opening_inventory_value=opening_inv,
        closing_inventory_value=closing_inv,
        purchases_excl_gst=exp.total_purchases_excl_gst,
        direct_expenses=direct_exp,
        estimated_cogs=est_cogs,
        estimated_gross_profit=est_gp,
        estimated_gross_margin_percent=est_gm_pct,
        indirect_operating_expenses=indirect_exp,
        estimated_operating_profit_ebitda_proxy=est_op_profit,
        loan_interest_expense=exp.total_loan_interest_expense,
        limitations=[
            "Estimated COGS = Opening Inventory + Purchases (excl. GST) + Direct Expenses - Closing Inventory.",
            "Operating Profit is an EBITDA proxy: Tally XML does not include depreciation, amortization, or income tax provisions.",
        ],
        sources=["Sales, Purchase, StockItem opening/closing values, Direct & Indirect Expenses"],
    )


def analyze_existing_debt(
    session: Session,
    business_id: int,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    as_of: Optional[date] = None,
) -> ExistingDebtResult:
    """Compute existing loan opening principal, repayments, interest, and remaining balance."""
    business = session.get(Business, business_id)
    if business is None:
        raise ValueError(f"Business id={business_id} not found.")

    loan_ledgers = session.scalars(
        select(LedgerMasterModel).where(
            LedgerMasterModel.business_id == business_id,
            LedgerMasterModel.ledger_role == "loan_liability",
        )
    ).all()
    opening_principal = _q2(
        sum((Decimal(l.opening_balance or 0) for l in loan_ledgers), Decimal("0.00"))
    )
    loan_name = loan_ledgers[0].name if loan_ledgers else None
    loan_ids = {l.id for l in loan_ledgers}

    v_filters = _date_filters(business_id, from_date, to_date, as_of)

    loan_entries = session.execute(
        select(VoucherModel.voucher_date, LedgerEntryModel.amount)
        .join(VoucherModel, LedgerEntryModel.voucher_id == VoucherModel.id)
        .where(*v_filters, LedgerEntryModel.ledger_id.in_(loan_ids))
    ).all() if loan_ids else []

    monthly_prin: dict[str, Decimal] = defaultdict(lambda: Decimal("0.00"))
    disbursements = Decimal("0.00")
    principal_repaid = Decimal("0.00")

    for vdate, amt in loan_entries:
        val = Decimal(amt or 0)
        m_key = _month_key(vdate)
        if val > Decimal("0"):
            disbursements += val
        elif val < Decimal("0"):
            repaid = -val
            principal_repaid += repaid
            monthly_prin[m_key] += repaid

    int_entries = session.execute(
        select(VoucherModel.voucher_date, LedgerEntryModel.amount)
        .join(VoucherModel, LedgerEntryModel.voucher_id == VoucherModel.id)
        .join(LedgerMasterModel, LedgerEntryModel.ledger_id == LedgerMasterModel.id)
        .where(*v_filters, LedgerMasterModel.ledger_role == "loan_interest")
    ).all()

    monthly_int: dict[str, Decimal] = defaultdict(lambda: Decimal("0.00"))
    interest_paid = Decimal("0.00")
    for vdate, amt in int_entries:
        val = -Decimal(amt or 0)
        interest_paid += val
        monthly_int[_month_key(vdate)] += val

    disbursements = _q2(disbursements)
    principal_repaid = _q2(principal_repaid)
    interest_paid = _q2(interest_paid)
    remaining_principal = _q2(opening_principal + disbursements - principal_repaid)

    all_months = sorted(set(monthly_prin.keys()) | set(monthly_int.keys()))
    monthly_ds = [
        MonthlyDebtServicePoint(
            month=m,
            principal_repaid=_q2(monthly_prin[m]),
            interest_paid=_q2(monthly_int[m]),
            total_debt_service=_q2(monthly_prin[m] + monthly_int[m]),
        )
        for m in all_months
    ]
    avg_ds = (
        _q2(
            sum((m.total_debt_service for m in monthly_ds), Decimal("0.00"))
            / Decimal(len(monthly_ds))
        )
        if monthly_ds
        else None
    )

    return ExistingDebtResult(
        business_id=business_id,
        business_name=business.name,
        period_start=from_date or business.period_start,
        period_end=as_of or to_date or business.period_end,
        loan_ledger_name=loan_name,
        opening_principal=opening_principal,
        new_disbursements=disbursements,
        principal_repaid=principal_repaid,
        interest_paid=interest_paid,
        remaining_principal=remaining_principal,
        reconciles_principal_rollforward=(
            opening_principal + disbursements - principal_repaid == remaining_principal
        ),
        average_monthly_debt_service=avg_ds,
        monthly_debt_service=monthly_ds,
        assumptions=[
            "Historical debt service reflects observed Payment vouchers; it is not assumed to be a confirmed future repayment schedule."
        ],
        sources=["Term Loan - Sahyadri Co-op Bank & Interest on Term Loan ledgers"],
    )
