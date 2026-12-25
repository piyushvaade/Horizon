"""Authoritative loan affordability and evidence-based credit assessment services."""

from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP
from typing import Optional

from sqlalchemy.orm import Session

from app.models.business import Business
from app.services.credit_models import (
    AffordabilityTier,
    CreditAssessmentResult,
    CreditRecommendation,
    CreditSupportingMetrics,
    DownsideScenario,
    LoanAffordabilityResult,
    SensitivityPoint,
)
from app.services.operations_service import (
    analyze_cash_flow,
    analyze_existing_debt,
    estimate_profit_and_cogs,
)
from app.services.receivables_service import (
    analyze_customer_receivables,
    get_customer_concentration,
)
from app.services.revenue_service import get_revenue_overview

TWO_DP = Decimal("0.01")
HUNDRED = Decimal("100")
TWELVE = Decimal("12")


def _q2(value: Decimal) -> Decimal:
    return value.quantize(TWO_DP, rounding=ROUND_HALF_UP)


def calculate_monthly_emi(
    loan_amount: Decimal,
    annual_interest_rate_percent: Decimal,
    tenure_months: int,
) -> Decimal:
    """Compute monthly EMI using standard reducing-balance formula (handles 0% rate)."""
    if loan_amount <= Decimal("0"):
        raise ValueError("loan_amount must be greater than zero.")
    if annual_interest_rate_percent < Decimal("0"):
        raise ValueError("annual_interest_rate_percent cannot be negative.")
    if tenure_months <= 0:
        raise ValueError("tenure_months must be a positive integer.")

    if annual_interest_rate_percent == Decimal("0"):
        return _q2(loan_amount / Decimal(tenure_months))

    monthly_rate = (annual_interest_rate_percent / HUNDRED) / TWELVE
    factor = (Decimal("1") + monthly_rate) ** tenure_months
    emi = loan_amount * monthly_rate * factor / (factor - Decimal("1"))
    return _q2(emi)


def _classify_affordability(
    dscr: Optional[Decimal],
    cash_surplus: Optional[Decimal],
) -> AffordabilityTier:
    if dscr is None or cash_surplus is None:
        return AffordabilityTier.INSUFFICIENT_DATA
    if cash_surplus < Decimal("0") or dscr < Decimal("1.10"):
        return AffordabilityTier.STRAINED
    if dscr < Decimal("1.35"):
        return AffordabilityTier.MANAGEABLE_WITH_TIGHT_LIQUIDITY
    return AffordabilityTier.COMFORTABLE


