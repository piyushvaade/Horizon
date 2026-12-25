"""Lender dashboard REST APIs (A12–A16) enforcing central authorization."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.models.business import Business
from app.schemas.common import ApiSuccessResponse, ResponseMetadata
from app.schemas.financial import (
    AgeingBucketSchema,
    CreditAssessmentData,
    CreditSupportingMetricsSchema,
    CustomerConcentrationData,
    CustomerConcentrationItemSchema,
    LenderCreditOverviewData,
    MonthlySalesPointSchema,
    ReceivablesAgeingData,
    RevenueMonthSummarySchema,
    RevenueStabilityData,
)
from app.security.auth_service import AuthenticatedActor, require_lender
from app.security.permissions import (
    anonymize_customer_name,
    get_lender_permissions,
    require_category,
    sanitize_sources,
)
from app.services.credit_service import (
    assess_creditworthiness,
    assess_loan_affordability,
)
from app.services.operations_service import analyze_existing_debt
from app.services.receivables_service import (
    analyze_customer_receivables,
    get_customer_concentration,
)
from app.services.revenue_service import get_revenue_overview

router = APIRouter(prefix="/api", tags=["Lender Financial Dashboard"])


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


@router.get(
    "/lender/credit-overview",
    response_model=ApiSuccessResponse[LenderCreditOverviewData],
)
def get_lender_credit_overview(
    from_date: Optional[date] = Query(default=None),
    to_date: Optional[date] = Query(default=None),
    as_of: Optional[date] = Query(default=None),
    actor: AuthenticatedActor = Depends(require_lender),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[LenderCreditOverviewData]:
    """A12 — Lender credit overview omitting any unshared metrics."""
    business = db.get(Business, actor.business_id)
    perms = get_lender_permissions(db, actor.business_id)

    restricted: list[str] = []
    missing_info: list[str] = []

    annual_rev: Optional[float] = None
    if perms.get("revenue_summary", False):
        annual_rev = float(
            get_revenue_overview(
                db, actor.business_id, from_date, to_date, as_of
            ).total_revenue_excl_gst
        )
    else:
        restricted.append("annual_revenue")
        missing_info.append("Owner has not shared revenue_summary.")

    total_rec: Optional[float] = None
    if perms.get("receivables_summary", False):
        total_rec = float(
            analyze_customer_receivables(
                db, actor.business_id, as_of=as_of
            ).total_ledger_receivables
        )
    else:
        restricted.append("total_receivables")
        missing_info.append("Owner has not shared receivables_summary.")

    existing_debt: Optional[float] = None
    if perms.get("existing_debt", False):
        existing_debt = float(
            analyze_existing_debt(
                db, actor.business_id, from_date, to_date, as_of
            ).remaining_principal
        )
    else:
        restricted.append("existing_debt")
        missing_info.append("Owner has not shared existing_debt.")

    est_dscr: Optional[float] = None
    if perms.get("cash_flow_summary", False) and perms.get("existing_debt", False):
        afford = assess_loan_affordability(db, actor.business_id)
        if afford.estimated_dscr is not None:
            est_dscr = float(afford.estimated_dscr)
    else:
        restricted.append("estimated_dscr")
        if not perms.get("cash_flow_summary", False):
            missing_info.append("Owner has not shared cash_flow_summary.")

    return ApiSuccessResponse(
        data=LenderCreditOverviewData(
            business_name=actor.business_name,
            requested_loan_amount=float(
                business.requested_loan_amount if business and business.requested_loan_amount else 4500000
            ),
            loan_purpose=(
                business.loan_purpose if business and business.loan_purpose else "New moulding machine"
            ),
            annual_revenue=annual_rev,
            total_receivables=total_rec,
            existing_debt=existing_debt,
            estimated_dscr=est_dscr,
            restricted_fields=restricted,
            missing_information=missing_info,
        ),
        metadata=_meta(from_date, to_date, as_of),
    )


@router.get(
    "/revenue-stability",
    response_model=ApiSuccessResponse[RevenueStabilityData],
)
def get_revenue_stability(
    from_date: Optional[date] = Query(default=None),
    to_date: Optional[date] = Query(default=None),
    as_of: Optional[date] = Query(default=None),
    actor: AuthenticatedActor = Depends(require_lender),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[RevenueStabilityData]:
    """A13 — Lender revenue stability (requires revenue_summary)."""
    perms = get_lender_permissions(db, actor.business_id)
    require_category(actor, perms, "revenue_summary")

    rev = get_revenue_overview(db, actor.business_id, from_date, to_date, as_of)
    findings = [
        f"Average monthly revenue (excl. GST): INR {rev.average_monthly_revenue:,.2f}.",
        f"Revenue volatility (CV): {rev.revenue_volatility_percent}%.",
    ]
    return ApiSuccessResponse(
        data=RevenueStabilityData(
            average_monthly_revenue=(
                float(rev.average_monthly_revenue)
                if rev.average_monthly_revenue is not None
                else None
            ),
            highest_revenue_month=(
                RevenueMonthSummarySchema(
                    month=rev.highest_revenue_month.month,
                    revenue=float(rev.highest_revenue_month.revenue_excl_gst),
                )
                if rev.highest_revenue_month
                else None
            ),
            lowest_revenue_month=(
                RevenueMonthSummarySchema(
                    month=rev.lowest_revenue_month.month,
                    revenue=float(rev.lowest_revenue_month.revenue_excl_gst),
                )
                if rev.lowest_revenue_month
                else None
            ),
            revenue_volatility_percent=(
                float(rev.revenue_volatility_percent)
                if rev.revenue_volatility_percent is not None
                else None
            ),
            monthly_sales=[
                MonthlySalesPointSchema(
                    month=m.month,
                    revenue=float(m.revenue_excl_gst),
                    growth_percent=(
                        float(m.growth_percent) if m.growth_percent is not None else None
                    ),
                )
                for m in rev.monthly_sales
            ],
            findings=findings,
            restricted_fields=[],
        ),
        metadata=_meta(from_date, to_date, as_of),
    )


@router.get(
    "/customer-concentration",
    response_model=ApiSuccessResponse[CustomerConcentrationData],
)
def get_lender_customer_concentration(
    top_n: int = Query(default=3, ge=1, le=50),
    from_date: Optional[date] = Query(default=None),
    to_date: Optional[date] = Query(default=None),
    as_of: Optional[date] = Query(default=None),
    actor: AuthenticatedActor = Depends(require_lender),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[CustomerConcentrationData]:
    """A14 — Customer concentration; anonymizes names unless customer_identities is shared."""
    perms = get_lender_permissions(db, actor.business_id)
    require_category(actor, perms, "customer_concentration")

    conc = get_customer_concentration(
        db, actor.business_id, top_n=top_n, from_date=from_date, to_date=to_date, as_of=as_of
    )
    identities_shared = perms.get("customer_identities", False)
    restricted = [] if identities_shared else ["customer_identities"]

    customers = [
        CustomerConcentrationItemSchema(
            display_name=(
                c.customer_name if identities_shared else anonymize_customer_name(idx)
            ),
            revenue=float(c.revenue_excl_gst),
            revenue_share_percent=(
                float(c.revenue_share_percent)
                if c.revenue_share_percent is not None
                else None
            ),
        )
        for idx, c in enumerate(conc.top_customers)
    ]

    return ApiSuccessResponse(
        data=CustomerConcentrationData(
            top_3_share_percent=(
                float(conc.top_n_share_percent)
                if conc.top_n_share_percent is not None
                else None
            ),
            identities_shared=identities_shared,
            customers=customers,
            restricted_fields=restricted,
        ),
        metadata=_meta(from_date, to_date, as_of),
    )


@router.get(
    "/receivables-ageing",
    response_model=ApiSuccessResponse[ReceivablesAgeingData],
)
def get_lender_receivables_ageing(
    as_of: Optional[date] = Query(default=None),
    actor: AuthenticatedActor = Depends(require_lender),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[ReceivablesAgeingData]:
    """A15 — Receivables ageing & payment behaviour (requires receivables_summary)."""
    perms = get_lender_permissions(db, actor.business_id)
    require_category(actor, perms, "receivables_summary")

    rec = analyze_customer_receivables(db, actor.business_id, as_of=as_of)
    behaviour = [
        f"Weighted average customer payment duration: {rec.average_payment_days} days.",
        f"Outstanding invoices: {rec.outstanding_invoice_count}; oldest unpaid invoice age: {rec.oldest_unpaid_invoice_age_days} days.",
    ]

    return ApiSuccessResponse(
        data=ReceivablesAgeingData(
            total_receivables=float(rec.total_ledger_receivables),
            ageing_buckets=[
                AgeingBucketSchema(
                    bucket=b.bucket,
                    amount=float(b.amount),
                    invoice_count=b.invoice_count,
                    share_percent=(
                        float(b.share_percent) if b.share_percent is not None else None
                    ),
                )
                for b in rec.ageing_buckets
            ],
            average_payment_days=(
                float(rec.average_payment_days)
                if rec.average_payment_days is not None
                else None
            ),
            payment_behaviour=behaviour,
            assumptions=rec.assumptions,
            restricted_fields=[],
        ),
        metadata=_meta(as_of=as_of),
    )


@router.get(
    "/lender/credit-assessment",
    response_model=ApiSuccessResponse[CreditAssessmentData],
)
def get_lender_credit_assessment(
    actor: AuthenticatedActor = Depends(require_lender),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[CreditAssessmentData]:
    """A16 — Lender credit assessment omitting restricted metrics, factors, and sources."""
    business = db.get(Business, actor.business_id)
    perms = get_lender_permissions(db, actor.business_id)

    core_required = ("revenue_summary", "existing_debt", "cash_flow_summary")
    missing_core = [c for c in core_required if not perms.get(c, False)]

    if missing_core:
        return ApiSuccessResponse(
            data=CreditAssessmentData(
                business_name=actor.business_name,
                requested_loan_amount=float(
                    business.requested_loan_amount if business and business.requested_loan_amount else 4500000
                ),
                loan_purpose=(
                    business.loan_purpose if business and business.loan_purpose else "New moulding machine"
                ),
                recommendation="insufficient_information",
                positive_factors=[],
                risk_factors=[],
                supporting_metrics=CreditSupportingMetricsSchema(),
                conditions=[
                    "Owner must share revenue_summary, existing_debt, and cash_flow_summary to complete underwriting."
                ],
                required_documents=[
                    "12 months of verified bank statements",
                    "Moulding machine vendor quotation",
                ],
                assumptions=[
                    "Restricted categories are excluded; no hidden financial values are used."
                ],
                sources=[],
                restricted_fields=missing_core,
                missing_information=[
                    f"Missing owner permission for: {', '.join(missing_core)}."
                ],
            ),
            metadata=_meta(),
        )

    credit = assess_creditworthiness(db, actor.business_id)
    rec_map = {
        "YES": "yes",
        "NO": "no",
        "CONDITIONAL": "yes_with_conditions",
        "INSUFFICIENT_DATA": "insufficient_information",
    }

    restricted_fields: list[str] = []
    top_3_share: Optional[float] = None
    if perms.get("customer_concentration", False):
        top_3_share = (
            float(credit.supporting_metrics.top_3_customer_share_percent)
            if credit.supporting_metrics.top_3_customer_share_percent is not None
            else None
        )
    else:
        restricted_fields.append("top_3_customer_share_percent")

    avg_pay: Optional[float] = None
    overdue_60: Optional[float] = None
    if perms.get("receivables_summary", False):
        avg_pay = (
            float(credit.supporting_metrics.average_payment_days)
            if credit.supporting_metrics.average_payment_days is not None
            else None
        )
        overdue_60 = float(credit.supporting_metrics.overdue_over_60_days_amount)
    else:
        restricted_fields.extend(["average_payment_days", "overdue_over_60_days_amount"])

    return ApiSuccessResponse(
        data=CreditAssessmentData(
            business_name=credit.business_name,
            requested_loan_amount=float(credit.requested_loan_amount),
            loan_purpose=credit.loan_purpose,
            recommendation=rec_map[credit.recommendation.value],  # type: ignore[arg-type]
            positive_factors=credit.financial_strengths,
            risk_factors=credit.key_risks,
            supporting_metrics=CreditSupportingMetricsSchema(
                annual_revenue=float(credit.supporting_metrics.annual_revenue_excl_gst),
                estimated_dscr=(
                    float(credit.supporting_metrics.estimated_dscr)
                    if credit.supporting_metrics.estimated_dscr is not None
                    else None
                ),
                existing_debt=float(credit.supporting_metrics.existing_debt_remaining),
                top_3_customer_share_percent=top_3_share,
                average_payment_days=avg_pay,
                overdue_over_60_days_amount=overdue_60,
            ),
            conditions=credit.suggested_conditions,
            required_documents=credit.missing_information,
            assumptions=credit.assumptions_and_limitations,
            sources=sanitize_sources(credit.source_references, perms),
            restricted_fields=restricted_fields,
            missing_information=credit.missing_information,
        ),
        metadata=_meta(),
    )
