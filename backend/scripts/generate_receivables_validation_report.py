"""Generate Phase 4B customer receivables and concentration validation report."""

from __future__ import annotations

import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.db.database import get_session_factory
from app.services.receivables_service import (
    analyze_customer_receivables,
    get_customer_concentration,
)


def main() -> int:
    with get_session_factory()() as session:
        rec = analyze_customer_receivables(session, business_id=1)
        conc = get_customer_concentration(session, business_id=1, top_n=3)

    assert rec.reconciles_with_ledger is True

    lines = [
        "# Horizon — Phase 4B Customer Receivables & Concentration Report",
        "",
        f"- **Business:** {rec.business_name} (ID={rec.business_id})",
        f"- **Cutoff Date:** {rec.cutoff_date}",
        f"- **Reconciles With Customer Ledgers:** {rec.reconciles_with_ledger} (delta={rec.reconciliation_delta})",
        "",
        "## 1. Business Receivables Summary",
        "",
        "| Metric | Value |",
        "| --- | ---: |",
        f"| Total Customer Invoices (Incl. GST) | INR {rec.total_invoiced_incl_gst:,.2f} |",
        f"| Total Allocated Customer Receipts | INR {rec.total_allocated_receipts:,.2f} |",
        f"| Total Unallocated Receipts / Advances | INR {rec.total_unallocated_receipts:,.2f} |",
        f"| Total Business Receivables (Ledger) | INR {rec.total_ledger_receivables:,.2f} |",
        f"| Outstanding Invoices Count | {rec.outstanding_invoice_count} |",
        f"| Oldest Unpaid Invoice Age | {rec.oldest_unpaid_invoice_age_days} days |",
        f"| Weighted Average Payment Duration | {rec.average_payment_days} days |",
        "",
        "## 2. Receivables Ageing Buckets (Invoice Age Basis)",
        "",
        "| Bucket | Outstanding (INR) | Invoices | Share % |",
        "| --- | ---: | ---: | ---: |",
    ]
    for b in rec.ageing_buckets:
        lines.append(
            f"| {b.bucket} | {b.amount:,.2f} | {b.invoice_count} | {b.share_percent}% |"
        )

    lines.extend(
        [
            "",
            "## 3. Customer-Level Receivables & Collection Priority",
            "",
            "| Customer | Open Inv / Total | Invoiced (Incl. GST) | Allocated Receipts | Outstanding (INR) | Oldest Age | Avg Pay Days | Priority |",
            "| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
        ]
    )
    for c in rec.customers:
        age_str = f"{c.oldest_unpaid_invoice_age_days}d" if c.oldest_unpaid_invoice_age_days is not None else "N/A"
        pay_str = f"{c.average_payment_days}d" if c.average_payment_days is not None else "N/A"
        lines.append(
            f"| {c.customer_name} | {c.outstanding_invoice_count}/{c.invoice_count} | "
            f"{c.total_invoiced_incl_gst:,.2f} | {c.total_allocated_receipts:,.2f} | "
            f"{c.net_ledger_receivable:,.2f} | {age_str} | {pay_str} | {c.collection_priority.value.upper()} |"
        )

    lines.extend(
        [
            "",
            f"## 4. Top-{conc.top_n} Customer Concentration (Revenue Excl. GST)",
            "",
            f"- **Total Revenue (Excl. GST):** INR {conc.total_revenue_excl_gst:,.2f}",
            f"- **Top-{conc.top_n} Combined Share:** {conc.top_n_share_percent}%",
            "",
            "| Rank | Customer | Revenue Excl. GST | Share % |",
            "| ---: | --- | ---: | ---: |",
        ]
    )
    for idx, tc in enumerate(conc.top_customers, start=1):
        lines.append(
            f"| {idx} | {tc.customer_name} | {tc.revenue_excl_gst:,.2f} | {tc.revenue_share_percent}% |"
        )

    lines.extend(["", "## 5. Assumptions & Sources", ""])
    for a in rec.assumptions:
        lines.append(f"- {a}")
    lines.append(f"- **Sample Sources:** {', '.join(rec.sources)}")

    out_path = BACKEND_ROOT.parent / "docs" / "RECEIVABLES_VALIDATION_REPORT.md"
    out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    print(f"Report written to {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
