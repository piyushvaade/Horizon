"""Secure lxml-based Tally XML parser preserving signed accounting records."""

from __future__ import annotations

import re
from collections import Counter
from datetime import date, datetime
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Optional

from lxml import etree

from app.ingestion.models import (
    AccountingAllocation,
    BalanceSide,
    BillAllocation,
    CompanyInfo,
    GstBreakdown,
    InventoryEntry,
    IssueSeverity,
    LedgerEntry,
    LedgerMaster,
    LoanRepaymentBreakdown,
    ParsedVoucher,
    StockItem,
    TallyParseResult,
    ValidationIssue,
)
from app.ingestion.validator import build_validation_report

_QTY_RE = re.compile(r"^\s*([+-]?\d+(?:\.\d+)?)\s*(.*)$")
_RATE_RE = re.compile(r"^\s*([+-]?\d+(?:\.\d+)?)\s*(?:/\s*(.+))?$")
_DTD_OR_ENTITY_RE = re.compile(rb"<!(?:DOCTYPE|ENTITY)\b", re.IGNORECASE)

LOAN_LIABILITY_GROUPS = {"Secured Loans", "Unsecured Loans", "Loans (Liability)"}
REVENUE_AND_PURCHASE_GROUPS = {"Sales Accounts", "Purchase Accounts"}


class TallyXMLParseError(Exception):
    """Raised when the input XML is malformed or violates security constraints."""


def create_secure_xml_parser() -> etree.XMLParser:
    """Create a hardened lxml XMLParser with external entities and network disabled."""
    return etree.XMLParser(
        resolve_entities=False,
        no_network=True,
        dtd_validation=False,
        load_dtd=False,
        huge_tree=False,
    )


def _balance_side(amount: Decimal) -> BalanceSide:
    if amount < Decimal("0"):
        return BalanceSide.DEBIT
    if amount > Decimal("0"):
        return BalanceSide.CREDIT
    return BalanceSide.ZERO


def _parse_decimal(
    raw: Optional[str],
    issues: list[ValidationIssue],
    field_name: str,
    record_index: int,
    xml_line: Optional[int],
    voucher_type: Optional[str] = None,
    voucher_number: Optional[str] = None,
) -> Optional[Decimal]:
    if raw is None or not raw.strip():
        issues.append(
            ValidationIssue(
                severity=IssueSeverity.ERROR,
                code="MISSING_NUMERIC_FIELD",
                category="missing_field",
                message=f"Missing required numeric field '{field_name}'.",
                xml_record_index=record_index,
                xml_line=xml_line,
                voucher_type=voucher_type,
                voucher_number=voucher_number,
            )
        )
        return None
    cleaned = raw.strip().replace(",", "")
    try:
        return Decimal(cleaned)
    except InvalidOperation:
        issues.append(
            ValidationIssue(
                severity=IssueSeverity.ERROR,
                code="MALFORMED_NUMERIC_FIELD",
                category="malformed_record",
                message=f"Invalid numeric value '{raw}' in '{field_name}'.",
                xml_record_index=record_index,
                xml_line=xml_line,
                voucher_type=voucher_type,
                voucher_number=voucher_number,
            )
        )
        return None


def _parse_qty(raw: Optional[str]) -> Optional[Decimal]:
    if not raw or not raw.strip():
        return None
    match = _QTY_RE.match(raw)
    if not match:
        return None
    try:
        return Decimal(match.group(1))
    except InvalidOperation:
        return None


def _parse_rate(raw: Optional[str]) -> tuple[Optional[Decimal], Optional[str]]:
    if not raw or not raw.strip():
        return None, None
    match = _RATE_RE.match(raw)
    if not match:
        return None, None
    try:
        rate_val = Decimal(match.group(1))
    except InvalidOperation:
        return None, None
    unit = match.group(2).strip() if match.group(2) else None
    return rate_val, unit


