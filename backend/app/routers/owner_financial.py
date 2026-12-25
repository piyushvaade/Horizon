"""Owner dashboard REST APIs (A03–A11) reusing authoritative financial services."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.schemas.common import ApiSuccessResponse, ResponseMetadata
from app.schemas.financial import (
    CashFlowData,
    CustomerContributionSchema,
    ExistingLoansData,
    ExpenseCategorySchema,
    ExpensesData,
    LoanAssessmentData,
    LoanAssessmentRequest,
    MonthlyCashFlowSchema,
    MonthlySalesData,
    MonthlySalesPointSchema,
    OverviewData,
    PayablesData,
    ProductContributionSchema,
    ReceivableCustomerSchema,
    ReceivablesData,
    SalesDeclineData,
    SalesDeclineMonthSchema,
)
from app.security.auth_service import (
    AuthenticatedActor,
    get_current_actor,
    require_owner,
)
from app.security.permissions import get_lender_permissions, require_category
from app.services.credit_service import assess_loan_affordability
from app.services.operations_service import (
    analyze_cash_flow,
    analyze_existing_debt,
    analyze_expenses_and_purchases,
)
from app.services.receivables_service import analyze_customer_receivables
from app.services.revenue_service import (
    analyze_june_july_sales_decline,
    get_revenue_overview,
)

router = APIRouter(prefix="/api", tags=["Owner Financial Dashboard"])


def _meta(
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    as_of: Optional[date] = None,
) -> ResponseMetadata:
    return ResponseMetadata(
        period_start=(from_date or date(2025, 12, 1)).isoformat(),
        period_end=(as_of or to_date or date(2026, 11, 29)).isoformat(),
        source="mysql",
    )


@router.get("/overview", response_model=ApiSuccessResponse[OverviewData])
def get_overview(
    from_date: Optional[date] = Query(default=None),
    to_date: Optional[date] = Query(default=None),
    as_of: Optional[date] = Query(default=None),
    actor: AuthenticatedActor = Depends(require_owner),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[OverviewData]:
    """A03 — Owner business overview (all values in INR, rounded to 2 decimal places)."""
    rev = get_revenue_overview(db, actor.business_id, from_date, to_date, as_of)
    exp = analyze_expenses_and_purchases(db, actor.business_id, from_date, to_date, as_of)
    rec = analyze_customer_receivables(db, actor.business_id, as_of=as_of)
    cf = analyze_cash_flow(db, actor.business_id, from_date, to_date, as_of)
    debt = analyze_existing_debt(db, actor.business_id, from_date, to_date, as_of)

    return ApiSuccessResponse(
        data=OverviewData(
            business_name=actor.business_name,
            total_revenue=float(rev.total_revenue_excl_gst),
            operating_expenses=float(exp.total_operating_expenses),
            total_receivables=float(rec.total_ledger_receivables),
            total_payables=float(exp.total_supplier_payables),
            cash_balance=float(cf.closing_total_cash_and_bank),
            existing_debt=float(debt.remaining_principal),
        ),
        metadata=_meta(from_date, to_date, as_of),
    )


@router.get("/monthly-sales", response_model=ApiSuccessResponse[MonthlySalesData])
def get_monthly_sales(
    from_date: Optional[date] = Query(default=None),
    to_date: Optional[date] = Query(default=None),
    as_of: Optional[date] = Query(default=None),
    actor: AuthenticatedActor = Depends(require_owner),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[MonthlySalesData]:
    """A04 — Monthly sales revenue (excl. GST) and MoM growth."""
    rev = get_revenue_overview(db, actor.business_id, from_date, to_date, as_of)
    return ApiSuccessResponse(
        data=MonthlySalesData(
            monthly_sales=[
                MonthlySalesPointSchema(
                    month=m.month,
                    revenue=float(m.revenue_excl_gst),
                    growth_percent=(
                        float(m.growth_percent) if m.growth_percent is not None else None
                    ),
                )
                for m in rev.monthly_sales
            ]
        ),
        metadata=_meta(from_date, to_date, as_of),
    )


@router.get("/sales-decline", response_model=ApiSuccessResponse[SalesDeclineData])
def get_sales_decline(
    from_month: str = Query(default="2026-05", pattern=r"^\d{4}-\d{2}$"),
    to_month: str = Query(default="2026-07", pattern=r"^\d{4}-\d{2}$"),
    actor: AuthenticatedActor = Depends(require_owner),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[SalesDeclineData]:
    """A05 — June and July sales decline diagnostics."""
    if from_month > to_month:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="from_month must be less than or equal to to_month.",
        )
    decline = analyze_june_july_sales_decline(db, actor.business_id)
    return ApiSuccessResponse(
        data=SalesDeclineData(
            monthly_comparison=[
                SalesDeclineMonthSchema(
                    month=m.month,
                    revenue=float(m.revenue_excl_gst),
                    previous_month_revenue=(
                        float(m.previous_month_revenue)
                        if m.previous_month_revenue is not None
                        else None
                    ),
                    change_amount=(
                        float(m.change_amount) if m.change_amount is not None else None
                    ),
                    change_percent=(
                        float(m.change_percent) if m.change_percent is not None else None
                    ),
                )
                for m in decline.monthly_comparison
            ],
            customer_contributions=[
                CustomerContributionSchema(
                    customer_id=str(c.ledger_id),
                    customer_name=c.customer_name,
                    earlier_period_revenue=float(c.may_revenue),
                    recent_period_revenue=float(c.recent_avg_jun_jul),
                    variance_amount=float(c.variance_vs_may_amount),
                    variance_percent=(
                        float(c.variance_vs_may_percent)
                        if c.variance_vs_may_percent is not None
                        else None
                    ),
                )
                for c in decline.customer_contributions
            ],
            product_contributions=[
                ProductContributionSchema(
                    product_category=p.product_name,
                    earlier_period_revenue=float(p.may_revenue),
                    recent_period_revenue=float(p.recent_avg_jun_jul),
                    variance_amount=float(p.variance_vs_may_amount),
                    variance_percent=(
                        float(p.variance_vs_may_percent)
                        if p.variance_vs_may_percent is not None
                        else None
                    ),
                )
                for p in decline.product_contributions
            ],
            findings=decline.observed_evidence,
            missing_evidence=decline.missing_evidence,
            sources=decline.metadata.sample_sources,
        ),
        metadata=_meta(),
    )


@router.get("/expenses", response_model=ApiSuccessResponse[ExpensesData])
def get_expenses(
    from_date: Optional[date] = Query(default=None),
    to_date: Optional[date] = Query(default=None),
    as_of: Optional[date] = Query(default=None),
    actor: AuthenticatedActor = Depends(require_owner),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[ExpensesData]:
    """A06 — Operating expenses breakdown (excl. GST, loan principal, and interest)."""
    exp = analyze_expenses_and_purchases(db, actor.business_id, from_date, to_date, as_of)
    return ApiSuccessResponse(
        data=ExpensesData(
            total_operating_expenses=float(exp.total_operating_expenses),
            categories=[
                ExpenseCategorySchema(
                    category=c.category,
                    amount=float(c.amount),
                    share_percent=(
                        float(c.share_percent) if c.share_percent is not None else None
                    ),
                )
                for c in exp.categories
            ],
        ),
        metadata=_meta(from_date, to_date, as_of),
    )


@router.get("/receivables", response_model=ApiSuccessResponse[ReceivablesData])
def get_receivables(
    as_of: Optional[date] = Query(default=None),
    actor: AuthenticatedActor = Depends(require_owner),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[ReceivablesData]:
    """A07 — Customer receivables and collection priority."""
    rec = analyze_customer_receivables(db, actor.business_id, as_of=as_of)
    return ApiSuccessResponse(
        data=ReceivablesData(
            total_receivables=float(rec.total_ledger_receivables),
            oldest_unpaid_invoice_days=rec.oldest_unpaid_invoice_age_days,
            customers=[
                ReceivableCustomerSchema(
                    customer_id=str(c.customer_ledger_id),
                    customer_name=c.customer_name,
                    outstanding_amount=float(c.net_ledger_receivable),
                    oldest_invoice_days=c.oldest_unpaid_invoice_age_days,
                    average_payment_days=(
                        float(c.average_payment_days)
                        if c.average_payment_days is not None
                        else None
                    ),
                    collection_priority=c.collection_priority.value,  # type: ignore[arg-type]
                    priority_reason=c.priority_reason,
                )
                for c in rec.customers
            ],
        ),
        metadata=_meta(as_of=as_of),
    )


@router.get("/payables", response_model=ApiSuccessResponse[PayablesData])
def get_payables(
    from_date: Optional[date] = Query(default=None),
    to_date: Optional[date] = Query(default=None),
    as_of: Optional[date] = Query(default=None),
    actor: AuthenticatedActor = Depends(require_owner),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[PayablesData]:
    """A08 — Supplier payables summary."""
    exp = analyze_expenses_and_purchases(db, actor.business_id, from_date, to_date, as_of)
    return ApiSuccessResponse(
        data=PayablesData(
            total_payables=float(exp.total_supplier_payables),
            suppliers=[],
        ),
        metadata=_meta(from_date, to_date, as_of),
    )


@router.get("/cash-flow", response_model=ApiSuccessResponse[CashFlowData])
def get_cash_flow(
    from_date: Optional[date] = Query(default=None),
    to_date: Optional[date] = Query(default=None),
    as_of: Optional[date] = Query(default=None),
    actor: AuthenticatedActor = Depends(require_owner),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[CashFlowData]:
    """A09 — Monthly bank & cash inflows, outflows, and balance reconciliation."""
    cf = analyze_cash_flow(db, actor.business_id, from_date, to_date, as_of)
    return ApiSuccessResponse(
        data=CashFlowData(
            opening_balance=float(cf.opening_total_cash_and_bank),
            closing_balance=float(cf.closing_total_cash_and_bank),
            total_inflow=float(cf.total_inflow),
            total_outflow=float(cf.total_outflow),
            monthly_cash_flow=[
                MonthlyCashFlowSchema(
                    month=m.month,
                    inflow=float(m.inflow),
                    outflow=float(m.outflow),
                    net_cash_flow=float(m.net_cash_flow),
                )
                for m in cf.monthly_cash_flow
            ],
        ),
        metadata=_meta(from_date, to_date, as_of),
    )


@router.get("/existing-loans", response_model=ApiSuccessResponse[ExistingLoansData])
def get_existing_loans(
    from_date: Optional[date] = Query(default=None),
    to_date: Optional[date] = Query(default=None),
    as_of: Optional[date] = Query(default=None),
    actor: AuthenticatedActor = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[ExistingLoansData]:
    """A10 — Existing term loan opening balance, repayments, and remaining principal."""
    require_category(actor, get_lender_permissions(db, actor.business_id), "existing_debt")
    debt = analyze_existing_debt(db, actor.business_id, from_date, to_date, as_of)
    return ApiSuccessResponse(
        data=ExistingLoansData(
            total_existing_debt=float(debt.remaining_principal),
            opening_balance=float(debt.opening_principal),
            principal_repaid=float(debt.principal_repaid),
            interest_paid=float(debt.interest_paid),
            remaining_balance=float(debt.remaining_principal),
            average_monthly_debt_service=(
                float(debt.average_monthly_debt_service)
                if debt.average_monthly_debt_service is not None
                else None
            ),
        ),
        metadata=_meta(from_date, to_date, as_of),
    )


@router.post("/loan-assessment", response_model=ApiSuccessResponse[LoanAssessmentData])
def post_loan_assessment(
    payload: LoanAssessmentRequest,
    actor: AuthenticatedActor = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[LoanAssessmentData]:
    """A11 — Proposed loan EMI, DSCR, and affordability assessment."""
    require_category(
        actor, get_lender_permissions(db, actor.business_id), "cash_flow_summary"
    )
    res = assess_loan_affordability(
        db,
        actor.business_id,
        loan_amount=Decimal(str(payload.loan_amount)),
        annual_interest_rate_percent=Decimal(str(payload.annual_interest_rate)),
        tenure_months=payload.tenure_months,
    )
    return ApiSuccessResponse(
        data=LoanAssessmentData(
            loan_amount=float(res.loan_amount),
            annual_interest_rate=float(res.annual_interest_rate_percent),
            tenure_months=res.tenure_months,
            new_monthly_emi=float(res.new_monthly_emi),
            existing_monthly_debt_service=float(res.existing_monthly_debt_service),
            combined_monthly_debt_service=float(res.combined_monthly_debt_service),
            estimated_monthly_cash_available=(
                float(res.estimated_monthly_cash_available)
                if res.estimated_monthly_cash_available is not None
                else None
            ),
            estimated_cash_after_debt_service=(
                float(res.estimated_cash_after_debt_service)
                if res.estimated_cash_after_debt_service is not None
                else None
            ),
            estimated_dscr=(
                float(res.estimated_dscr) if res.estimated_dscr is not None else None
            ),
            assessment=res.assessment.value,  # type: ignore[arg-type]
            reasons=res.reasons,
            assumptions=res.assumptions,
            sources=res.sources,
        ),
        metadata=_meta(),
    )
