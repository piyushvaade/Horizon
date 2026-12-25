"""LangChain BaseLoader for structured, secure Tally XML accounting records."""

from __future__ import annotations

from collections.abc import Iterator
from pathlib import Path
from typing import Optional

from langchain_core.document_loaders import BaseLoader
from langchain_core.documents import Document

from app.ingestion import (
    LedgerMaster,
    ParsedVoucher,
    StockItem,
    TallyXMLParseError,
    parse_tally_xml_file,
)


class TallyXMLLoadError(Exception):
    """Raised when the Tally XML document loader cannot read or parse the source."""


def _infer_ledger_permissions(ledger: LedgerMaster) -> list[str]:
    group = (ledger.parent_group or "").strip()
    if group == "Sundry Debtors":
        return ["receivables_summary", "customer_identities"]
    if group == "Sundry Creditors":
        return ["supplier_details"]
    if group in {"Secured Loans", "Unsecured Loans", "Loans (Liability)"}:
        return ["existing_debt"]
    if group in {"Bank Accounts", "Cash-in-Hand"}:
        return ["cash_flow_summary", "bank_details"]
    if group in {"Direct Expenses", "Indirect Expenses"}:
        return ["expense_details"]
    if group == "Sales Accounts":
        return ["revenue_summary"]
    return ["revenue_summary"]


def _infer_voucher_permissions(
    voucher: ParsedVoucher,
    ledger_groups: dict[str, Optional[str]],
) -> list[str]:
    cats: set[str] = set()
    if voucher.voucher_type == "Sales":
        cats.update({"revenue_summary", "receivables_summary", "customer_transactions"})
        if voucher.party_ledger_name:
            cats.add("customer_identities")
    elif voucher.voucher_type == "Receipt":
        cats.update({"receivables_summary", "cash_flow_summary", "customer_transactions"})
        if voucher.party_ledger_name:
            cats.add("customer_identities")
    elif voucher.voucher_type == "Purchase":
        cats.update({"supplier_details", "expense_details"})
    elif voucher.voucher_type == "Payment":
        cats.add("cash_flow_summary")
        if voucher.loan_repayment is not None:
            cats.add("existing_debt")
        else:
            cats.add("expense_details")
    for entry in voucher.ledger_entries:
        grp = ledger_groups.get(entry.ledger_name)
        if grp == "Bank Accounts":
            cats.add("bank_details")
        elif grp == "Sundry Creditors":
            cats.add("supplier_details")
    return sorted(cats)


class TallyXMLLoader(BaseLoader):
    """Loads validated Tally XML masters and vouchers into LangChain Documents."""

    def __init__(
        self,
        xml_path: str | Path,
        business_id: int = 1,
    ) -> None:
        self.xml_path = Path(xml_path)
        self.business_id = business_id

    def lazy_load(self) -> Iterator[Document]:
        if not self.xml_path.is_file():
            raise TallyXMLLoadError(f"Tally XML file not found: {self.xml_path}")

        try:
            parsed = parse_tally_xml_file(self.xml_path)
        except (TallyXMLParseError, FileNotFoundError) as exc:
            raise TallyXMLLoadError(str(exc)) from exc

        source_name = self.xml_path.name
        ledger_groups = {l.name: l.parent_group for l in parsed.ledgers}

        for ledger in parsed.ledgers:
            yield Document(
                page_content=(
                    f"Ledger Master: {ledger.name} | Group: {ledger.parent_group or 'Unspecified'} | "
                    f"Opening Balance: {ledger.opening_balance} ({ledger.opening_balance_side.value})"
                ),
                metadata={
                    "source": source_name,
                    "document_id": f"ledger:{ledger.xml_record_index}",
                    "business_id": self.business_id,
                    "record_type": "ledger_master",
                    "ledger_name": ledger.name,
                    "parent_group": ledger.parent_group,
                    "permission_categories": _infer_ledger_permissions(ledger),
                    "source_record_location": f"TALLYMESSAGE[{ledger.xml_record_index}] line {ledger.xml_line}",
                },
            )

        for item in parsed.stock_items:
            yield Document(
                page_content=(
                    f"Stock Item: {item.name} | Units: {item.base_units or 'N/A'} | "
                    f"Opening: {item.opening_qty_raw or 'N/A'} ({item.opening_value}) | "
                    f"Closing: {item.closing_qty_raw or 'N/A'} ({item.closing_value})"
                ),
                metadata={
                    "source": source_name,
                    "document_id": f"stock:{item.xml_record_index}",
                    "business_id": self.business_id,
                    "record_type": "stock_item",
                    "stock_item_name": item.name,
                    "permission_categories": ["revenue_summary"],
                    "source_record_location": f"TALLYMESSAGE[{item.xml_record_index}] line {item.xml_line}",
                },
            )

        for v in parsed.vouchers:
            rec_type = (
                "loan_repayment"
                if v.loan_repayment is not None
                else v.voucher_type.lower()
            )
            bill_refs = [
                f"{b.bill_type}:{b.bill_name}={b.amount}"
                for e in v.ledger_entries
                for b in e.bill_allocations
            ]
            entry_lines = [
                f"{e.ledger_name}: {e.amount} ({e.side.value})"
                for e in v.ledger_entries
            ]
            inv_lines = [
                f"{inv.stock_item_name} qty={inv.actual_qty_raw} amt={inv.amount}"
                for inv in v.inventory_entries
            ]
            content_parts = [
                f"Voucher {v.voucher_type} {v.voucher_number} | Date: {v.voucher_date}",
                f"Party: {v.party_ledger_name}" if v.party_ledger_name else "",
                f"Entries: {'; '.join(entry_lines)}" if entry_lines else "",
                f"Inventory: {'; '.join(inv_lines)}" if inv_lines else "",
                f"Bill Allocations: {'; '.join(bill_refs)}" if bill_refs else "",
                f"Narration: {v.narration}" if v.narration else "",
            ]
            meta: dict[str, object] = {
                "source": source_name,
                "document_id": f"voucher:{v.composite_key}",
                "business_id": self.business_id,
                "record_type": rec_type,
                "voucher_type": v.voucher_type,
                "voucher_number": v.voucher_number,
                "voucher_date": v.voucher_date.isoformat() if v.voucher_date else None,
                "ledger_name": v.party_ledger_name,
                "bill_reference": bill_refs[0] if bill_refs else None,
                "permission_categories": _infer_voucher_permissions(v, ledger_groups),
                "source_record_location": f"TALLYMESSAGE[{v.xml_record_index}] line {v.xml_line}",
            }
            if v.voucher_type in {"Sales", "Receipt"} and v.party_ledger_name:
                meta["customer_name"] = v.party_ledger_name

            yield Document(
                page_content=" | ".join(p for p in content_parts if p),
                metadata=meta,
            )