def _parse_tally_date(
    raw: Optional[str],
    issues: list[ValidationIssue],
    record_index: int,
    xml_line: Optional[int],
    voucher_type: Optional[str],
    voucher_number: Optional[str],
) -> Optional[date]:
    if not raw or not raw.strip():
        issues.append(
            ValidationIssue(
                severity=IssueSeverity.ERROR,
                code="MISSING_VOUCHER_DATE",
                category="missing_field",
                message="Voucher is missing required <DATE> element.",
                xml_record_index=record_index,
                xml_line=xml_line,
                voucher_type=voucher_type,
                voucher_number=voucher_number,
            )
        )
        return None
    try:
        return datetime.strptime(raw.strip(), "%Y%m%d").date()
    except ValueError:
        issues.append(
            ValidationIssue(
                severity=IssueSeverity.ERROR,
                code="MALFORMED_VOUCHER_DATE",
                category="malformed_record",
                message=f"Invalid Tally date '{raw}' (expected YYYYMMDD).",
                xml_record_index=record_index,
                xml_line=xml_line,
                voucher_type=voucher_type,
                voucher_number=voucher_number,
            )
        )
        return None


def _parse_bool_yes_no(raw: Optional[str]) -> Optional[bool]:
    if raw is None:
        return None
    val = raw.strip().lower()
    if val == "yes":
        return True
    if val == "no":
        return False
    return None


def _parse_ledger(
    elem: etree._Element,
    record_index: int,
    issues: list[ValidationIssue],
) -> Optional[LedgerMaster]:
    xml_line = elem.sourceline
    name = (elem.get("NAME") or elem.findtext("NAME") or "").strip()
    if not name:
        issues.append(
            ValidationIssue(
                severity=IssueSeverity.ERROR,
                code="MISSING_LEDGER_NAME",
                category="missing_field",
                message="LEDGER record is missing NAME attribute/element.",
                xml_record_index=record_index,
                xml_line=xml_line,
            )
        )
        return None

    parent_raw = elem.findtext("PARENT")
    parent_group = parent_raw.strip() if parent_raw and parent_raw.strip() else None
    if not parent_group:
        issues.append(
            ValidationIssue(
                severity=IssueSeverity.WARNING,
                code="MISSING_LEDGER_PARENT",
                category="missing_field",
                message=f"Ledger '{name}' is missing <PARENT> group.",
                xml_record_index=record_index,
                xml_line=xml_line,
                ledger_name=name,
            )
        )

    ob_raw = elem.findtext("OPENINGBALANCE")
    opening_balance = Decimal("0.00")
    if ob_raw is not None and ob_raw.strip():
        parsed_ob = _parse_decimal(
            ob_raw, issues, "OPENINGBALANCE", record_index, xml_line
        )
        if parsed_ob is not None:
            opening_balance = parsed_ob

    return LedgerMaster(
        name=name,
        parent_group=parent_group,
        action=elem.get("ACTION"),
        opening_balance=opening_balance,
        opening_balance_side=_balance_side(opening_balance),
        xml_record_index=record_index,
        xml_line=xml_line,
    )


def _parse_stock_item(
    elem: etree._Element,
    record_index: int,
    issues: list[ValidationIssue],
) -> Optional[StockItem]:
    xml_line = elem.sourceline
    name = (elem.get("NAME") or elem.findtext("NAME") or "").strip()
    if not name:
        issues.append(
            ValidationIssue(
                severity=IssueSeverity.ERROR,
                code="MISSING_STOCKITEM_NAME",
                category="missing_field",
                message="STOCKITEM record is missing NAME attribute/element.",
                xml_record_index=record_index,
                xml_line=xml_line,
            )
        )
        return None

    base_units_raw = elem.findtext("BASEUNITS")
    ob_raw = elem.findtext("OPENINGBALANCE")
    ov_raw = elem.findtext("OPENINGVALUE")
    cb_raw = elem.findtext("CLOSINGBALANCE")
    cv_raw = elem.findtext("CLOSINGVALUE")

    opening_value = (
        _parse_decimal(ov_raw, issues, "OPENINGVALUE", record_index, xml_line)
        if ov_raw is not None and ov_raw.strip()
        else None
    )
    closing_value = (
        _parse_decimal(cv_raw, issues, "CLOSINGVALUE", record_index, xml_line)
        if cv_raw is not None and cv_raw.strip()
        else None
    )

    return StockItem(
        name=name,
        base_units=base_units_raw.strip() if base_units_raw else None,
        action=elem.get("ACTION"),
        opening_qty_raw=ob_raw.strip() if ob_raw else None,
        opening_qty=_parse_qty(ob_raw),
        opening_value=opening_value,
        closing_qty_raw=cb_raw.strip() if cb_raw else None,
        closing_qty=_parse_qty(cb_raw),
        closing_value=closing_value,
        xml_record_index=record_index,
        xml_line=xml_line,
    )


