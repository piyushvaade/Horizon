"""Typed Pydantic v2 models for customer receivables, payment behaviour, and concentration."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from enum import Enum
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class InvoiceStatus(str, Enum):
    """Settlement status of a customer invoice."""

    UNPAID = "unpaid"
    PARTIAL = "partial"
    SETTLED = "settled"
    OVERPAID = "overpaid"


class CollectionPriority(str, Enum):
    """Deterministic collection priority tier."""

    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class InvoiceReceivableItem(BaseModel):
    """Invoice-level receivable status with matched receipt references."""

    model_config = ConfigDict(frozen=True)

    voucher_id: int
    voucher_number: str
    invoice_date: date
    customer_ledger_id: int
    customer_name: str
    invoice_amount_incl_gst: Decimal
    allocated_receipts: Decimal
    outstanding_amount: Decimal
    status: InvoiceStatus
    invoice_age_days: int
    ageing_bucket: str
    receipt_references: list[str] = Field(default_factory=list)


class UnallocatedReceiptItem(BaseModel):
    """Unmatched, On Account, or Advance customer receipt preserved separately."""

    model_config = ConfigDict(frozen=True)

    voucher_id: int
    voucher_number: str
    receipt_date: Optional[date] = None
    customer_ledger_id: int
    customer_name: str
    bill_type: str
    bill_name: Optional[str] = None
    amount: Decimal


class CustomerReceivableSummary(BaseModel):
    """Customer-level receivables, payment duration, and collection priority."""

    model_config = ConfigDict(frozen=True)

    customer_ledger_id: int
    customer_name: str
    invoice_count: int
    outstanding_invoice_count: int
    total_invoiced_incl_gst: Decimal
    total_allocated_receipts: Decimal
    unallocated_receipts: Decimal
    net_ledger_receivable: Decimal
    outstanding_invoice_sum: Decimal
    oldest_unpaid_invoice_age_days: Optional[int] = None
    average_payment_days: Optional[Decimal] = None
    collection_priority: CollectionPriority
    priority_reason: str
    sample_sources: list[str] = Field(default_factory=list)


class AgeingBucketItem(BaseModel):
    """Receivables ageing bucket summary."""

    model_config = ConfigDict(frozen=True)

    bucket: str
    amount: Decimal
    invoice_count: int
    share_percent: Optional[Decimal] = None


class CustomerConcentrationItem(BaseModel):
    """Customer revenue (excl. GST) and share for concentration analysis."""

    model_config = ConfigDict(frozen=True)

    customer_ledger_id: int
    customer_name: str
    revenue_excl_gst: Decimal
    revenue_share_percent: Optional[Decimal] = None


class CustomerConcentrationSummary(BaseModel):
    """Top-N customer concentration based on revenue excluding GST."""

    model_config = ConfigDict(frozen=True)

    total_revenue_excl_gst: Decimal
    top_n: int
    top_n_share_percent: Optional[Decimal] = None
    top_customers: list[CustomerConcentrationItem] = Field(default_factory=list)
    all_customers: list[CustomerConcentrationItem] = Field(default_factory=list)


class ReceivablesAnalysisResult(BaseModel):
    """Complete Phase 4B customer receivables, ageing, and reconciliation output."""

    model_config = ConfigDict(frozen=True)

    business_id: int
    business_name: str
    cutoff_date: date
    total_invoiced_incl_gst: Decimal
    total_allocated_receipts: Decimal
    total_unallocated_receipts: Decimal
    total_invoice_outstanding: Decimal
    total_ledger_receivables: Decimal
    reconciliation_delta: Decimal
    reconciles_with_ledger: bool
    outstanding_invoice_count: int
    oldest_unpaid_invoice_age_days: Optional[int] = None
    average_payment_days: Optional[Decimal] = None
    ageing_buckets: list[AgeingBucketItem] = Field(default_factory=list)
    customers: list[CustomerReceivableSummary] = Field(default_factory=list)
    invoices: list[InvoiceReceivableItem] = Field(default_factory=list)
    unallocated_receipt_items: list[UnallocatedReceiptItem] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    sources: list[str] = Field(default_factory=list)
