"""Typed Pydantic v2 models for expenses, purchases, cash flow, profit, and debt."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class ExpenseCategoryItem(BaseModel):
    """Operating expense category breakdown."""

    model_config = ConfigDict(frozen=True)

    ledger_id: int
    category: str
    ledger_role: str
    amount: Decimal
    share_percent: Optional[Decimal] = None


class MonthlyExpensePoint(BaseModel):
    """Monthly operating expenses (excluding GST, loan principal, and interest)."""

    model_config = ConfigDict(frozen=True)

    month: str
    operating_expenses: Decimal
    loan_interest: Decimal


class ExpenseAnalysisResult(BaseModel):
    """Complete operating expense and purchase/supplier payables analysis."""

    model_config = ConfigDict(frozen=True)

    business_id: int
    business_name: str
    period_start: Optional[date] = None
    period_end: Optional[date] = None
    total_operating_expenses: Decimal
    total_loan_interest_expense: Decimal
    total_purchases_excl_gst: Decimal
    total_supplier_payables: Decimal
    categories: list[ExpenseCategoryItem] = Field(default_factory=list)
    monthly_expenses: list[MonthlyExpensePoint] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    sources: list[str] = Field(default_factory=list)


class MonthlyCashFlowPoint(BaseModel):
    """Monthly bank + cash inflows, outflows, and net movement."""

    model_config = ConfigDict(frozen=True)

    month: str
    inflow: Decimal
    outflow: Decimal
    net_cash_flow: Decimal


class CashFlowAnalysisResult(BaseModel):
    """Bank & cash balance reconciliation and monthly cash flow series."""

    model_config = ConfigDict(frozen=True)

    business_id: int
    business_name: str
    period_start: Optional[date] = None
    period_end: Optional[date] = None
    opening_bank_balance: Decimal
    opening_cash_balance: Decimal
    opening_total_cash_and_bank: Decimal
    total_inflow: Decimal
    total_outflow: Decimal
    net_cash_movement: Decimal
    closing_bank_balance: Decimal
    closing_cash_balance: Decimal
    closing_total_cash_and_bank: Decimal
    reconciles_opening_plus_movement: bool
    reconciliation_delta: Decimal
    operating_cash_flow_estimate: Optional[Decimal] = None
    monthly_cash_flow: list[MonthlyCashFlowPoint] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    sources: list[str] = Field(default_factory=list)


class ProfitEstimateResult(BaseModel):
    """Estimated COGS, gross profit, and operating profit with explicit limitations."""

    model_config = ConfigDict(frozen=True)

    business_id: int
    business_name: str
    period_start: Optional[date] = None
    period_end: Optional[date] = None
    status: str  # "estimated" | "insufficient_data"
    revenue_excl_gst: Decimal
    opening_inventory_value: Optional[Decimal] = None
    closing_inventory_value: Optional[Decimal] = None
    purchases_excl_gst: Decimal
    direct_expenses: Decimal
    estimated_cogs: Optional[Decimal] = None
    estimated_gross_profit: Optional[Decimal] = None
    estimated_gross_margin_percent: Optional[Decimal] = None
    indirect_operating_expenses: Decimal
    estimated_operating_profit_ebitda_proxy: Optional[Decimal] = None
    loan_interest_expense: Decimal
    limitations: list[str] = Field(default_factory=list)
    sources: list[str] = Field(default_factory=list)


class MonthlyDebtServicePoint(BaseModel):
    """Historical monthly loan principal and interest payments."""

    model_config = ConfigDict(frozen=True)

    month: str
    principal_repaid: Decimal
    interest_paid: Decimal
    total_debt_service: Decimal


class ExistingDebtResult(BaseModel):
    """Existing loan opening balance, repayments, remaining principal, and debt service."""

    model_config = ConfigDict(frozen=True)

    business_id: int
    business_name: str
    period_start: Optional[date] = None
    period_end: Optional[date] = None
    loan_ledger_name: Optional[str] = None
    opening_principal: Decimal
    new_disbursements: Decimal
    principal_repaid: Decimal
    interest_paid: Decimal
    remaining_principal: Decimal
    reconciles_principal_rollforward: bool
    average_monthly_debt_service: Optional[Decimal] = None
    monthly_debt_service: list[MonthlyDebtServicePoint] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    sources: list[str] = Field(default_factory=list)