def _compute_gst_breakdown(
    ledger_entries: list[LedgerEntry],
    ledger_groups: dict[str, Optional[str]],
) -> GstBreakdown:
    cgst = Decimal("0.00")
    sgst = Decimal("0.00")
    igst = Decimal("0.00")
    gst_ledgers: list[str] = []

    for entry in ledger_entries:
        upper = entry.ledger_name.upper()
        group = ledger_groups.get(entry.ledger_name)
        is_gst_ledger = (
            "CGST" in upper
            or "SGST" in upper
            or "IGST" in upper
            or (group == "Duties & Taxes" and "GST" in upper)
        )
        if not is_gst_ledger:
            continue
        gst_ledgers.append(entry.ledger_name)
        if "CGST" in upper:
            cgst += entry.amount
        elif "SGST" in upper:
            sgst += entry.amount
        elif "IGST" in upper:
            igst += entry.amount

    return GstBreakdown(
        cgst_amount=cgst,
        sgst_amount=sgst,
        igst_amount=igst,
        total_gst=cgst + sgst + igst,
        gst_ledgers=gst_ledgers,
    )


def _compute_loan_repayment(
    voucher_type: str,
    ledger_entries: list[LedgerEntry],
    ledger_groups: dict[str, Optional[str]],
) -> Optional[LoanRepaymentBreakdown]:
    if voucher_type not in {"Payment", "Journal"}:
        return None

    principal = Decimal("0.00")
    interest = Decimal("0.00")
    loan_ledgers: list[str] = []
    interest_ledgers: list[str] = []

    for entry in ledger_entries:
        group = ledger_groups.get(entry.ledger_name)
        lower = entry.ledger_name.lower()
        if group in LOAN_LIABILITY_GROUPS or "term loan" in lower and "interest" not in lower:
            principal += entry.amount
            loan_ledgers.append(entry.ledger_name)
        elif "interest" in lower and "loan" in lower:
            interest += entry.amount
            interest_ledgers.append(entry.ledger_name)

    if not loan_ledgers and not interest_ledgers:
        return None

    return LoanRepaymentBreakdown(
        principal_amount=principal,
        interest_amount=interest,
        total_repayment=principal + interest,
        loan_ledgers=loan_ledgers,
        interest_ledgers=interest_ledgers,
    )


