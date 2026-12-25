"""Typed Pydantic v2 models for Tally XML parsing and accounting validation."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from enum import Enum
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class BalanceSide(str, Enum):
    """Accounting side derived from Tally XML signed amounts and ISDEEMEDPOSITIVE."""

    DEBIT = "debit"
    CREDIT = "credit"
    ZERO = "zero"


class IssueSeverity(str, Enum):
    """Severity level for parser and reconciliation findings."""

    INFO = "info"
    WARNING = "warning"
    ERROR = "error"


class CompanyInfo(BaseModel):
    """Company and export metadata from the Tally XML envelope."""

    model_config = ConfigDict(frozen=True)

    name: Optional[str] = None
    report_name: Optional[str] = None
    tally_request: Optional[str] = None


class LedgerMaster(BaseModel):
    """Parsed Tally LEDGER master record."""

    model_config = ConfigDict(frozen=True)

    name: str
    parent_group: Optional[str] = None
    action: Optional[str] = None
    opening_balance: Decimal = Decimal("0.00")
    opening_balance_side: BalanceSide = BalanceSide.ZERO
    xml_record_index: int
    xml_line: Optional[int] = None


class StockItem(BaseModel):
    """Parsed Tally STOCKITEM master record."""

    model_config = ConfigDict(frozen=True)

    name: str
    base_units: Optional[str] = None
    action: Optional[str] = None
    opening_qty_raw: Optional[str] = None
    opening_qty: Optional[Decimal] = None
    opening_value: Optional[Decimal] = None
    closing_qty_raw: Optional[str] = None
    closing_qty: Optional[Decimal] = None
    closing_value: Optional[Decimal] = None
    xml_record_index: int
    xml_line: Optional[int] = None


class BillAllocation(BaseModel):
    """Bill reference allocation attached to a party ledger entry."""

    model_config = ConfigDict(frozen=True)

    bill_name: str
    bill_type: str
    amount: Decimal
    side: BalanceSide


class AccountingAllocation(BaseModel):
    """Accounting allocation nested inside an inventory entry (e.g. Sales revenue)."""

    model_config = ConfigDict(frozen=True)

    ledger_name: str
    amount: Decimal
    side: BalanceSide


class LedgerEntry(BaseModel):
    """Single ledger posting line inside a voucher."""

    model_config = ConfigDict(frozen=True)

    ledger_name: str
    is_deemed_positive: Optional[bool] = None
    amount: Decimal
    side: BalanceSide
    source_tag: str
    bill_allocations: list[BillAllocation] = Field(default_factory=list)


class InventoryEntry(BaseModel):
    """Single inventory line item inside a Sales or Purchase voucher."""

    model_config = ConfigDict(frozen=True)

    stock_item_name: str
    rate_raw: Optional[str] = None
    rate: Optional[Decimal] = None
    rate_unit: Optional[str] = None
    actual_qty_raw: Optional[str] = None
    actual_qty: Optional[Decimal] = None
    billed_qty_raw: Optional[str] = None
    billed_qty: Optional[Decimal] = None
    amount: Decimal
    side: BalanceSide
    accounting_allocations: list[AccountingAllocation] = Field(default_factory=list)


class GstBreakdown(BaseModel):
    """GST tax components extracted from voucher ledger entries."""

    model_config = ConfigDict(frozen=True)

    cgst_amount: Decimal = Decimal("0.00")
    sgst_amount: Decimal = Decimal("0.00")
    igst_amount: Decimal = Decimal("0.00")
    total_gst: Decimal = Decimal("0.00")
    gst_ledgers: list[str] = Field(default_factory=list)


class LoanRepaymentBreakdown(BaseModel):
    """Principal vs interest split for loan repayment vouchers."""

    model_config = ConfigDict(frozen=True)

    principal_amount: Decimal = Decimal("0.00")
    interest_amount: Decimal = Decimal("0.00")
    total_repayment: Decimal = Decimal("0.00")
    loan_ledgers: list[str] = Field(default_factory=list)
    interest_ledgers: list[str] = Field(default_factory=list)


class ParsedVoucher(BaseModel):
    """Parsed Tally VOUCHER record with full provenance and accounting breakdowns."""

    model_config = ConfigDict(frozen=True)

    composite_key: str
    voucher_type: str
    vch_type_attr: Optional[str] = None
    voucher_number: str
    voucher_date: Optional[date] = None
    date_raw: Optional[str] = None
    party_ledger_name: Optional[str] = None
    narration: Optional[str] = None
    action: Optional[str] = None
    xml_record_index: int
    xml_line: Optional[int] = None
    ledger_entries: list[LedgerEntry] = Field(default_factory=list)
    inventory_entries: list[InventoryEntry] = Field(default_factory=list)
    taxable_amount: Optional[Decimal] = None
    gst_breakdown: GstBreakdown = Field(default_factory=GstBreakdown)
    gross_amount: Optional[Decimal] = None
    loan_repayment: Optional[LoanRepaymentBreakdown] = None
    net_balance_delta: Decimal = Decimal("0.00")
    is_balanced: bool = True


class ValidationIssue(BaseModel):
    """Structured warning or error found during parsing or reconciliation."""

    model_config = ConfigDict(frozen=True)

    severity: IssueSeverity
    code: str
    category: str
    message: str
    xml_record_index: Optional[int] = None
    xml_line: Optional[int] = None
    voucher_type: Optional[str] = None
    voucher_number: Optional[str] = None
    ledger_name: Optional[str] = None
    amount_delta: Optional[Decimal] = None


class ReportingPeriod(BaseModel):
    """Accounting reporting period derived strictly from parsed voucher dates."""

    model_config = ConfigDict(frozen=True)

    start_date: Optional[date] = None
    end_date: Optional[date] = None


class TallyValidationReport(BaseModel):
    """Summary metrics and reconciliation findings from parsing a Tally XML file."""

    model_config = ConfigDict(frozen=True)

    company_name: Optional[str] = None
    reporting_period: ReportingPeriod = Field(default_factory=ReportingPeriod)
    total_messages: int = 0
    voucher_counts_by_type: dict[str, int] = Field(default_factory=dict)
    ledger_counts_by_group: dict[str, int] = Field(default_factory=dict)
    customer_count: int = 0
    supplier_count: int = 0
    inventory_item_count: int = 0
    bill_allocation_count: int = 0
    bill_allocation_counts_by_type: dict[str, int] = Field(default_factory=dict)
    unbalanced_voucher_count: int = 0
    malformed_record_count: int = 0
    duplicate_record_count: int = 0
    missing_field_count: int = 0
    ledger_opening_balance_sum: Decimal = Decimal("0.00")
    stock_opening_value_sum: Decimal = Decimal("0.00")
    stock_closing_value_sum: Decimal = Decimal("0.00")
    issues: list[ValidationIssue] = Field(default_factory=list)


class TallyParseResult(BaseModel):
    """Complete result of parsing and validating a Tally XML export."""

    model_config = ConfigDict(frozen=True)

    company: CompanyInfo
    ledgers: list[LedgerMaster] = Field(default_factory=list)
    stock_items: list[StockItem] = Field(default_factory=list)
    vouchers: list[ParsedVoucher] = Field(default_factory=list)
    validation_report: TallyValidationReport
