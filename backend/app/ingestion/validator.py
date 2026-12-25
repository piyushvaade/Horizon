"""Accounting validation and reconciliation report builder for Tally XML data."""

from __future__ import annotations

from collections import Counter
from decimal import Decimal

from app.ingestion.models import (
    IssueSeverity,
    LedgerMaster,
    ParsedVoucher,
    ReportingPeriod,
    StockItem,
    TallyValidationReport,
    ValidationIssue,
)

CUSTOMER_PARENT_GROUP = "Sundry Debtors"
SUPPLIER_PARENT_GROUP = "Sundry Creditors"


def build_validation_report(
    company_name: str | None,
    total_messages: int,
    ledgers: list[LedgerMaster],
    stock_items: list[StockItem],
    vouchers: list[ParsedVoucher],
    parser_issues: list[ValidationIssue],
) -> TallyValidationReport:
    """Validate parsed Tally masters and vouchers and produce a reconciliation report."""
    issues: list[ValidationIssue] = list(parser_issues)

    ledger_by_name: dict[str, LedgerMaster] = {}
    ledger_counts_by_group: Counter[str] = Counter()
    ledger_opening_balance_sum = Decimal("0.00")

    for ledger in ledgers:
        if ledger.name in ledger_by_name:
            issues.append(
                ValidationIssue(
                    severity=IssueSeverity.WARNING,
                    code="DUPLICATE_LEDGER",
                    category="duplicate_record",
                    message=f"Duplicate ledger master '{ledger.name}'.",
                    xml_record_index=ledger.xml_record_index,
                    xml_line=ledger.xml_line,
                    ledger_name=ledger.name,
                )
            )
        ledger_by_name[ledger.name] = ledger
        group_key = ledger.parent_group or "Unspecified"
        ledger_counts_by_group[group_key] += 1
        ledger_opening_balance_sum += ledger.opening_balance

    stock_by_name: dict[str, StockItem] = {}
    stock_opening_value_sum = Decimal("0.00")
    stock_closing_value_sum = Decimal("0.00")

    for item in stock_items:
        if item.name in stock_by_name:
            issues.append(
                ValidationIssue(
                    severity=IssueSeverity.WARNING,
                    code="DUPLICATE_STOCKITEM",
                    category="duplicate_record",
                    message=f"Duplicate stock item master '{item.name}'.",
                    xml_record_index=item.xml_record_index,
                    xml_line=item.xml_line,
                )
            )
        stock_by_name[item.name] = item
        if item.opening_value is not None:
            stock_opening_value_sum += item.opening_value
        if item.closing_value is not None:
            stock_closing_value_sum += item.closing_value

    combined_opening_delta = ledger_opening_balance_sum + stock_opening_value_sum
    if combined_opening_delta != Decimal("0.00"):
        issues.append(
            ValidationIssue(
                severity=IssueSeverity.WARNING,
                code="OPENING_BALANCE_IMBALANCE",
                category="reconciliation",
                message=(
                    "Opening ledger balances plus opening stock values do not net to zero "
                    f"(ledger_ob={ledger_opening_balance_sum}, stock_ob={stock_opening_value_sum}, "
                    f"net_delta={combined_opening_delta})."
                ),
                amount_delta=combined_opening_delta,
            )
        )

    voucher_counts_by_type: Counter[str] = Counter()
    bill_allocation_counts_by_type: Counter[str] = Counter()
    bill_allocation_count = 0
    unbalanced_voucher_count = 0

    new_ref_bills: set[str] = set()
    agst_ref_bills: list[tuple[str, ParsedVoucher]] = []

    dates = [v.voucher_date for v in vouchers if v.voucher_date is not None]
    reporting_period = ReportingPeriod(
        start_date=min(dates) if dates else None,
        end_date=max(dates) if dates else None,
    )

    for voucher in vouchers:
        voucher_counts_by_type[voucher.voucher_type] += 1

        if not voucher.is_balanced:
            unbalanced_voucher_count += 1
            issues.append(
                ValidationIssue(
                    severity=IssueSeverity.WARNING,
                    code="UNBALANCED_VOUCHER",
                    category="reconciliation",
                    message=(
                        f"Voucher {voucher.voucher_type} {voucher.voucher_number} "
                        f"on {voucher.date_raw} has non-zero balance delta {voucher.net_balance_delta}."
                    ),
                    xml_record_index=voucher.xml_record_index,
                    xml_line=voucher.xml_line,
                    voucher_type=voucher.voucher_type,
                    voucher_number=voucher.voucher_number,
                    amount_delta=voucher.net_balance_delta,
                )
            )

        for entry in voucher.ledger_entries:
            if entry.ledger_name and entry.ledger_name not in ledger_by_name:
                issues.append(
                    ValidationIssue(
                        severity=IssueSeverity.WARNING,
                        code="UNKNOWN_LEDGER_REF",
                        category="reconciliation",
                        message=(
                            f"Voucher {voucher.voucher_type} {voucher.voucher_number} references "
                            f"undeclared ledger '{entry.ledger_name}'."
                        ),
                        xml_record_index=voucher.xml_record_index,
                        xml_line=voucher.xml_line,
                        voucher_type=voucher.voucher_type,
                        voucher_number=voucher.voucher_number,
                        ledger_name=entry.ledger_name,
                    )
                )

            for bill in entry.bill_allocations:
                bill_allocation_count += 1
                bill_allocation_counts_by_type[bill.bill_type] += 1
                if bill.bill_type == "New Ref":
                    new_ref_bills.add(bill.bill_name)
                elif bill.bill_type == "Agst Ref":
                    agst_ref_bills.append((bill.bill_name, voucher))

        for inv in voucher.inventory_entries:
            if inv.stock_item_name and inv.stock_item_name not in stock_by_name:
                issues.append(
                    ValidationIssue(
                        severity=IssueSeverity.WARNING,
                        code="UNKNOWN_STOCKITEM_REF",
                        category="reconciliation",
                        message=(
                            f"Voucher {voucher.voucher_type} {voucher.voucher_number} references "
                            f"undeclared stock item '{inv.stock_item_name}'."
                        ),
                        xml_record_index=voucher.xml_record_index,
                        xml_line=voucher.xml_line,
                        voucher_type=voucher.voucher_type,
                        voucher_number=voucher.voucher_number,
                    )
                )
            for acc in inv.accounting_allocations:
                if acc.ledger_name and acc.ledger_name not in ledger_by_name:
                    issues.append(
                        ValidationIssue(
                            severity=IssueSeverity.WARNING,
                            code="UNKNOWN_LEDGER_REF",
                            category="reconciliation",
                            message=(
                                f"Inventory allocation in {voucher.voucher_type} {voucher.voucher_number} "
                                f"references undeclared ledger '{acc.ledger_name}'."
                            ),
                            xml_record_index=voucher.xml_record_index,
                            xml_line=voucher.xml_line,
                            voucher_type=voucher.voucher_type,
                            voucher_number=voucher.voucher_number,
                            ledger_name=acc.ledger_name,
                        )
                    )

    for bill_name, voucher in agst_ref_bills:
        if bill_name not in new_ref_bills:
            issues.append(
                ValidationIssue(
                    severity=IssueSeverity.INFO,
                    code="PRIOR_OR_UNMATCHED_BILL_REF",
                    category="reconciliation",
                    message=(
                        f"Agst Ref '{bill_name}' in {voucher.voucher_type} {voucher.voucher_number} "
                        "has no matching New Ref in this dataset (likely prior-period bill)."
                    ),
                    xml_record_index=voucher.xml_record_index,
                    xml_line=voucher.xml_line,
                    voucher_type=voucher.voucher_type,
                    voucher_number=voucher.voucher_number,
                )
            )

    malformed_record_count = sum(1 for i in issues if i.category == "malformed_record")
    duplicate_record_count = sum(1 for i in issues if i.category == "duplicate_record")
    missing_field_count = sum(1 for i in issues if i.category == "missing_field")

    return TallyValidationReport(
        company_name=company_name,
        reporting_period=reporting_period,
        total_messages=total_messages,
        voucher_counts_by_type=dict(sorted(voucher_counts_by_type.items())),
        ledger_counts_by_group=dict(sorted(ledger_counts_by_group.items())),
        customer_count=ledger_counts_by_group.get(CUSTOMER_PARENT_GROUP, 0),
        supplier_count=ledger_counts_by_group.get(SUPPLIER_PARENT_GROUP, 0),
        inventory_item_count=len(stock_items),
        bill_allocation_count=bill_allocation_count,
        bill_allocation_counts_by_type=dict(sorted(bill_allocation_counts_by_type.items())),
        unbalanced_voucher_count=unbalanced_voucher_count,
        malformed_record_count=malformed_record_count,
        duplicate_record_count=duplicate_record_count,
        missing_field_count=missing_field_count,
        ledger_opening_balance_sum=ledger_opening_balance_sum,
        stock_opening_value_sum=stock_opening_value_sum,
        stock_closing_value_sum=stock_closing_value_sum,
        issues=issues,
    )
