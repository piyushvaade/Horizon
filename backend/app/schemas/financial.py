"""Pydantic v2 response & request schemas matching docs/API_CONTRACT.md (A03–A11)."""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field


class OverviewData(BaseModel):
    """A03 — GET /api/overview (amounts in INR, rounded to 2 decimal places)."""

    business_name: str
    total_revenue: Optional[float] = None
    operating_expenses: Optional[float] = None
    total_receivables: Optional[float] = None
    total_payables: Optional[float] = None
    cash_balance: Optional[float] = None
    existing_debt: Optional[float] = None


class MonthlySalesPointSchema(BaseModel):
    month: str
    revenue: float
    growth_percent: Optional[float] = None


class MonthlySalesData(BaseModel):
    """A04 — GET /api/monthly-sales."""

    monthly_sales: list[MonthlySalesPointSchema] = Field(default_factory=list)


class SalesDeclineMonthSchema(BaseModel):
    month: str
    revenue: float
    previous_month_revenue: Optional[float] = None
    change_amount: Optional[float] = None
    change_percent: Optional[float] = None


class CustomerContributionSchema(BaseModel):
    customer_id: str
    customer_name: str
    earlier_period_revenue: float
    recent_period_revenue: float
    variance_amount: float
    variance_percent: Optional[float] = None


class ProductContributionSchema(BaseModel):
    product_category: str
    earlier_period_revenue: float
    recent_period_revenue: float
    variance_amount: float
    variance_percent: Optional[float] = None


class SalesDeclineData(BaseModel):
    """A05 — GET /api/sales-decline."""

    monthly_comparison: list[SalesDeclineMonthSchema] = Field(default_factory=list)
    customer_contributions: list[CustomerContributionSchema] = Field(default_factory=list)
    product_contributions: list[ProductContributionSchema] = Field(default_factory=list)
    findings: list[str] = Field(default_factory=list)
    missing_evidence: list[str] = Field(default_factory=list)
    sources: list[str] = Field(default_factory=list)


class ExpenseCategorySchema(BaseModel):
    category: str
    amount: float
    share_percent: Optional[float] = None


class ExpensesData(BaseModel):
    """A06 — GET /api/expenses."""

    total_operating_expenses: float
    categories: list[ExpenseCategorySchema] = Field(default_factory=list)


class ReceivableCustomerSchema(BaseModel):
    customer_id: str
    customer_name: str
    outstanding_amount: float
    oldest_invoice_days: Optional[int] = None
    average_payment_days: Optional[float] = None
    collection_priority: Literal["high", "medium", "low"]
    priority_reason: str


class ReceivablesData(BaseModel):
    """A07 — GET /api/receivables."""

    total_receivables: float
    oldest_unpaid_invoice_days: Optional[int] = None
    customers: list[ReceivableCustomerSchema] = Field(default_factory=list)


class PayablesData(BaseModel):
    """A08 — GET /api/payables."""

    total_payables: float
    suppliers: list[dict[str, object]] = Field(default_factory=list)


class MonthlyCashFlowSchema(BaseModel):
    month: str
    inflow: float
    outflow: float
    net_cash_flow: float


class CashFlowData(BaseModel):
    """A09 — GET /api/cash-flow."""

    opening_balance: float
    closing_balance: float
    total_inflow: float
    total_outflow: float
    monthly_cash_flow: list[MonthlyCashFlowSchema] = Field(default_factory=list)


class ExistingLoansData(BaseModel):
    """A10 — GET /api/existing-loans."""

    total_existing_debt: float
    opening_balance: float
    principal_repaid: float
    interest_paid: float
    remaining_balance: float
    average_monthly_debt_service: Optional[float] = None


class LoanAssessmentRequest(BaseModel):
    """A11 — POST /api/loan-assessment request body."""

    loan_amount: float = Field(gt=0)
    annual_interest_rate: float = Field(ge=0)
    tenure_months: int = Field(ge=1)


class LoanAssessmentData(BaseModel):
    """A11 — POST /api/loan-assessment response data."""

    loan_amount: float
    annual_interest_rate: float
    tenure_months: int
    new_monthly_emi: float
    existing_monthly_debt_service: float
    combined_monthly_debt_service: float
    estimated_monthly_cash_available: Optional[float] = None
    estimated_cash_after_debt_service: Optional[float] = None
    estimated_dscr: Optional[float] = None
    assessment: Literal[
        "comfortable",
        "manageable_with_tight_liquidity",
        "strained",
        "insufficient_data",
    ]
    reasons: list[str] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    sources: list[str] = Field(default_factory=list)


class LenderCreditOverviewData(BaseModel):
    """A12 — GET /api/lender/credit-overview."""

    business_name: str
    requested_loan_amount: float
    loan_purpose: str
    annual_revenue: Optional[float] = None
    total_receivables: Optional[float] = None
    existing_debt: Optional[float] = None
    estimated_dscr: Optional[float] = None
    restricted_fields: list[str] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)


class RevenueMonthSummarySchema(BaseModel):
    month: str
    revenue: float


class RevenueStabilityData(BaseModel):
    """A13 — GET /api/revenue-stability."""

    average_monthly_revenue: Optional[float] = None
    highest_revenue_month: Optional[RevenueMonthSummarySchema] = None
    lowest_revenue_month: Optional[RevenueMonthSummarySchema] = None
    revenue_volatility_percent: Optional[float] = None
    monthly_sales: list[MonthlySalesPointSchema] = Field(default_factory=list)
    findings: list[str] = Field(default_factory=list)
    restricted_fields: list[str] = Field(default_factory=list)


class CustomerConcentrationItemSchema(BaseModel):
    display_name: str
    revenue: float
    revenue_share_percent: Optional[float] = None


class CustomerConcentrationData(BaseModel):
    """A14 — GET /api/customer-concentration."""

    top_3_share_percent: Optional[float] = None
    identities_shared: bool
    customers: list[CustomerConcentrationItemSchema] = Field(default_factory=list)
    restricted_fields: list[str] = Field(default_factory=list)


class AgeingBucketSchema(BaseModel):
    bucket: str
    amount: float
    invoice_count: int
    share_percent: Optional[float] = None


class ReceivablesAgeingData(BaseModel):
    """A15 — GET /api/receivables-ageing."""

    total_receivables: Optional[float] = None
    ageing_buckets: list[AgeingBucketSchema] = Field(default_factory=list)
    average_payment_days: Optional[float] = None
    payment_behaviour: list[str] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    restricted_fields: list[str] = Field(default_factory=list)


class CreditSupportingMetricsSchema(BaseModel):
    annual_revenue: Optional[float] = None
    estimated_dscr: Optional[float] = None
    existing_debt: Optional[float] = None
    top_3_customer_share_percent: Optional[float] = None
    average_payment_days: Optional[float] = None
    overdue_over_60_days_amount: Optional[float] = None


class CreditAssessmentData(BaseModel):
    """A16 — GET /api/lender/credit-assessment."""

    business_name: str
    requested_loan_amount: float
    loan_purpose: str
    recommendation: Literal[
        "yes", "no", "yes_with_conditions", "insufficient_information"
    ]
    positive_factors: list[str] = Field(default_factory=list)
    risk_factors: list[str] = Field(default_factory=list)
    supporting_metrics: CreditSupportingMetricsSchema
    conditions: list[str] = Field(default_factory=list)
    required_documents: list[str] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    sources: list[str] = Field(default_factory=list)
    restricted_fields: list[str] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)
