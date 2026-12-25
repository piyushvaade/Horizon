"""Transactional, idempotent MySQL importer for validated Tally XML datasets."""

from __future__ import annotations

import hashlib
from dataclasses import dataclass
from decimal import Decimal
from pathlib import Path
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.ingestion.models import TallyParseResult
from app.ingestion.tally_parser import parse_tally_xml_file
from app.models.accounting import (
    BillAllocationModel,
    InventoryEntryModel,
    LedgerEntryModel,
    LedgerMasterModel,
    SourceReferenceModel,
    StockItemModel,
    VoucherModel,
)
from app.models.business import (
    Business,
    DemoUserModel,
    ImportBatch,
    SharingPermissionModel,
)

DEFAULT_SHARING_CATEGORIES = [
    "revenue_summary",
    "monthly_sales_trend",
    "sales_decline_diagnostics",
    "expense_breakdown",
    "receivables_summary",
    "payables_summary",
    "cash_flow_summary",
    "existing_debt",
    "customer_concentration",
    "customer_identities",
    "receivables_ageing",
]


class DatasetConflictError(Exception):
    """Raised when attempting to overwrite an existing business dataset."""


@dataclass(frozen=True)
class ImportVerificationReport:
    """Comparison between parsed Tally XML metrics and persisted MySQL records."""

    business_id: int
    business_name: str
    import_batch_id: int
    status: str
    file_sha256: str
    parsed_vouchers: int
    stored_vouchers: int
    parsed_ledger_entries: int
    stored_ledger_entries: int
    parsed_bill_allocations: int
    stored_bill_allocations: int
    parsed_sales_gross: Decimal
    stored_sales_gross: Decimal
    parsed_purchase_gross: Decimal
    stored_purchase_gross: Decimal
    parsed_receipt_total: Decimal
    stored_receipt_total: Decimal
    parsed_payment_total: Decimal
    stored_payment_total: Decimal
    parsed_ledger_opening_sum: Decimal
    stored_ledger_opening_sum: Decimal
    parsed_stock_opening_sum: Decimal
    stored_stock_opening_sum: Decimal
    parsed_unbalanced_vouchers: int
    stored_unbalanced_vouchers: int
    all_counts_match: bool
    reconciliation_warnings: list[str]


def classify_ledger_role(name: str, parent_group: Optional[str]) -> str:
    """Derive accounting ledger role from Tally parent group and ledger name."""
    group = (parent_group or "").strip()
    lower = name.lower()

    if group == "Sundry Debtors":
        return "customer"
    if group == "Sundry Creditors":
        return "supplier"
    if group in {"Secured Loans", "Unsecured Loans", "Loans (Liability)"}:
        return "loan_liability"
    if "interest" in lower and "loan" in lower:
        return "loan_interest"
    if group == "Bank Accounts":
        return "bank"
    if group == "Cash-in-Hand":
        return "cash"
    if group == "Sales Accounts":
        return "sales"
    if group == "Purchase Accounts":
        return "purchase"
    if group == "Duties & Taxes":
        return "tax"
    if group == "Direct Expenses":
        return "direct_expense"
    if group == "Indirect Expenses":
        return "indirect_expense"
    if group == "Fixed Assets":
        return "fixed_asset"
    if group == "Capital Account":
        return "capital"
    return "other"


def compute_file_sha256(path: Path) -> str:
    """Compute hex SHA-256 digest of a file."""
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _seed_demo_users_and_permissions(session: Session, business_id: int) -> None:
    """Seed owner/lender demo users and default sharing permissions if absent."""
    existing_users = session.scalars(
        select(DemoUserModel).where(DemoUserModel.business_id == business_id)
    ).all()
    if not existing_users:
        owner = DemoUserModel(
            business_id=business_id,
            email="kulkarni@shreeganeshpolymers.in",
            display_name="Mr. Kulkarni",
            role="owner",
            is_active=True,
        )
        lender = DemoUserModel(
            business_id=business_id,
            email="iyer@horizonlending.in",
            display_name="Ms. Iyer",
            role="lender",
            is_active=True,
        )
        session.add_all([owner, lender])
        session.flush()
    else:
        owner = next((u for u in existing_users if u.role == "owner"), existing_users[0])
        lender = next((u for u in existing_users if u.role == "lender"), None)

    existing_perms = session.scalars(
        select(SharingPermissionModel).where(
            SharingPermissionModel.business_id == business_id
        )
    ).all()
    if not existing_perms:
        lender_id = lender.id if lender else None
        for cat in DEFAULT_SHARING_CATEGORIES:
            session.add(
                SharingPermissionModel(
                    business_id=business_id,
                    lender_user_id=lender_id,
                    category=cat,
                    is_enabled=False,
                    updated_by_user_id=owner.id,
                )
            )


