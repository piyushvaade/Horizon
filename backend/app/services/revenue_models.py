"""Typed Pydantic v2 models for authoritative revenue and sales analysis."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class ReportingPeriodMeta(BaseModel):
    """Reporting period and calculation metadata attached to revenue outputs."""

    model_config = ConfigDict(frozen=True)

    business_id: int
    business_name: str
    period_start: Optional[date] = None
    period_end: Optional[date] = None
    revenue_basis: str = "Sales vouchers excluding GST (accrual basis)"
    calculation_method: str
    source_voucher_count: int = 0
    sample_sources: list[str] = Field(default_factory=list)


class MonthlyRevenuePoint(BaseModel):
    """Single month revenue and MoM growth."""

    model_config = ConfigDict(frozen=True)

    month: str
    voucher_count: int
    revenue_excl_gst: Decimal
    gst_amount: Decimal
    gross_invoiced_sales: Decimal
    growth_percent: Optional[Decimal] = None


class RevenueOverviewResult(BaseModel):
    """Complete revenue summary, monthly series, and reconciliation check."""

    model_config = ConfigDict(frozen=True)

    metadata: ReportingPeriodMeta
    total_revenue_excl_gst: Decimal
    total_gst_amount: Decimal
    gross_invoiced_sales_incl_gst: Decimal
    average_monthly_revenue: Optional[Decimal] = None
    highest_revenue_month: Optional[MonthlyRevenuePoint] = None
    lowest_revenue_month: Optional[MonthlyRevenuePoint] = None
    revenue_volatility_percent: Optional[Decimal] = None
    monthly_sales: list[MonthlyRevenuePoint] = Field(default_factory=list)
    monthly_sum_reconciles: bool = True
    reconciliation_delta: Decimal = Decimal("0.00")


class CustomerRevenueItem(BaseModel):
    """Customer-wise revenue excluding GST and share of total revenue."""

    model_config = ConfigDict(frozen=True)

    ledger_id: int
    customer_name: str
    voucher_count: int
    revenue_excl_gst: Decimal
    gross_invoiced_sales: Decimal
    revenue_share_percent: Optional[Decimal] = None


class CustomerRevenueResult(BaseModel):
    """Customer concentration and full customer-wise revenue breakdown."""

    model_config = ConfigDict(frozen=True)

    metadata: ReportingPeriodMeta
    total_revenue_excl_gst: Decimal
    top_3_share_percent: Optional[Decimal] = None
    customers: list[CustomerRevenueItem] = Field(default_factory=list)


class ProductRevenueItem(BaseModel):
    """Product-wise revenue derived from Sales inventory entries (excl. GST)."""

    model_config = ConfigDict(frozen=True)

    stock_item_id: Optional[int] = None
    product_name: str
    base_units: Optional[str] = None
    total_billed_qty: Decimal
    revenue_excl_gst: Decimal
    revenue_share_percent: Optional[Decimal] = None


class ProductRevenueResult(BaseModel):
    """Product-wise revenue breakdown with reconciliation to total Sales revenue."""

    model_config = ConfigDict(frozen=True)

    metadata: ReportingPeriodMeta
    total_product_revenue_excl_gst: Decimal
    total_sales_revenue_excl_gst: Decimal
    reconciliation_delta: Decimal = Decimal("0.00")
    products: list[ProductRevenueItem] = Field(default_factory=list)


class MonthlyDeclineComparison(BaseModel):
    """Month-by-month comparison row for decline diagnostics."""

    model_config = ConfigDict(frozen=True)

    month: str
    revenue_excl_gst: Decimal
    previous_month_revenue: Optional[Decimal] = None
    change_amount: Optional[Decimal] = None
    change_percent: Optional[Decimal] = None


class CustomerDeclineContribution(BaseModel):
    """Customer-wise contribution to the May -> June -> July sales decline."""

    model_config = ConfigDict(frozen=True)

    ledger_id: int
    customer_name: str
    may_revenue: Decimal
    june_revenue: Decimal
    july_revenue: Decimal
    may_to_june_change: Decimal
    may_to_june_percent: Optional[Decimal] = None
    june_to_july_change: Decimal
    june_to_july_percent: Optional[Decimal] = None
    recent_avg_jun_jul: Decimal
    variance_vs_may_amount: Decimal
    variance_vs_may_percent: Optional[Decimal] = None


class ProductDeclineContribution(BaseModel):
    """Product-wise contribution to the May -> June -> July sales decline."""

    model_config = ConfigDict(frozen=True)

    stock_item_id: Optional[int] = None
    product_name: str
    may_revenue: Decimal
    june_revenue: Decimal
    july_revenue: Decimal
    may_to_june_change: Decimal
    may_to_june_percent: Optional[Decimal] = None
    june_to_july_change: Decimal
    june_to_july_percent: Optional[Decimal] = None
    recent_avg_jun_jul: Decimal
    variance_vs_may_amount: Decimal
    variance_vs_may_percent: Optional[Decimal] = None


class SalesDeclineAnalysisResult(BaseModel):
    """Authoritative June & July sales decline diagnostics and recovery check."""

    model_config = ConfigDict(frozen=True)

    metadata: ReportingPeriodMeta
    may_revenue: Decimal
    june_revenue: Decimal
    july_revenue: Decimal
    may_to_june_change_amount: Decimal
    may_to_june_change_percent: Optional[Decimal] = None
    june_to_july_change_amount: Decimal
    june_to_july_change_percent: Optional[Decimal] = None
    may_to_july_change_amount: Decimal
    may_to_july_change_percent: Optional[Decimal] = None
    monthly_comparison: list[MonthlyDeclineComparison] = Field(default_factory=list)
    customer_contributions: list[CustomerDeclineContribution] = Field(default_factory=list)
    product_contributions: list[ProductDeclineContribution] = Field(default_factory=list)
    subsequent_recovery_months: list[MonthlyRevenuePoint] = Field(default_factory=list)
    recovered_above_may_baseline: bool = False
    first_recovery_month: Optional[str] = None
    observed_evidence: list[str] = Field(default_factory=list)
    missing_evidence: list[str] = Field(default_factory=list)