def _parse_voucher(
    elem: etree._Element,
    record_index: int,
    voucher_key_counts: Counter[tuple[str, str]],
    ledger_groups: dict[str, Optional[str]],
    issues: list[ValidationIssue],
) -> ParsedVoucher:
    xml_line = elem.sourceline
    vch_type_attr = elem.get("VCHTYPE")
    vtype_raw = elem.findtext("VOUCHERTYPENAME")
    voucher_type = (vtype_raw or vch_type_attr or "Unknown").strip()
    if not vtype_raw or not vtype_raw.strip():
        issues.append(
            ValidationIssue(
                severity=IssueSeverity.WARNING,
                code="MISSING_VOUCHER_TYPE",
                category="missing_field",
                message="Voucher is missing <VOUCHERTYPENAME>; fell back to VCHTYPE/Unknown.",
                xml_record_index=record_index,
                xml_line=xml_line,
                voucher_type=voucher_type,
            )
        )

    vnum_raw = elem.findtext("VOUCHERNUMBER")
    voucher_number = vnum_raw.strip() if vnum_raw and vnum_raw.strip() else f"MISSING-{record_index}"
    if not vnum_raw or not vnum_raw.strip():
        issues.append(
            ValidationIssue(
                severity=IssueSeverity.WARNING,
                code="MISSING_VOUCHER_NUMBER",
                category="missing_field",
                message=f"{voucher_type} voucher at record {record_index} is missing <VOUCHERNUMBER>.",
                xml_record_index=record_index,
                xml_line=xml_line,
                voucher_type=voucher_type,
                voucher_number=voucher_number,
            )
        )

    key = (voucher_type, voucher_number)
    voucher_key_counts[key] += 1
    occurrence = voucher_key_counts[key]
    composite_key = f"{voucher_type}::{voucher_number}#{occurrence}"
    if occurrence > 1:
        issues.append(
            ValidationIssue(
                severity=IssueSeverity.WARNING,
                code="DUPLICATE_VOUCHER_NUMBER",
                category="duplicate_record",
                message=(
                    f"Duplicate voucher ({voucher_type}, {voucher_number}) occurrence #{occurrence} "
                    f"at record {record_index}; disambiguated as '{composite_key}'."
                ),
                xml_record_index=record_index,
                xml_line=xml_line,
                voucher_type=voucher_type,
                voucher_number=voucher_number,
            )
        )

    date_raw = elem.findtext("DATE")
    voucher_date = _parse_tally_date(
        date_raw, issues, record_index, xml_line, voucher_type, voucher_number
    )
    party_raw = elem.findtext("PARTYLEDGERNAME")
    party_ledger_name = party_raw.strip() if party_raw and party_raw.strip() else None
    narration_raw = elem.findtext("NARRATION")
    narration = narration_raw.strip() if narration_raw and narration_raw.strip() else None

    ledger_entries: list[LedgerEntry] = []
    for tag_name in ("ALLLEDGERENTRIES.LIST", "LEDGERENTRIES.LIST"):
        for entry_el in elem.findall(tag_name):
            entry_line = entry_el.sourceline
            lname = (entry_el.findtext("LEDGERNAME") or "").strip()
            if not lname:
                issues.append(
                    ValidationIssue(
                        severity=IssueSeverity.ERROR,
                        code="MISSING_ENTRY_LEDGERNAME",
                        category="missing_field",
                        message=f"Ledger entry in {voucher_type} {voucher_number} missing <LEDGERNAME>.",
                        xml_record_index=record_index,
                        xml_line=entry_line,
                        voucher_type=voucher_type,
                        voucher_number=voucher_number,
                    )
                )
            amt = _parse_decimal(
                entry_el.findtext("AMOUNT"),
                issues,
                "AMOUNT",
                record_index,
                entry_line,
                voucher_type,
                voucher_number,
            )
            if amt is None:
                amt = Decimal("0.00")

            deemed_pos = _parse_bool_yes_no(entry_el.findtext("ISDEEMEDPOSITIVE"))
            side = _balance_side(amt)
            if deemed_pos is not None and amt != Decimal("0"):
                expected_debit = deemed_pos
                actual_debit = amt < Decimal("0")
                if expected_debit != actual_debit:
                    issues.append(
                        ValidationIssue(
                            severity=IssueSeverity.WARNING,
                            code="SIGN_CONVENTION_MISMATCH",
                            category="reconciliation",
                            message=(
                                f"Entry '{lname}' in {voucher_type} {voucher_number} has "
                                f"ISDEEMEDPOSITIVE={deemed_pos} with signed AMOUNT={amt}."
                            ),
                            xml_record_index=record_index,
                            xml_line=entry_line,
                            voucher_type=voucher_type,
                            voucher_number=voucher_number,
                            ledger_name=lname,
                        )
                    )

            bills: list[BillAllocation] = []
            for bill_el in entry_el.findall("BILLALLOCATIONS.LIST"):
                bill_name = (bill_el.findtext("NAME") or "").strip()
                bill_type = (bill_el.findtext("BILLTYPE") or "").strip() or "Unspecified"
                bill_amt = _parse_decimal(
                    bill_el.findtext("AMOUNT"),
                    issues,
                    "BILLALLOCATIONS.AMOUNT",
                    record_index,
                    bill_el.sourceline,
                    voucher_type,
                    voucher_number,
                )
                if bill_amt is None:
                    bill_amt = Decimal("0.00")
                if not bill_name:
                    issues.append(
                        ValidationIssue(
                            severity=IssueSeverity.WARNING,
                            code="MISSING_BILL_NAME",
                            category="missing_field",
                            message=(
                                f"Bill allocation in {voucher_type} {voucher_number} "
                                f"({lname}) is missing <NAME>."
                            ),
                            xml_record_index=record_index,
                            xml_line=bill_el.sourceline,
                            voucher_type=voucher_type,
                            voucher_number=voucher_number,
                            ledger_name=lname,
                        )
                    )
                bills.append(
                    BillAllocation(
                        bill_name=bill_name,
                        bill_type=bill_type,
                        amount=bill_amt,
                        side=_balance_side(bill_amt),
                    )
                )

            ledger_entries.append(
                LedgerEntry(
                    ledger_name=lname,
                    is_deemed_positive=deemed_pos,
                    amount=amt,
                    side=side,
                    source_tag=tag_name,
                    bill_allocations=bills,
                )
            )

    inventory_entries: list[InventoryEntry] = []
    for inv_el in elem.findall("ALLINVENTORYENTRIES.LIST"):
        inv_line = inv_el.sourceline
        item_name = (inv_el.findtext("STOCKITEMNAME") or "").strip()
        if not item_name:
            issues.append(
                ValidationIssue(
                    severity=IssueSeverity.ERROR,
                    code="MISSING_STOCKITEMNAME",
                    category="missing_field",
                    message=f"Inventory entry in {voucher_type} {voucher_number} missing <STOCKITEMNAME>.",
                    xml_record_index=record_index,
                    xml_line=inv_line,
                    voucher_type=voucher_type,
                    voucher_number=voucher_number,
                )
            )
        inv_amt = _parse_decimal(
            inv_el.findtext("AMOUNT"),
            issues,
            "INVENTORY.AMOUNT",
            record_index,
            inv_line,
            voucher_type,
            voucher_number,
        )
        if inv_amt is None:
            inv_amt = Decimal("0.00")

        rate_raw = inv_el.findtext("RATE")
        rate, rate_unit = _parse_rate(rate_raw)
        actual_qty_raw = inv_el.findtext("ACTUALQTY")
        billed_qty_raw = inv_el.findtext("BILLEDQTY")

        acc_allocs: list[AccountingAllocation] = []
        for acc_el in inv_el.findall("ACCOUNTINGALLOCATIONS.LIST"):
            acc_ledger = (acc_el.findtext("LEDGERNAME") or "").strip()
            acc_amt = _parse_decimal(
                acc_el.findtext("AMOUNT"),
                issues,
                "ACCOUNTINGALLOCATIONS.AMOUNT",
                record_index,
                acc_el.sourceline,
                voucher_type,
                voucher_number,
            )
            if acc_amt is None:
                acc_amt = Decimal("0.00")
            acc_allocs.append(
                AccountingAllocation(
                    ledger_name=acc_ledger,
                    amount=acc_amt,
                    side=_balance_side(acc_amt),
                )
            )

        inventory_entries.append(
            InventoryEntry(
                stock_item_name=item_name,
                rate_raw=rate_raw.strip() if rate_raw else None,
                rate=rate,
                rate_unit=rate_unit,
                actual_qty_raw=actual_qty_raw.strip() if actual_qty_raw else None,
                actual_qty=_parse_qty(actual_qty_raw),
                billed_qty_raw=billed_qty_raw.strip() if billed_qty_raw else None,
                billed_qty=_parse_qty(billed_qty_raw),
                amount=inv_amt,
                side=_balance_side(inv_amt),
                accounting_allocations=acc_allocs,
            )
        )

    ledger_sum = sum((e.amount for e in ledger_entries), Decimal("0.00"))
    acc_alloc_sum = sum(
        (acc.amount for inv in inventory_entries for acc in inv.accounting_allocations),
        Decimal("0.00"),
    )
    net_balance_delta = ledger_sum + acc_alloc_sum
    is_balanced = net_balance_delta == Decimal("0.00")

    gst_breakdown = _compute_gst_breakdown(ledger_entries, ledger_groups)
    loan_repayment = _compute_loan_repayment(voucher_type, ledger_entries, ledger_groups)

    taxable_amount: Optional[Decimal] = None
    gross_amount: Optional[Decimal] = None
    if voucher_type in {"Sales", "Purchase"}:
        # Derive taxable amount without double-counting inventory vs accounting allocations.
        if acc_alloc_sum != Decimal("0.00"):
            taxable_amount = acc_alloc_sum
        else:
            rev_or_pur_entries = [
                e.amount
                for e in ledger_entries
                if ledger_groups.get(e.ledger_name) in REVENUE_AND_PURCHASE_GROUPS
            ]
            if rev_or_pur_entries:
                taxable_amount = sum(rev_or_pur_entries, Decimal("0.00"))
            elif inventory_entries:
                taxable_amount = sum((i.amount for i in inventory_entries), Decimal("0.00"))

        party_entries = [
            e.amount
            for e in ledger_entries
            if (party_ledger_name and e.ledger_name == party_ledger_name)
            or ledger_groups.get(e.ledger_name) in {"Sundry Debtors", "Sundry Creditors"}
        ]
        if party_entries:
            gross_amount = sum(party_entries, Decimal("0.00"))
        elif taxable_amount is not None:
            gross_amount = -(taxable_amount + gst_breakdown.total_gst)

    return ParsedVoucher(
        composite_key=composite_key,
        voucher_type=voucher_type,
        vch_type_attr=vch_type_attr,
        voucher_number=voucher_number,
        voucher_date=voucher_date,
        date_raw=date_raw.strip() if date_raw else None,
        party_ledger_name=party_ledger_name,
        narration=narration,
        action=elem.get("ACTION"),
        xml_record_index=record_index,
        xml_line=xml_line,
        ledger_entries=ledger_entries,
        inventory_entries=inventory_entries,
        taxable_amount=taxable_amount,
        gst_breakdown=gst_breakdown,
        gross_amount=gross_amount,
        loan_repayment=loan_repayment,
        net_balance_delta=net_balance_delta,
        is_balanced=is_balanced,
    )