def _parsed_entry_count(parse_result: TallyParseResult) -> int:
    total = 0
    for v in parse_result.vouchers:
        total += len(v.ledger_entries)
        for inv in v.inventory_entries:
            total += len(inv.accounting_allocations)
    return total


def verify_imported_dataset(
    session: Session,
    business_id: int,
    import_batch_id: int,
    status: str,
    file_sha256: str,
    parse_result: TallyParseResult,
) -> ImportVerificationReport:
    """Compare parsed XML metrics against persisted MySQL rows for a business."""
    business = session.get(Business, business_id)
    business_name = business.name if business else (parse_result.company.name or "Unknown")

    stored_vouchers = session.scalar(
        select(func.count(VoucherModel.id)).where(VoucherModel.business_id == business_id)
    ) or 0
    stored_ledger_entries = session.scalar(
        select(func.count(LedgerEntryModel.id)).where(
            LedgerEntryModel.business_id == business_id
        )
    ) or 0
    stored_bill_allocations = session.scalar(
        select(func.count(BillAllocationModel.id)).where(
            BillAllocationModel.business_id == business_id
        )
    ) or 0
    stored_unbalanced = session.scalar(
        select(func.count(VoucherModel.id)).where(
            VoucherModel.business_id == business_id,
            VoucherModel.is_balanced.is_(False),
        )
    ) or 0

    stored_sales_gross = session.scalar(
        select(func.coalesce(func.sum(VoucherModel.gross_amount), 0)).where(
            VoucherModel.business_id == business_id,
            VoucherModel.voucher_type == "Sales",
        )
    ) or Decimal("0.00")
    stored_purchase_gross = session.scalar(
        select(func.coalesce(func.sum(VoucherModel.gross_amount), 0)).where(
            VoucherModel.business_id == business_id,
            VoucherModel.voucher_type == "Purchase",
        )
    ) or Decimal("0.00")

    def _stored_voucher_cash_total(vtype: str) -> Decimal:
        # Sum positive (credit) or negative (debit) cash/bank legs, or total gross cash moved:
        # For Receipt: debtor credit sum (positive); for Payment: bank/cash credit sum (positive).
        val = session.scalar(
            select(func.coalesce(func.sum(LedgerEntryModel.amount), 0))
            .join(VoucherModel, LedgerEntryModel.voucher_id == VoucherModel.id)
            .where(
                VoucherModel.business_id == business_id,
                VoucherModel.voucher_type == vtype,
                LedgerEntryModel.amount > 0,
            )
        )
        return Decimal(val or 0).quantize(Decimal("0.01"))

    stored_receipt_total = _stored_voucher_cash_total("Receipt")
    stored_payment_total = _stored_voucher_cash_total("Payment")

    stored_ledger_opening_sum = Decimal(
        session.scalar(
            select(func.coalesce(func.sum(LedgerMasterModel.opening_balance), 0)).where(
                LedgerMasterModel.business_id == business_id
            )
        )
        or 0
    ).quantize(Decimal("0.01"))

    stored_stock_opening_sum = Decimal(
        session.scalar(
            select(func.coalesce(func.sum(StockItemModel.opening_value), 0)).where(
                StockItemModel.business_id == business_id
            )
        )
        or 0
    ).quantize(Decimal("0.01"))

    parsed_vouchers = len(parse_result.vouchers)
    parsed_ledger_entries = _parsed_entry_count(parse_result)
    parsed_bill_allocations = parse_result.validation_report.bill_allocation_count
    parsed_sales_gross = sum(
        (v.gross_amount or Decimal("0.00") for v in parse_result.vouchers if v.voucher_type == "Sales"),
        Decimal("0.00"),
    ).quantize(Decimal("0.01"))
    parsed_purchase_gross = sum(
        (v.gross_amount or Decimal("0.00") for v in parse_result.vouchers if v.voucher_type == "Purchase"),
        Decimal("0.00"),
    ).quantize(Decimal("0.01"))
    parsed_receipt_total = sum(
        (
            e.amount
            for v in parse_result.vouchers
            if v.voucher_type == "Receipt"
            for e in v.ledger_entries
            if e.amount > Decimal("0")
        ),
        Decimal("0.00"),
    ).quantize(Decimal("0.01"))
    parsed_payment_total = sum(
        (
            e.amount
            for v in parse_result.vouchers
            if v.voucher_type == "Payment"
            for e in v.ledger_entries
            if e.amount > Decimal("0")
        ),
        Decimal("0.00"),
    ).quantize(Decimal("0.01"))

    parsed_ledger_opening_sum = (
        parse_result.validation_report.ledger_opening_balance_sum.quantize(Decimal("0.01"))
    )
    parsed_stock_opening_sum = (
        parse_result.validation_report.stock_opening_value_sum.quantize(Decimal("0.01"))
    )
    parsed_unbalanced = parse_result.validation_report.unbalanced_voucher_count

    all_counts_match = (
        parsed_vouchers == stored_vouchers
        and parsed_ledger_entries == stored_ledger_entries
        and parsed_bill_allocations == stored_bill_allocations
        and parsed_sales_gross == Decimal(stored_sales_gross).quantize(Decimal("0.01"))
        and parsed_purchase_gross == Decimal(stored_purchase_gross).quantize(Decimal("0.01"))
        and parsed_receipt_total == stored_receipt_total
        and parsed_payment_total == stored_payment_total
        and parsed_ledger_opening_sum == stored_ledger_opening_sum
        and parsed_stock_opening_sum == stored_stock_opening_sum
        and parsed_unbalanced == stored_unbalanced
    )

    warnings = [
        f"[{i.severity.value.upper()}] {i.code}: {i.message}"
        for i in parse_result.validation_report.issues
    ]

    return ImportVerificationReport(
        business_id=business_id,
        business_name=business_name,
        import_batch_id=import_batch_id,
        status=status,
        file_sha256=file_sha256,
        parsed_vouchers=parsed_vouchers,
        stored_vouchers=stored_vouchers,
        parsed_ledger_entries=parsed_ledger_entries,
        stored_ledger_entries=stored_ledger_entries,
        parsed_bill_allocations=parsed_bill_allocations,
        stored_bill_allocations=stored_bill_allocations,
        parsed_sales_gross=parsed_sales_gross,
        stored_sales_gross=Decimal(stored_sales_gross).quantize(Decimal("0.01")),
        parsed_purchase_gross=parsed_purchase_gross,
        stored_purchase_gross=Decimal(stored_purchase_gross).quantize(Decimal("0.01")),
        parsed_receipt_total=parsed_receipt_total,
        stored_receipt_total=stored_receipt_total,
        parsed_payment_total=parsed_payment_total,
        stored_payment_total=stored_payment_total,
        parsed_ledger_opening_sum=parsed_ledger_opening_sum,
        stored_ledger_opening_sum=stored_ledger_opening_sum,
        parsed_stock_opening_sum=parsed_stock_opening_sum,
        stored_stock_opening_sum=stored_stock_opening_sum,
        parsed_unbalanced_vouchers=parsed_unbalanced,
        stored_unbalanced_vouchers=stored_unbalanced,
        all_counts_match=all_counts_match,
        reconciliation_warnings=warnings,
    )