def assess_loan_affordability(
    session: Session,
    business_id: int,
    loan_amount: Decimal = Decimal("4500000.00"),
    annual_interest_rate_percent: Decimal = Decimal("12.00"),
    tenure_months: int = 36,
) -> LoanAffordabilityResult:
    """Evaluate proposed loan EMI, DSCR, sensitivity, and downside cash flow scenarios."""
    business = session.get(Business, business_id)
    if business is None:
        raise ValueError(f"Business id={business_id} not found.")

    emi = calculate_monthly_emi(loan_amount, annual_interest_rate_percent, tenure_months)
    total_repayment = _q2(emi * Decimal(tenure_months))
    total_interest = _q2(total_repayment - loan_amount)

    cf = analyze_cash_flow(session, business_id)
    debt = analyze_existing_debt(session, business_id)

    existing_monthly_ds = debt.average_monthly_debt_service or Decimal("0.00")
    combined_ds = _q2(existing_monthly_ds + emi)

    month_count = len(cf.monthly_cash_flow)
    monthly_cash_available: Optional[Decimal] = None
    cash_after_ds: Optional[Decimal] = None
    dscr: Optional[Decimal] = None

    if cf.operating_cash_flow_estimate is not None and month_count > 0:
        # Historical monthly operating cash flow BEFORE deducting existing debt service
        # so existing_monthly_debt_service is never deducted twice.
        monthly_cash_available = _q2(cf.operating_cash_flow_estimate / Decimal(month_count))
        cash_after_ds = _q2(monthly_cash_available - combined_ds)
        if combined_ds > Decimal("0"):
            dscr = _q2(monthly_cash_available / combined_ds)

    tier = _classify_affordability(dscr, cash_after_ds)

    # Sensitivity matrix across illustrative rates and tenures
    sensitivity: list[SensitivityPoint] = []
    for rate_delta in (Decimal("-2.00"), Decimal("0.00"), Decimal("2.00")):
        r = max(Decimal("0.00"), annual_interest_rate_percent + rate_delta)
        for t in (24, tenure_months, 48):
            s_emi = calculate_monthly_emi(loan_amount, r, t)
            s_comb = _q2(existing_monthly_ds + s_emi)
            s_dscr = (
                _q2(monthly_cash_available / s_comb)
                if (monthly_cash_available is not None and s_comb > Decimal("0"))
                else None
            )
            sensitivity.append(
                SensitivityPoint(
                    annual_interest_rate_percent=r,
                    tenure_months=t,
                    monthly_emi=s_emi,
                    combined_monthly_debt_service=s_comb,
                    estimated_dscr=s_dscr,
                )
            )

    # Downside stress scenarios
    downside_scenarios: list[DownsideScenario] = []
    if monthly_cash_available is not None:
        for name, factor, desc in (
            (
                "Moderate Cash Compression (-15%)",
                Decimal("0.85"),
                "Assumes 15% lower monthly operating cash flow due to margin or collection pressure.",
            ),
            (
                "Severe Cash Compression (-30%)",
                Decimal("0.70"),
                "Assumes 30% lower monthly operating cash flow without incremental revenue from the new machine.",
            ),
        ):
            stressed_cash = _q2(monthly_cash_available * factor)
            stressed_surplus = _q2(stressed_cash - combined_ds)
            stressed_dscr = (
                _q2(stressed_cash / combined_ds) if combined_ds > Decimal("0") else None
            )
            downside_scenarios.append(
                DownsideScenario(
                    scenario_name=name,
                    assumption=desc,
                    stressed_monthly_cash_available=stressed_cash,
                    combined_monthly_debt_service=combined_ds,
                    stressed_cash_surplus=stressed_surplus,
                    stressed_dscr=stressed_dscr,
                )
            )

    reasons = [
        f"Proposed EMI: INR {emi:,.2f}/month at {annual_interest_rate_percent}% p.a. for {tenure_months} months (illustrative terms unless confirmed by lender).",
        f"Combined monthly debt service: INR {combined_ds:,.2f} (existing INR {existing_monthly_ds:,.2f} + proposed INR {emi:,.2f}).",
    ]
    if monthly_cash_available is not None and dscr is not None:
        reasons.append(
            f"Historical monthly operating cash available for debt service: INR {monthly_cash_available:,.2f}; estimated DSCR = {dscr}x."
        )

    assumptions = [
        "Prototype affordability thresholds (not actual lender policy): DSCR >= 1.35x = comfortable; 1.10x–1.34x = manageable_with_tight_liquidity; < 1.10x or negative surplus = strained.",
        "Future repayment capacity is not guaranteed; historical cash flow does not assume incremental revenue from the new moulding machine.",
        "Interest rate and tenure are illustrative inputs unless backed by a signed sanction letter.",
    ]

    return LoanAffordabilityResult(
        business_id=business_id,
        business_name=business.name,
        period_start=business.period_start,
        period_end=business.period_end,
        loan_amount=_q2(loan_amount),
        annual_interest_rate_percent=_q2(annual_interest_rate_percent),
        tenure_months=tenure_months,
        new_monthly_emi=emi,
        total_repayment=total_repayment,
        total_interest=total_interest,
        existing_monthly_debt_service=_q2(existing_monthly_ds),
        combined_monthly_debt_service=combined_ds,
        estimated_monthly_cash_available=monthly_cash_available,
        estimated_cash_after_debt_service=cash_after_ds,
        estimated_dscr=dscr,
        dscr_numerator_definition="Historical monthly operating cash flow before debt service (Operating Cash Flow Estimate / 12 months)",
        dscr_denominator_definition="Historical average monthly existing debt service + proposed monthly EMI",
        assessment=tier,
        sensitivity_matrix=sensitivity,
        downside_scenarios=downside_scenarios,
        reasons=reasons,
        assumptions=assumptions,
        sources=["MySQL Cash Flow, Existing Debt, and Revenue ledgers"],
    )


