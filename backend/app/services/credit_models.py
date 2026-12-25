"""Typed Pydantic v2 models for loan affordability and credit assessment."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from enum import Enum
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class AffordabilityTier(str, Enum):
    """Prototype affordability classification."""

    COMFORTABLE = "comfortable"
    MANAGEABLE_WITH_TIGHT_LIQUIDITY = "manageable_with_tight_liquidity"
    STRAINED = "strained"
    INSUFFICIENT_DATA = "insufficient_data"


class CreditRecommendation(str, Enum):
    """Internal credit assessment recommendation categories."""

    YES = "YES"
    NO = "NO"
    CONDITIONAL = "CONDITIONAL"
    INSUFFICIENT_DATA = "INSUFFICIENT_DATA"


class SensitivityPoint(BaseModel):
    """EMI and DSCR sensitivity to interest rate or tenure changes."""

    model_config = ConfigDict(frozen=True)

    annual_interest_rate_percent: Decimal
    tenure_months: int
    monthly_emi: Decimal
    combined_monthly_debt_service: Decimal
    estimated_dscr: Optional[Decimal] = None


class DownsideScenario(BaseModel):
    """Stress-test scenario under explicitly stated downside assumptions."""

    model_config = ConfigDict(frozen=True)

    scenario_name: str
    assumption: str
    stressed_monthly_cash_available: Decimal
    combined_monthly_debt_service: Decimal
    stressed_cash_surplus: Decimal
    stressed_dscr: Optional[Decimal] = None


class LoanAffordabilityResult(BaseModel):
    """Proposed loan EMI, debt service, DSCR, sensitivity, and downside analysis."""

    model_config = ConfigDict(frozen=True)

    business_id: int
    business_name: str
    period_start: Optional[date] = None
    period_end: Optional[date] = None
    loan_amount: Decimal
    annual_interest_rate_percent: Decimal
    tenure_months: int
    new_monthly_emi: Decimal
    total_repayment: Decimal
    total_interest: Decimal
    existing_monthly_debt_service: Decimal
    combined_monthly_debt_service: Decimal
    estimated_monthly_cash_available: Optional[Decimal] = None
    estimated_cash_after_debt_service: Optional[Decimal] = None
    estimated_dscr: Optional[Decimal] = None
    dscr_numerator_definition: str
    dscr_denominator_definition: str
    assessment: AffordabilityTier
    sensitivity_matrix: list[SensitivityPoint] = Field(default_factory=list)
    downside_scenarios: list[DownsideScenario] = Field(default_factory=list)
    reasons: list[str] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    sources: list[str] = Field(default_factory=list)


class CreditSupportingMetrics(BaseModel):
    """Key factual metrics supporting the credit assessment."""

    model_config = ConfigDict(frozen=True)

    annual_revenue_excl_gst: Decimal
    estimated_operating_profit_ebitda_proxy: Optional[Decimal] = None
    estimated_monthly_cash_available: Optional[Decimal] = None
    existing_debt_remaining: Decimal
    existing_monthly_debt_service: Decimal
    proposed_monthly_emi: Decimal
    combined_monthly_debt_service: Decimal
    estimated_dscr: Optional[Decimal] = None
    top_3_customer_share_percent: Optional[Decimal] = None
    average_payment_days: Optional[Decimal] = None
    overdue_over_60_days_amount: Decimal


class CreditAssessmentResult(BaseModel):
    """Evidence-based credit assessment subject to human review."""

    model_config = ConfigDict(frozen=True)

    business_id: int
    business_name: str
    requested_loan_amount: Decimal
    loan_purpose: str
    recommendation: CreditRecommendation
    subject_to_human_review: bool = True
    financial_strengths: list[str] = Field(default_factory=list)
    key_risks: list[str] = Field(default_factory=list)
    supporting_metrics: CreditSupportingMetrics
    existing_debt_obligations: str
    proposed_loan_impact: str
    missing_information: list[str] = Field(default_factory=list)
    suggested_conditions: list[str] = Field(default_factory=list)
    source_references: list[str] = Field(default_factory=list)
    assumptions_and_limitations: list[str] = Field(default_factory=list)
