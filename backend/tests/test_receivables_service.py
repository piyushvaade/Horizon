"""Tests for Phase 4B customer receivables, ageing, payment duration, and concentration."""

from __future__ import annotations

from datetime import date
from decimal import Decimal

from app.db.database import get_session_factory
from app.services.receivables_models import CollectionPriority, InvoiceStatus
from app.services.receivables_service import (
    analyze_customer_receivables,
    assign_ageing_bucket,
    determine_collection_priority,
    get_customer_concentration,
)


def test_ageing_bucket_boundaries() -> None:
    """Verify exact 0-30, 31-60, 61-90, and 90+ day boundaries."""
    assert assign_ageing_bucket(0) == "0–30 days"
    assert assign_ageing_bucket(30) == "0–30 days"
    assert assign_ageing_bucket(31) == "31–60 days"
    assert assign_ageing_bucket(60) == "31–60 days"
    assert assign_ageing_bucket(61) == "61–90 days"
    assert assign_ageing_bucket(90) == "61–90 days"
    assert assign_ageing_bucket(91) == "90+ days"


def test_collection_priority_deterministic_rules() -> None:
    """Verify deterministic priority tiers and explanation strings."""
    p_high, r_high = determine_collection_priority(Decimal("1200000.00"), 45)
    assert p_high == CollectionPriority.HIGH
    assert "1,200,000.00" in r_high

    p_med, r_med = determine_collection_priority(Decimal("500000.00"), 25)
    assert p_med == CollectionPriority.MEDIUM
    assert "500,000.00" in r_med

    p_low, _ = determine_collection_priority(Decimal("100000.00"), 15)
    assert p_low == CollectionPriority.LOW


def test_real_dataset_receivables_and_ledger_reconciliation() -> None:
    """Verify full receivables reconciliation against customer ledgers on real dataset."""
    with get_session_factory()() as session:
        rec = analyze_customer_receivables(session, business_id=1)

    assert rec.cutoff_date == date(2026, 11, 29)
    assert rec.total_invoiced_incl_gst == Decimal("77382113.75")
    assert rec.total_allocated_receipts == Decimal("66804640.36")
    assert rec.total_unallocated_receipts == Decimal("0.00")
    assert rec.total_invoice_outstanding == Decimal("10577473.39")
    assert rec.total_ledger_receivables == Decimal("10577473.39")
    assert rec.reconciles_with_ledger is True
    assert rec.reconciliation_delta == Decimal("0.00")
    assert len(rec.customers) == 12
    assert len(rec.invoices) == 264
    assert rec.outstanding_invoice_count > 0
    assert rec.oldest_unpaid_invoice_age_days is not None
    assert rec.average_payment_days is not None
    assert any("due dates" in a.lower() for a in rec.assumptions)


def test_real_dataset_partial_and_settled_statuses() -> None:
    """Verify partial and settled invoice statuses are both represented accurately."""
    with get_session_factory()() as session:
        rec = analyze_customer_receivables(session, business_id=1)

    statuses = {inv.status for inv in rec.invoices}
    assert InvoiceStatus.SETTLED in statuses
    assert InvoiceStatus.UNPAID in statuses or InvoiceStatus.PARTIAL in statuses


def test_real_dataset_customer_concentration_excl_gst() -> None:
    """Verify top-3 customer concentration uses revenue excluding GST."""
    with get_session_factory()() as session:
        conc = get_customer_concentration(session, business_id=1, top_n=3)

    assert conc.total_revenue_excl_gst == Decimal("65578062.50")
    assert len(conc.top_customers) == 3
    assert conc.top_n_share_percent == Decimal("47.92")
    assert conc.top_customers[0].customer_name == "Ashoka Auto Components Pvt Ltd"
