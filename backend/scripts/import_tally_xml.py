"""CLI command to import a validated Tally XML file into MySQL idempotently."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.db.database import get_session_factory
from app.ingestion.importer import ImportVerificationReport, import_tally_xml_to_db


def format_import_report(r: ImportVerificationReport) -> str:
    """Format post-import comparison and reconciliation report."""
    lines = [
        "=== TALLY XML MYSQL IMPORT REPORT ===",
        f"Business              : {r.business_name} (id={r.business_id})",
        f"Import Batch ID       : {r.import_batch_id}",
        f"Import Status         : {r.status}",
        f"Source SHA-256        : {r.file_sha256}",
        "",
        "Parsed vs Stored Comparison:",
        f"  Vouchers            : parsed={r.parsed_vouchers} | stored={r.stored_vouchers}",
        f"  Ledger Entries      : parsed={r.parsed_ledger_entries} | stored={r.stored_ledger_entries}",
        f"  Bill Allocations    : parsed={r.parsed_bill_allocations} | stored={r.stored_bill_allocations}",
        f"  Sales Gross Total   : parsed={r.parsed_sales_gross} | stored={r.stored_sales_gross}",
        f"  Purchase Gross Total: parsed={r.parsed_purchase_gross} | stored={r.stored_purchase_gross}",
        f"  Receipt Total       : parsed={r.parsed_receipt_total} | stored={r.stored_receipt_total}",
        f"  Payment Total       : parsed={r.parsed_payment_total} | stored={r.stored_payment_total}",
        f"  Ledger Opening Sum  : parsed={r.parsed_ledger_opening_sum} | stored={r.stored_ledger_opening_sum}",
        f"  Stock Opening Sum   : parsed={r.parsed_stock_opening_sum} | stored={r.stored_stock_opening_sum}",
        f"  Unbalanced Vouchers : parsed={r.parsed_unbalanced_vouchers} | stored={r.stored_unbalanced_vouchers}",
        f"  All Checks Match    : {r.all_counts_match}",
        "",
        f"Reconciliation Warnings ({len(r.reconciliation_warnings)}):",
    ]
    for w in r.reconciliation_warnings:
        lines.append(f"  {w}")
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Import a Tally XML file into the Horizon MySQL database."
    )
    parser.add_argument(
        "xml_path",
        help="Path to the Tally XML file to import.",
    )
    args = parser.parse_args()

    session_factory = get_session_factory()
    with session_factory() as session:
        report = import_tally_xml_to_db(session, args.xml_path)

    print(format_import_report(report))
    return 0 if report.all_counts_match else 1


if __name__ == "__main__":
    raise SystemExit(main())