def import_tally_xml_to_db(
    session: Session,
    xml_path: str | Path,
) -> ImportVerificationReport:
    """Parse a Tally XML file and import it transactionally and idempotently into MySQL."""
    path = Path(xml_path)
    file_sha256 = compute_file_sha256(path)
    parse_result = parse_tally_xml_file(path)
    company_name = parse_result.company.name or "Unknown Business"
    report = parse_result.validation_report

    try:
        business = session.scalar(select(Business).where(Business.name == company_name))
        if business is None:
            business = Business(
                name=company_name,
                currency="INR",
                period_start=report.reporting_period.start_date,
                period_end=report.reporting_period.end_date,
                requested_loan_amount=Decimal("4500000.00"),
                loan_purpose="New moulding machine",
                data_source=path.name,
            )
            session.add(business)
            session.flush()

        existing_same = session.scalar(
            select(ImportBatch).where(
                ImportBatch.business_id == business.id,
                ImportBatch.file_sha256 == file_sha256,
            )
        )
        if existing_same is not None:
            session.commit()
            return verify_imported_dataset(
                session=session,
                business_id=business.id,
                import_batch_id=existing_same.id,
                status="already_imported",
                file_sha256=file_sha256,
                parse_result=parse_result,
            )

        existing_other = session.scalar(
            select(ImportBatch).where(ImportBatch.business_id == business.id)
        )
        if existing_other is not None:
            raise DatasetConflictError(
                f"Business '{company_name}' already has an imported dataset "
                f"(batch {existing_other.id}, sha256={existing_other.file_sha256[:12]}...). "
                "Refusing to silently overwrite existing business records."
            )

        batch = ImportBatch(
            business_id=business.id,
            source_filename=path.name,
            file_sha256=file_sha256,
            status="completed",
            reporting_period_start=report.reporting_period.start_date,
            reporting_period_end=report.reporting_period.end_date,
            total_messages=report.total_messages,
            ledger_count=len(parse_result.ledgers),
            stock_item_count=len(parse_result.stock_items),
            voucher_count=len(parse_result.vouchers),
            ledger_entry_count=_parsed_entry_count(parse_result),
            inventory_entry_count=sum(
                len(v.inventory_entries) for v in parse_result.vouchers
            ),
            bill_allocation_count=report.bill_allocation_count,
            unbalanced_voucher_count=report.unbalanced_voucher_count,
            validation_summary_json=report.model_dump(mode="json"),
        )
        session.add(batch)
        session.flush()

        _seed_demo_users_and_permissions(session, business.id)

        ledger_map: dict[str, LedgerMasterModel] = {}
        for lm in parse_result.ledgers:
            row = LedgerMasterModel(
                business_id=business.id,
                import_batch_id=batch.id,
                name=lm.name,
                parent_group=lm.parent_group,
                ledger_role=classify_ledger_role(lm.name, lm.parent_group),
                opening_balance=lm.opening_balance,
                opening_balance_side=lm.opening_balance_side.value,
                action=lm.action,
            )
            session.add(row)
            session.flush()
            ledger_map[lm.name] = row
            session.add(
                SourceReferenceModel(
                    business_id=business.id,
                    import_batch_id=batch.id,
                    entity_type="ledger_master",
                    entity_id=row.id,
                    source_identifier=lm.name,
                    xml_record_index=lm.xml_record_index,
                    xml_line=lm.xml_line,
                )
            )

        stock_map: dict[str, StockItemModel] = {}
        for si in parse_result.stock_items:
            row = StockItemModel(
                business_id=business.id,
                import_batch_id=batch.id,
                name=si.name,
                base_units=si.base_units,
                opening_qty=si.opening_qty,
                opening_value=si.opening_value,
                closing_qty=si.closing_qty,
                closing_value=si.closing_value,
                action=si.action,
            )
            session.add(row)
            session.flush()
            stock_map[si.name] = row
            session.add(
                SourceReferenceModel(
                    business_id=business.id,
                    import_batch_id=batch.id,
                    entity_type="stock_item",
                    entity_id=row.id,
                    source_identifier=si.name,
                    xml_record_index=si.xml_record_index,
                    xml_line=si.xml_line,
                )
            )

        new_ref_voucher_by_bill: dict[tuple[int, str], int] = {}
        pending_agst_refs: list[tuple[BillAllocationModel, int, str]] = []

        for pv in parse_result.vouchers:
            party_ledger = (
                ledger_map.get(pv.party_ledger_name) if pv.party_ledger_name else None
            )
            v_row = VoucherModel(
                business_id=business.id,
                import_batch_id=batch.id,
                composite_key=pv.composite_key,
                voucher_type=pv.voucher_type,
                vch_type_attr=pv.vch_type_attr,
                voucher_number=pv.voucher_number,
                voucher_date=pv.voucher_date,
                party_ledger_id=party_ledger.id if party_ledger else None,
                party_ledger_name=pv.party_ledger_name,
                narration=pv.narration,
                taxable_amount=pv.taxable_amount,
                cgst_amount=pv.gst_breakdown.cgst_amount,
                sgst_amount=pv.gst_breakdown.sgst_amount,
                igst_amount=pv.gst_breakdown.igst_amount,
                total_gst_amount=pv.gst_breakdown.total_gst,
                gross_amount=pv.gross_amount,
                loan_principal_amount=(
                    pv.loan_repayment.principal_amount if pv.loan_repayment else None
                ),
                loan_interest_amount=(
                    pv.loan_repayment.interest_amount if pv.loan_repayment else None
                ),
                net_balance_delta=pv.net_balance_delta,
                is_balanced=pv.is_balanced,
                action=pv.action,
            )
            session.add(v_row)
            session.flush()

            session.add(
                SourceReferenceModel(
                    business_id=business.id,
                    import_batch_id=batch.id,
                    entity_type="voucher",
                    entity_id=v_row.id,
                    source_identifier=pv.composite_key,
                    xml_record_index=pv.xml_record_index,
                    xml_line=pv.xml_line,
                )
            )

            entry_idx = 0
            for le in pv.ledger_entries:
                ledger_row = ledger_map[le.ledger_name]
                le_row = LedgerEntryModel(
                    business_id=business.id,
                    voucher_id=v_row.id,
                    ledger_id=ledger_row.id,
                    entry_index=entry_idx,
                    source_tag=le.source_tag,
                    is_deemed_positive=le.is_deemed_positive,
                    amount=le.amount,
                    side=le.side.value,
                )
                session.add(le_row)
                session.flush()
                entry_idx += 1

                for alloc_idx, ba in enumerate(le.bill_allocations):
                    target_vid: Optional[int] = None
                    if ba.bill_type == "New Ref":
                        new_ref_voucher_by_bill[(ledger_row.id, ba.bill_name)] = v_row.id
                        target_vid = v_row.id
                    ba_row = BillAllocationModel(
                        business_id=business.id,
                        voucher_id=v_row.id,
                        ledger_entry_id=le_row.id,
                        ledger_id=ledger_row.id,
                        allocation_index=alloc_idx,
                        bill_name=ba.bill_name,
                        bill_type=ba.bill_type,
                        amount=ba.amount,
                        side=ba.side.value,
                        target_voucher_id=target_vid,
                    )
                    session.add(ba_row)
                    if ba.bill_type == "Agst Ref":
                        pending_agst_refs.append((ba_row, ledger_row.id, ba.bill_name))

            for inv_idx, inv in enumerate(pv.inventory_entries):
                stock_row = stock_map.get(inv.stock_item_name)
                session.add(
                    InventoryEntryModel(
                        business_id=business.id,
                        voucher_id=v_row.id,
                        stock_item_id=stock_row.id if stock_row else None,
                        stock_item_name=inv.stock_item_name,
                        entry_index=inv_idx,
                        rate=inv.rate,
                        rate_unit=inv.rate_unit,
                        actual_qty=inv.actual_qty,
                        billed_qty=inv.billed_qty,
                        amount=inv.amount,
                        side=inv.side.value,
                    )
                )
                for acc in inv.accounting_allocations:
                    acc_ledger = ledger_map[acc.ledger_name]
                    session.add(
                        LedgerEntryModel(
                            business_id=business.id,
                            voucher_id=v_row.id,
                            ledger_id=acc_ledger.id,
                            entry_index=entry_idx,
                            source_tag="ACCOUNTINGALLOCATIONS.LIST",
                            is_deemed_positive=None,
                            amount=acc.amount,
                            side=acc.side.value,
                        )
                    )
                    entry_idx += 1

        # Resolve Agst Ref -> New Ref target_voucher_id without fabricating prior-period links
        for ba_row, ledger_id, bill_name in pending_agst_refs:
            matched_vid = new_ref_voucher_by_bill.get((ledger_id, bill_name))
            if matched_vid is not None:
                ba_row.target_voucher_id = matched_vid

        session.commit()
        return verify_imported_dataset(
            session=session,
            business_id=business.id,
            import_batch_id=batch.id,
            status="imported",
            file_sha256=file_sha256,
            parse_result=parse_result,
        )
    except Exception:
        session.rollback()
        raise
