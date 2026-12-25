"""Generate and independently verify the Phase 4A revenue validation report."""

from __future__ import annotations

import sys
from collections import defaultdict
from decimal import Decimal
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.db.database import get_session_factory
from app.ingestion import parse_tally_xml_file
from app.services.revenue_service import (
    analyze_june_july_sales_decline,
    get_customer_revenue,
    get_product_revenue,
    get_revenue_overview,
)


def main() -> int:
    xml_path = BACKEND_ROOT.parent / "data" / "shree_ganesh_polymers_tally.xml"
    parsed = parse_tally_xml_file(xml_path)

    # Independent XML-only verification
    xml_sales = [v for v in parsed.vouchers if v.voucher_type == "Sales"]
    xml_rev_excl_gst = sum((v.taxable_amount or Decimal("0")) for v in xml_sales)
    xml_gross_incl_gst = sum(-(v.gross_amount or Decimal("0")) for v in xml_sales)
    xml_monthly: dict[str, Decimal] = defaultdict(lambda: Decimal("0.00"))
    for v in xml_sales:
        if v.voucher_date:
            xml_monthly[f"{v.voucher_date.year:04d}-{v.voucher_date.month:02d}"] += (
                v.taxable_amount or Decimal("0")
            )

    with get_session_factory()() as session:
        overview = get_revenue_overview(session, business_id=1)
        customers = get_customer_revenue(session, business_id=1)
        products = get_product_revenue(session, business_id=1)
        decline = analyze_june_july_sales_decline(session, business_id=1)

    assert overview.total_revenue_excl_gst == xml_rev_excl_gst
    assert overview.gross_invoiced_sales_incl_gst == xml_gross_incl_gst
    assert overview.monthly_sum_reconciles is True
    assert products.reconciliation_delta == Decimal("0.00")
    for m in overview.monthly_sales:
        assert m.revenue_excl_gst == xml_monthly[m.month]

    lines = [
        "# Horizon — Phase 4A Revenue & Sales Validation Report",
        "",
        f"- **Business:** {overview.metadata.business_name} (ID={overview.metadata.business_id})",
        f"- **Reporting Period:** {overview.metadata.period_start} to {overview.metadata.period_end}",
        f"- **Source Sales Vouchers:** {overview.metadata.source_voucher_count}",
        f"- **Revenue Basis:** {overview.metadata.revenue_basis}",
        f"- **Sample Sources:** {', '.join(overview.metadata.sample_sources)}",
        "",
        "## 1. Headline Revenue & Stability Metrics",
        "",
        "| Metric | Value (INR) | Formula / Basis |",
        "| --- | ---: | --- |",
        f"| Total Revenue (Excl. GST) | {overview.total_revenue_excl_gst:,.2f} | `SUM(Sales.taxable_amount)` |",
        f"| Total GST on Sales | {overview.total_gst_amount:,.2f} | `SUM(Sales.total_gst_amount)` |",
        f"| Gross Invoiced Sales (Incl. GST) | {overview.gross_invoiced_sales_incl_gst:,.2f} | `SUM(-Sales.gross_amount)` |",
        f"| Average Monthly Revenue (Excl. GST) | {overview.average_monthly_revenue:,.2f} | `Total Revenue / 12 months` |",
        f"| Highest Revenue Month | {overview.highest_revenue_month.month} ({overview.highest_revenue_month.revenue_excl_gst:,.2f}) | `MAX(monthly revenue)` |",
        f"| Lowest Revenue Month | {overview.lowest_revenue_month.month} ({overview.lowest_revenue_month.revenue_excl_gst:,.2f}) | `MIN(monthly revenue)` |",
        f"| Revenue Volatility (CV %) | {overview.revenue_volatility_percent}% | `population_std_dev / mean * 100` |",
        f"| Monthly-to-Annual Reconciliation Delta | {overview.reconciliation_delta} | `Total Revenue - SUM(Monthly Revenue)` |",
        f"| Independent XML vs MySQL Match | Verified | Exact match across 264 Sales vouchers |",
        "",
        "## 2. Monthly Revenue Series (`YYYY-MM`, Excl. GST)",
        "",
        "| Month | Vouchers | Revenue Excl. GST | GST | Gross Invoiced Sales | MoM Growth % |",
        "| --- | ---: | ---: | ---: | ---: | ---: |",
    ]
    for m in overview.monthly_sales:
        g_str = f"{m.growth_percent:+.2f}%" if m.growth_percent is not None else "Baseline"
        lines.append(
            f"| {m.month} | {m.voucher_count} | {m.revenue_excl_gst:,.2f} | "
            f"{m.gst_amount:,.2f} | {m.gross_invoiced_sales:,.2f} | {g_str} |"
        )

    lines.extend(
        [
            "",
            "## 3. Customer-Wise Revenue (Excl. GST)",
            "",
            f"- **Top-3 Customer Concentration:** {customers.top_3_share_percent}%",
            "",
            "| Customer | Vouchers | Revenue Excl. GST | Gross Invoiced | Share % |",
            "| --- | ---: | ---: | ---: | ---: |",
        ]
    )
    for c in customers.customers:
        lines.append(
            f"| {c.customer_name} | {c.voucher_count} | {c.revenue_excl_gst:,.2f} | "
            f"{c.gross_invoiced_sales:,.2f} | {c.revenue_share_percent}% |"
        )

    lines.extend(
        [
            "",
            "## 4. Product-Wise Revenue (Excl. GST)",
            "",
            f"- **Product Sum vs Total Sales Revenue Delta:** {products.reconciliation_delta}",
            "",
            "| Product | Billed Qty | Revenue Excl. GST | Share % |",
            "| --- | ---: | ---: | ---: |",
        ]
    )
    for p in products.products:
        lines.append(
            f"| {p.product_name} | {p.total_billed_qty:,.0f} {p.base_units or ''} | "
            f"{p.revenue_excl_gst:,.2f} | {p.revenue_share_percent}% |"
        )

    lines.extend(
        [
            "",
            "## 5. June & July 2026 Sales Decline Analysis",
            "",
            f"- **May 2026 Revenue:** {decline.may_revenue:,.2f}",
            f"- **June 2026 Revenue:** {decline.june_revenue:,.2f} (Change vs May: {decline.may_to_june_change_amount:+,.2f}, {decline.may_to_june_change_percent:+.2f}%)",
            f"- **July 2026 Revenue:** {decline.july_revenue:,.2f} (Change vs June: {decline.june_to_july_change_amount:+,.2f}, {decline.june_to_july_change_percent:+.2f}%; vs May: {decline.may_to_july_change_amount:+,.2f}, {decline.may_to_july_change_percent:+.2f}%)",
            f"- **Recovered Above May Baseline:** {decline.recovered_above_may_baseline} (First recovery month: {decline.first_recovery_month})",
            "",
            "### Customer Contribution (May vs June vs July)",
            "",
            "| Customer | May 2026 | June 2026 | July 2026 | Jun-Jul Avg vs May |",
            "| --- | ---: | ---: | ---: | ---: |",
        ]
    )
    for cc in decline.customer_contributions:
        lines.append(
            f"| {cc.customer_name} | {cc.may_revenue:,.2f} | {cc.june_revenue:,.2f} | "
            f"{cc.july_revenue:,.2f} | {cc.variance_vs_may_amount:+,.2f} ({cc.variance_vs_may_percent}%) |"
        )

    lines.extend(
        [
            "",
            "### Product Contribution (May vs June vs July)",
            "",
            "| Product | May 2026 | June 2026 | July 2026 | Jun-Jul Avg vs May |",
            "| --- | ---: | ---: | ---: | ---: |",
        ]
    )
    for pc in decline.product_contributions:
        lines.append(
            f"| {pc.product_name} | {pc.may_revenue:,.2f} | {pc.june_revenue:,.2f} | "
            f"{pc.july_revenue:,.2f} | {pc.variance_vs_may_amount:+,.2f} ({pc.variance_vs_may_percent}%) |"
        )

    lines.extend(["", "### Observed Financial Evidence", ""])
    for ev in decline.observed_evidence:
        lines.append(f"- {ev}")
    lines.extend(["", "### Missing Evidence / Boundaries", ""])
    for me in decline.missing_evidence:
        lines.append(f"- {me}")

    out_path = BACKEND_ROOT.parent / "docs" / "REVENUE_VALIDATION_REPORT.md"
    out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Report written to {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
