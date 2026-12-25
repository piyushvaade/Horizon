"""CLI inspection and validation report script for Tally XML datasets."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.ingestion import TallyParseResult, parse_tally_xml_file


def format_validation_summary(result: TallyParseResult) -> str:
    """Format a human-readable validation report from a TallyParseResult."""
    r = result.validation_report
    lines: list[str] = [
        "=== TALLY XML VALIDATION REPORT ===",
        f"Company Name        : {r.company_name or 'N/A'}",
        (
            "Reporting Period    : "
            f"{r.reporting_period.start_date} to {r.reporting_period.end_date}"
        ),
        f"Total TALLYMESSAGE  : {r.total_messages}",
        "",
        "Voucher Counts by Type:",
    ]
    for vtype, count in r.voucher_counts_by_type.items():
        lines.append(f"  - {vtype}: {count}")

    lines.append("")
    lines.append("Ledger Counts by Group:")
    for group, count in r.ledger_counts_by_group.items():
        lines.append(f"  - {group}: {count}")

    lines.extend(
        [
            "",
            f"Customer Count      : {r.customer_count}",
            f"Supplier Count      : {r.supplier_count}",
            f"Inventory Item Count: {r.inventory_item_count}",
            f"Bill Allocation Cnt : {r.bill_allocation_count}",
            f"  By Type           : {r.bill_allocation_counts_by_type}",
            "",
            "Data Quality & Reconciliation:",
            f"  Missing Fields         : {r.missing_field_count}",
            f"  Duplicate Records      : {r.duplicate_record_count}",
            f"  Malformed/Unsupported  : {r.malformed_record_count}",
            f"  Unbalanced Vouchers    : {r.unbalanced_voucher_count}",
            f"  Ledger Opening Sum     : {r.ledger_opening_balance_sum}",
            f"  Stock Opening Val Sum  : {r.stock_opening_value_sum}",
            f"  Stock Closing Val Sum  : {r.stock_closing_value_sum}",
            f"  Total Issues Recorded  : {len(r.issues)}",
        ]
    )

    if r.issues:
        lines.append("")
        lines.append("Issues / Reconciliation Warnings:")
        for issue in r.issues:
            lines.append(
                f"  [{issue.severity.value.upper()}] {issue.code}: {issue.message}"
            )

    return "\n".join(lines)


def main() -> int:
    default_xml = BACKEND_ROOT.parent / "data" / "shree_ganesh_polymers_tally.xml"
    parser = argparse.ArgumentParser(description="Inspect and validate a Tally XML file.")
    parser.add_argument(
        "xml_path",
        nargs="?",
        default=str(default_xml),
        help="Path to the Tally XML file.",
    )
    parser.add_argument(
        "--json-out",
        default=None,
        help="Optional path to write the full JSON validation report.",
    )
    args = parser.parse_args()

    result = parse_tally_xml_file(args.xml_path)
    print(format_validation_summary(result))

    if args.json_out:
        out_path = Path(args.json_out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(
            result.validation_report.model_dump_json(indent=2),
            encoding="utf-8",
        )
        print(f"\nJSON validation report written to: {out_path}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