def parse_tally_xml_bytes(xml_bytes: bytes) -> TallyParseResult:
    """Parse Tally XML bytes using a hardened lxml parser and return typed models."""
    if _DTD_OR_ENTITY_RE.search(xml_bytes):
        raise TallyXMLParseError(
            "XML payload contains forbidden DOCTYPE or ENTITY declarations."
        )

    parser = create_secure_xml_parser()
    try:
        root = etree.fromstring(xml_bytes, parser=parser)
    except etree.XMLSyntaxError as exc:
        raise TallyXMLParseError(f"Malformed Tally XML: {exc}") from exc

    if root.tag != "ENVELOPE":
        raise TallyXMLParseError(
            f"Unexpected XML root element '{root.tag}'; expected 'ENVELOPE'."
        )

    company = CompanyInfo(
        name=(root.findtext(".//SVCURRENTCOMPANY") or "").strip() or None,
        report_name=(root.findtext(".//REPORTNAME") or "").strip() or None,
        tally_request=(root.findtext(".//TALLYREQUEST") or "").strip() or None,
    )

    messages = root.findall(".//TALLYMESSAGE")
    issues: list[ValidationIssue] = []
    ledgers: list[LedgerMaster] = []
    stock_items: list[StockItem] = []
    raw_vouchers: list[tuple[int, etree._Element]] = []

    for idx, msg in enumerate(messages):
        if len(msg) == 0:
            issues.append(
                ValidationIssue(
                    severity=IssueSeverity.WARNING,
                    code="EMPTY_TALLYMESSAGE",
                    category="malformed_record",
                    message=f"TALLYMESSAGE at index {idx} has no child elements.",
                    xml_record_index=idx,
                    xml_line=msg.sourceline,
                )
            )
            continue

        for child in msg:
            if child.tag == "LEDGER":
                parsed_ledger = _parse_ledger(child, idx, issues)
                if parsed_ledger is not None:
                    ledgers.append(parsed_ledger)
            elif child.tag == "STOCKITEM":
                parsed_item = _parse_stock_item(child, idx, issues)
                if parsed_item is not None:
                    stock_items.append(parsed_item)
            elif child.tag == "VOUCHER":
                raw_vouchers.append((idx, child))
            else:
                issues.append(
                    ValidationIssue(
                        severity=IssueSeverity.WARNING,
                        code="UNSUPPORTED_MESSAGE_TYPE",
                        category="malformed_record",
                        message=f"Unsupported TALLYMESSAGE child tag <{child.tag}> at index {idx}.",
                        xml_record_index=idx,
                        xml_line=child.sourceline,
                    )
                )

    ledger_groups = {ledger.name: ledger.parent_group for ledger in ledgers}
    voucher_key_counts: Counter[tuple[str, str]] = Counter()
    vouchers = [
        _parse_voucher(v_elem, idx, voucher_key_counts, ledger_groups, issues)
        for idx, v_elem in raw_vouchers
    ]

    validation_report = build_validation_report(
        company_name=company.name,
        total_messages=len(messages),
        ledgers=ledgers,
        stock_items=stock_items,
        vouchers=vouchers,
        parser_issues=issues,
    )

    return TallyParseResult(
        company=company,
        ledgers=ledgers,
        stock_items=stock_items,
        vouchers=vouchers,
        validation_report=validation_report,
    )


def parse_tally_xml_file(xml_path: str | Path) -> TallyParseResult:
    """Read and parse a Tally XML file from disk."""
    path = Path(xml_path)
    if not path.is_file():
        raise FileNotFoundError(f"Tally XML file not found: {path}")
    return parse_tally_xml_bytes(path.read_bytes())
