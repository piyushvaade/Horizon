"""Unit and independent XML-reconciliation tests for Phase 4A revenue services."""

from __future__ import annotations

from collections import defaultdict
from datetime import date
from decimal import Decimal
from pathlib import Path

from app.db.database import get_session_factory
from app.ingestion import parse_tally_xml_file
from app.services.revenue_service import (
    _safe_pct_change,
    _safe_share_pct,
    analyze_june_july_sales_decline,
    get_customer_revenue,
    get_product_revenue,
    get_revenue_overview,
)

REAL_XML_PATH = (
    Path(__file__).resolve().parents[2] / "data" / "shree_ganesh_polymers_tally.xml"
)


def test_zero_denominator_helpers_are_safe() -> None:
    """Zero denominators return None instead of raising ZeroDivisionError."""
    assert _safe_pct_change(Decimal("100.00"), Decimal("0.00")) is None
    assert _safe_share_pct(Decimal("100.00"), Decimal("0.00")) is None
    assert _safe_pct_change(Decimal("-50.00"), Decimal("200.00")) == Decimal("-25.00")
    assert _safe_share_pct(Decimal("50.00"), Decimal("200.00")) == Decimal("25.00")


def test_revenue_overview_matches_independent_xml_calculation() -> None:
    """Verify MySQL revenue overview reconciles 100% with independent XML totals."""
    parsed = parse_tally_xml_file(REAL_XML_PATH)
    xml_sales = [v for v in parsed.vouchers if v.voucher_type == "Sales"]
    xml_rev_excl_gst = sum((v.taxable_amount or Decimal("0")) for v in xml_sales)
    xml_gross_incl_gst = sum(-(v.gross_amount or Decimal("0")) for v in xml_sales)

    xml_monthly: dict[str, Decimal] = defaultdict(lambda: Decimal("0.00"))
    for v in xml_sales:
        assert v.voucher_date is not None
        xml_monthly[f"{v.voucher_date.year:04d}-{v.voucher_date.month:02d}"] += (
            v.taxable_amount or Decimal("0")
        )

    with get_session_factory()() as session:
        overview = get_revenue_overview(session, business_id=1)

    assert overview.total_revenue_excl_gst == xml_rev_excl_gst
    assert overview.gross_invoiced_sales_incl_gst == xml_gross_incl_gst
    assert overview.total_revenue_excl_gst < overview.gross_invoiced_sales_incl_gst
    assert overview.monthly_sum_reconciles is True
    assert overview.reconciliation_delta == Decimal("0.00")
    assert len(overview.monthly_sales) == 12
    assert [m.month for m in overview.monthly_sales] == sorted(xml_monthly.keys())
    assert overview.monthly_sales[0].growth_percent is None
    for m in overview.monthly_sales:
        assert m.revenue_excl_gst == xml_monthly[m.month]

    assert overview.highest_revenue_month is not None
    assert overview.lowest_revenue_month is not None
    assert overview.highest_revenue_month.month == "2026-10"
    assert overview.lowest_revenue_month.month == "2026-06"
    assert overview.revenue_volatility_percent == Decimal("7.81")


def test_customer_and_product_revenue_reconcile_to_total_sales() -> None:
    """Verify customer and product revenue sums match total Sales revenue (excl. GST)."""
    with get_session_factory()() as session:
        overview = get_revenue_overview(session, business_id=1)
        cust_res = get_customer_revenue(session, business_id=1)
        prod_res = get_product_revenue(session, business_id=1)

    assert len(cust_res.customers) == 12
    assert cust_res.total_revenue_excl_gst == overview.total_revenue_excl_gst
    assert sum((c.revenue_excl_gst for c in cust_res.customers), Decimal("0.00")) == (
        overview.total_revenue_excl_gst
    )
    assert cust_res.top_3_share_percent == Decimal("47.92")

    assert len(prod_res.products) == 6
    assert prod_res.reconciliation_delta == Decimal("0.00")
    assert prod_res.total_product_revenue_excl_gst == overview.total_revenue_excl_gst


def test_june_july_sales_decline_and_recovery_analysis() -> None:
    """Verify May -> June -> July decline metrics, contributions, and August recovery."""
    with get_session_factory()() as session:
        decline = analyze_june_july_sales_decline(session, business_id=1)

    assert decline.may_revenue == Decimal("5327640.00")
    assert decline.june_revenue == Decimal("4676652.50")
    assert decline.july_revenue == Decimal("4751200.00")
    assert decline.may_to_june_change_amount == Decimal("-650987.50")
    assert decline.may_to_june_change_percent == Decimal("-12.22")
    assert decline.june_to_july_change_amount == Decimal("74547.50")
    assert decline.june_to_july_change_percent == Decimal("1.59")
    assert decline.recovered_above_may_baseline is True
    assert decline.first_recovery_month == "2026-08"
    assert len(decline.customer_contributions) == 12
    assert len(decline.product_contributions) == 6
    assert len(decline.missing_evidence) >= 1


def test_date_filtering_scopes_sales_window() -> None:
    """Verify optional from_date and to_date filter Sales vouchers accurately."""
    with get_session_factory()() as session:
        q1 = get_revenue_overview(
            session,
            business_id=1,
            from_date=date(2026, 6, 1),
            to_date=date(2026, 6, 30),
        )
    assert len(q1.monthly_sales) == 1
    assert q1.monthly_sales[0].month == "2026-06"
    assert q1.total_revenue_excl_gst == Decimal("4676652.50")