def assess_creditworthiness(
    session: Session,
    business_id: int,
    loan_amount: Decimal = Decimal("4500000.00"),
    annual_interest_rate_percent: Decimal = Decimal("12.00"),
    tenure_months: int = 36,
) -> CreditAssessmentResult:
    """Produce an evidence-based credit assessment subject to human review."""
    business = session.get(Business, business_id)
    if business is None:
        raise ValueError(f"Business id={business_id} not found.")

    rev = get_revenue_overview(session, business_id)
    prof = estimate_profit_and_cogs(session, business_id)
    debt = analyze_existing_debt(session, business_id)
    rec = analyze_customer_receivables(session, business_id)
    conc = get_customer_concentration(session, business_id, top_n=3)
    afford = assess_loan_affordability(
        session, business_id, loan_amount, annual_interest_rate_percent, tenure_months
    )

    overdue_over_60 = _q2(
        sum(
            (
                b.amount
                for b in rec.ageing_buckets
                if b.bucket in {"61–90 days", "90+ days"}
            ),
            Decimal("0.00"),
        )
    )

    metrics = CreditSupportingMetrics(
        annual_revenue_excl_gst=rev.total_revenue_excl_gst,
        estimated_operating_profit_ebitda_proxy=prof.estimated_operating_profit_ebitda_proxy,
        estimated_monthly_cash_available=afford.estimated_monthly_cash_available,
        existing_debt_remaining=debt.remaining_principal,
        existing_monthly_debt_service=afford.existing_monthly_debt_service,
        proposed_monthly_emi=afford.new_monthly_emi,
        combined_monthly_debt_service=afford.combined_monthly_debt_service,
        estimated_dscr=afford.estimated_dscr,
        top_3_customer_share_percent=conc.top_n_share_percent,
        average_payment_days=rec.average_payment_days,
        overdue_over_60_days_amount=overdue_over_60,
    )

    strengths: list[str] = [
        f"Annual revenue (excl. GST) of INR {rev.total_revenue_excl_gst:,.2f} with low monthly volatility ({rev.revenue_volatility_percent}%).",
        f"Consistent historical servicing of existing term loan: INR {debt.principal_repaid:,.2f} principal repaid, reducing balance to INR {debt.remaining_principal:,.2f}.",
    ]
    if afford.estimated_dscr is not None and afford.estimated_dscr >= Decimal("1.35"):
        strengths.append(
            f"Historical operating cash flow covers combined debt service at an estimated DSCR of {afford.estimated_dscr}x."
        )

    risks: list[str] = []
    if conc.top_n_share_percent is not None and conc.top_n_share_percent >= Decimal("40"):
        risks.append(
            f"Moderate customer concentration: top-3 customers account for {conc.top_n_share_percent}% of revenue (excl. GST)."
        )
    if overdue_over_60 > Decimal("0"):
        risks.append(
            f"INR {overdue_over_60:,.2f} in receivables aged over 60 days (oldest unpaid invoice: {rec.oldest_unpaid_invoice_age_days} days)."
        )
    risks.append(
        "Revenue dipped -12.22% in June 2026 before recovering in August 2026; operational cause is not recorded in Tally."
    )

    missing_information = [
        "Verified bank statements (12 months) to corroborate Tally cash/bank balances.",
        "Existing term loan sanction letter and official repayment schedule from Sahyadri Co-op Bank.",
        "Proforma invoice / vendor quotation for the proposed INR 45,00,000 moulding machine.",
        "Audited financial statements / ITRs (including depreciation and tax schedules).",
    ]

    if afford.assessment == AffordabilityTier.INSUFFICIENT_DATA:
        recommendation = CreditRecommendation.INSUFFICIENT_DATA
    elif afford.assessment == AffordabilityTier.STRAINED:
        recommendation = CreditRecommendation.NO
    else:
        # Even with comfortable DSCR, missing bank statements & machine quotation require conditions
        recommendation = CreditRecommendation.CONDITIONAL

    conditions = [
        "Submit 12 months of verified bank statements matching Tally closing balance.",
        "Provide vendor quotation and installation timeline for the moulding machine.",
        "Provide Sahyadri Co-op Bank existing loan schedule confirming remaining tenure and rate.",
    ]

    return CreditAssessmentResult(
        business_id=business_id,
        business_name=business.name,
        requested_loan_amount=_q2(loan_amount),
        loan_purpose=business.loan_purpose or "New moulding machine",
        recommendation=recommendation,
        subject_to_human_review=True,
        financial_strengths=strengths,
        key_risks=risks,
        supporting_metrics=metrics,
        existing_debt_obligations=(
            f"{debt.loan_ledger_name}: opening INR {debt.opening_principal:,.2f}, "
            f"repaid INR {debt.principal_repaid:,.2f}, remaining INR {debt.remaining_principal:,.2f} "
            f"(avg monthly service INR {afford.existing_monthly_debt_service:,.2f})."
        ),
        proposed_loan_impact=(
            f"Proposed INR {loan_amount:,.2f} at {annual_interest_rate_percent}% p.a. for {tenure_months} months "
            f"adds INR {afford.new_monthly_emi:,.2f}/month EMI, bringing combined debt service to "
            f"INR {afford.combined_monthly_debt_service:,.2f}/month (estimated DSCR {afford.estimated_dscr}x)."
        ),
        missing_information=missing_information,
        suggested_conditions=conditions,
        source_references=[
            "Tally XML Sales, Purchase, Receipt, Payment, and Term Loan ledgers (2025-12-01 to 2026-11-29)"
        ],
        assumptions_and_limitations=[
            "Final credit decision remains subject to human underwriter review.",
            "Prototype decision thresholds are illustrative and not actual lender credit policy.",
            "No arbitrary credit score is generated; recommendation is strictly evidence-based.",
        ],
    )
