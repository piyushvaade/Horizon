"""Authoritative customer receivables, payment behaviour, and concentration services."""

from __future__ import annotations

from collections import defaultdict
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.accounting import (
    BillAllocationModel,
    LedgerEntryModel,
    LedgerMasterModel,
    VoucherModel,
)
from app.models.business import Business
from app.services.receivables_models import (
    AgeingBucketItem,
    CollectionPriority,
    CustomerConcentrationItem,
    CustomerConcentrationSummary,
    CustomerReceivableSummary,
    InvoiceReceivableItem,
    InvoiceStatus,
    ReceivablesAnalysisResult,
    UnallocatedReceiptItem,
)
from app.services.revenue_service import get_customer_revenue

TWO_DP = Decimal("0.01")
HUNDRED = Decimal("100")
AGEING_BUCKET_ORDER = ("0–30 days", "31–60 days", "61–90 days", "90+ days")


def _q2(value: Decimal) -> Decimal:
    return value.quantize(TWO_DP, rounding=ROUND_HALF_UP)


def _safe_share_pct(part: Decimal, total: Decimal) -> Optional[Decimal]:
    if total == Decimal("0"):
        return None
    return _q2((part / total) * HUNDRED)


def assign_ageing_bucket(age_days: int) -> str:
    """Assign an invoice age in days to the standard 4-tier ageing bucket."""
    if age_days <= 30:
        return "0–30 days"
    if age_days <= 60:
        return "31–60 days"
    if age_days <= 90:
        return "61–90 days"
    return "90+ days"


def determine_collection_priority(
    outstanding: Decimal,
    oldest_age_days: Optional[int],
) -> tuple[CollectionPriority, str]:
    """Deterministic, transparent collection priority based on exposure and invoice age."""
    if outstanding <= Decimal("0.00"):
        return (
            CollectionPriority.LOW,
            "No positive outstanding receivable balance as of cutoff.",
        )
    age = oldest_age_days or 0
    if age > 60 or outstanding >= Decimal("1000000.00"):
        return (
            CollectionPriority.HIGH,
            f"Outstanding INR {outstanding:,.2f} with oldest unpaid invoice age {age} days (>60 days or >=INR 10,00,000).",
        )
    if age > 30 or outstanding >= Decimal("400000.00"):
        return (
            CollectionPriority.MEDIUM,
            f"Outstanding INR {outstanding:,.2f} with oldest unpaid invoice age {age} days (31–60 days or >=INR 4,00,000).",
        )
    return (
        CollectionPriority.LOW,
        f"Outstanding INR {outstanding:,.2f} with oldest unpaid invoice age {age} days (<=30 days and <INR 4,00,000).",
    )


def analyze_customer_receivables(
    session: Session,
    business_id: int,
    as_of: Optional[date] = None,
) -> ReceivablesAnalysisResult:
    """Compute invoice-level, customer-level, and business-level receivables as of cutoff."""
    business = session.get(Business, business_id)
    if business is None:
        raise ValueError(f"Business id={business_id} not found.")

    cutoff_date = as_of or business.period_end
    if cutoff_date is None:
        raise ValueError("Cannot determine cutoff_date: business.period_end is null.")

    customer_ledgers = session.scalars(
        select(LedgerMasterModel)
        .where(
            LedgerMasterModel.business_id == business_id,
            LedgerMasterModel.ledger_role == "customer",
        )
        .order_by(LedgerMasterModel.name.asc())
    ).all()
    customer_map = {c.id: c for c in customer_ledgers}
    customer_ids = set(customer_map.keys())

    # 1. Load all Sales invoices up to cutoff_date
    sales_vouchers = session.scalars(
        select(VoucherModel)
        .where(
            VoucherModel.business_id == business_id,
            VoucherModel.voucher_type == "Sales",
            VoucherModel.voucher_date.is_not(None),
            VoucherModel.voucher_date <= cutoff_date,
        )
        .order_by(VoucherModel.voucher_date.asc(), VoucherModel.id.asc())
    ).all()

    invoice_by_vid: dict[int, VoucherModel] = {}
    invoice_by_key: dict[tuple[int, str], VoucherModel] = {}
    for v in sales_vouchers:
        if v.party_ledger_id not in customer_ids:
            continue
        invoice_by_vid[v.id] = v
        invoice_by_key[(v.party_ledger_id, v.voucher_number)] = v

    # 2. Load all Receipt vouchers & customer bill allocations up to cutoff_date
    alloc_rows = session.execute(
        select(
            BillAllocationModel,
            VoucherModel.voucher_number,
            VoucherModel.voucher_date,
            VoucherModel.voucher_type,
        )
        .join(VoucherModel, BillAllocationModel.voucher_id == VoucherModel.id)
        .where(
            BillAllocationModel.business_id == business_id,
            BillAllocationModel.ledger_id.in_(customer_ids),
            VoucherModel.voucher_date.is_not(None),
            VoucherModel.voucher_date <= cutoff_date,
        )
        .order_by(VoucherModel.voucher_date.asc(), BillAllocationModel.id.asc())
    ).all()

    seen_alloc_ids: set[int] = set()
    receipts_by_invoice_vid: dict[int, Decimal] = defaultdict(lambda: Decimal("0.00"))
    receipt_refs_by_invoice_vid: dict[int, list[str]] = defaultdict(list)
    payment_duration_pairs: list[tuple[int, Decimal, int]] = []  # (cust_id, amt, days)
    unallocated_items: list[UnallocatedReceiptItem] = []

    for alloc, vnum, vdate, vtype in alloc_rows:
        if alloc.id in seen_alloc_ids:
            continue
        seen_alloc_ids.add(alloc.id)

        if alloc.bill_type == "New Ref" and vtype == "Sales":
            continue

        if alloc.bill_type == "Agst Ref" and vtype == "Receipt":
            target_vid = alloc.target_voucher_id
            if target_vid is None or target_vid not in invoice_by_vid:
                matched_v = invoice_by_key.get((alloc.ledger_id, alloc.bill_name))
                target_vid = matched_v.id if matched_v is not None else None

            if target_vid is not None and target_vid in invoice_by_vid:
                amt = _q2(Decimal(alloc.amount))
                receipts_by_invoice_vid[target_vid] += amt
                receipt_refs_by_invoice_vid[target_vid].append(f"Receipt {vnum} ({vdate})")
                inv_date = invoice_by_vid[target_vid].voucher_date
                if inv_date is not None and vdate is not None:
                    days_to_pay = max(0, (vdate - inv_date).days)
                    payment_duration_pairs.append((alloc.ledger_id, amt, days_to_pay))
                continue

        # Preserve unmatched Agst Ref, On Account, Advance, etc. separately
        if vtype == "Receipt" or alloc.bill_type in {"On Account", "Advance"}:
            cust = customer_map.get(alloc.ledger_id)
            unallocated_items.append(
                UnallocatedReceiptItem(
                    voucher_id=alloc.voucher_id,
                    voucher_number=vnum,
                    receipt_date=vdate,
                    customer_ledger_id=alloc.ledger_id,
                    customer_name=cust.name if cust else "Unknown",
                    bill_type=alloc.bill_type,
                    bill_name=alloc.bill_name,
                    amount=_q2(Decimal(alloc.amount)),
                )
            )

    # Also check Receipt ledger entries for customers that have zero BillAllocation rows
    receipt_entries_no_alloc = session.execute(
        select(
            LedgerEntryModel,
            VoucherModel.voucher_number,
            VoucherModel.voucher_date,
        )
        .join(VoucherModel, LedgerEntryModel.voucher_id == VoucherModel.id)
        .outerjoin(
            BillAllocationModel,
            BillAllocationModel.ledger_entry_id == LedgerEntryModel.id,
        )
        .where(
            LedgerEntryModel.business_id == business_id,
            LedgerEntryModel.ledger_id.in_(customer_ids),
            VoucherModel.voucher_type == "Receipt",
            VoucherModel.voucher_date.is_not(None),
            VoucherModel.voucher_date <= cutoff_date,
            BillAllocationModel.id.is_(None),
        )
    ).all()
    for le, vnum, vdate in receipt_entries_no_alloc:
        cust = customer_map.get(le.ledger_id)
        unallocated_items.append(
            UnallocatedReceiptItem(
                voucher_id=le.voucher_id,
                voucher_number=vnum,
                receipt_date=vdate,
                customer_ledger_id=le.ledger_id,
                customer_name=cust.name if cust else "Unknown",
                bill_type="Unallocated",
                bill_name=None,
                amount=_q2(Decimal(le.amount)),
            )
        )

    # 3. Build invoice-level items
    invoices: list[InvoiceReceivableItem] = []
    bucket_amounts: dict[str, Decimal] = {b: Decimal("0.00") for b in AGEING_BUCKET_ORDER}
    bucket_counts: dict[str, int] = {b: 0 for b in AGEING_BUCKET_ORDER}

    for v in sales_vouchers:
        if v.party_ledger_id not in customer_ids or v.voucher_date is None:
            continue
        cust = customer_map[v.party_ledger_id]
        inv_amt = _q2(-Decimal(v.gross_amount or 0))
        alloc_rcpt = _q2(receipts_by_invoice_vid.get(v.id, Decimal("0.00")))
        outstanding = _q2(inv_amt - alloc_rcpt)

        if outstanding < Decimal("0.00"):
            status = InvoiceStatus.OVERPAID
        elif outstanding == Decimal("0.00"):
            status = InvoiceStatus.SETTLED
        elif alloc_rcpt > Decimal("0.00"):
            status = InvoiceStatus.PARTIAL
        else:
            status = InvoiceStatus.UNPAID

        age_days = max(0, (cutoff_date - v.voucher_date).days)
        bucket = assign_ageing_bucket(age_days)

        if outstanding > Decimal("0.00"):
            bucket_amounts[bucket] += outstanding
            bucket_counts[bucket] += 1

        invoices.append(
            InvoiceReceivableItem(
                voucher_id=v.id,
                voucher_number=v.voucher_number,
                invoice_date=v.voucher_date,
                customer_ledger_id=cust.id,
                customer_name=cust.name,
                invoice_amount_incl_gst=inv_amt,
                allocated_receipts=alloc_rcpt,
                outstanding_amount=outstanding,
                status=status,
                invoice_age_days=age_days,
                ageing_bucket=bucket,
                receipt_references=receipt_refs_by_invoice_vid.get(v.id, []),
            )
        )

    # 4. Customer ledger balances (opening_balance + SUM(ledger_entries.amount) up to cutoff)
    # Negated so positive = net receivable from customer.
    ledger_net_rows = session.execute(
        select(
            LedgerEntryModel.ledger_id,
            func_sum := Decimal("0.00"),
        ).where(LedgerEntryModel.business_id == -1)  # placeholder replaced below
    )
    _ = ledger_net_rows  # unused
    from sqlalchemy import func

    ledger_sums = dict(
        session.execute(
            select(
                LedgerEntryModel.ledger_id,
                func.coalesce(func.sum(LedgerEntryModel.amount), 0),
            )
            .join(VoucherModel, LedgerEntryModel.voucher_id == VoucherModel.id)
            .where(
                LedgerEntryModel.business_id == business_id,
                LedgerEntryModel.ledger_id.in_(customer_ids),
                VoucherModel.voucher_date.is_not(None),
                VoucherModel.voucher_date <= cutoff_date,
            )
            .group_by(LedgerEntryModel.ledger_id)
        ).all()
    )

    # 5. Aggregate per customer
    inv_by_cust: dict[int, list[InvoiceReceivableItem]] = defaultdict(list)
    for inv in invoices:
        inv_by_cust[inv.customer_ledger_id].append(inv)

    unalloc_by_cust: dict[int, Decimal] = defaultdict(lambda: Decimal("0.00"))
    for u in unallocated_items:
        unalloc_by_cust[u.customer_ledger_id] += u.amount

    pay_days_by_cust: dict[int, list[tuple[Decimal, int]]] = defaultdict(list)
    for cid, amt, days in payment_duration_pairs:
        pay_days_by_cust[cid].append((amt, days))

    customers: list[CustomerReceivableSummary] = []
    for cust in customer_ledgers:
        c_invs = inv_by_cust.get(cust.id, [])
        open_invs = [i for i in c_invs if i.outstanding_amount > Decimal("0.00")]
        total_inv = _q2(sum((i.invoice_amount_incl_gst for i in c_invs), Decimal("0.00")))
        total_alloc = _q2(sum((i.allocated_receipts for i in c_invs), Decimal("0.00")))
        unalloc = _q2(unalloc_by_cust.get(cust.id, Decimal("0.00")))
        out_sum = _q2(sum((i.outstanding_amount for i in c_invs), Decimal("0.00")))

        raw_ledger_bal = Decimal(cust.opening_balance or 0) + Decimal(
            ledger_sums.get(cust.id, 0)
        )
        net_ledger_rec = _q2(-raw_ledger_bal)

        oldest_age = max((i.invoice_age_days for i in open_invs), default=None)

        c_pay_pairs = pay_days_by_cust.get(cust.id, [])
        c_pay_weight = sum((amt for amt, _ in c_pay_pairs), Decimal("0.00"))
        avg_pay_days = (
            _q2(sum((amt * Decimal(d) for amt, d in c_pay_pairs), Decimal("0.00")) / c_pay_weight)
            if c_pay_weight > Decimal("0")
            else None
        )

        priority, reason = determine_collection_priority(out_sum, oldest_age)
        sample_srcs = [f"Sales {i.voucher_number}" for i in open_invs[:3]]

        customers.append(
            CustomerReceivableSummary(
                customer_ledger_id=cust.id,
                customer_name=cust.name,
                invoice_count=len(c_invs),
                outstanding_invoice_count=len(open_invs),
                total_invoiced_incl_gst=total_inv,
                total_allocated_receipts=total_alloc,
                unallocated_receipts=unalloc,
                net_ledger_receivable=net_ledger_rec,
                outstanding_invoice_sum=out_sum,
                oldest_unpaid_invoice_age_days=oldest_age,
                average_payment_days=avg_pay_days,
                collection_priority=priority,
                priority_reason=reason,
                sample_sources=sample_srcs,
            )
        )

    priority_rank = {
        CollectionPriority.HIGH: 0,
        CollectionPriority.MEDIUM: 1,
        CollectionPriority.LOW: 2,
    }
    customers.sort(
        key=lambda c: (
            priority_rank[c.collection_priority],
            -c.outstanding_invoice_sum,
            c.customer_name,
        )
    )

    total_invoiced = _q2(sum((i.invoice_amount_incl_gst for i in invoices), Decimal("0.00")))
    total_allocated = _q2(sum((i.allocated_receipts for i in invoices), Decimal("0.00")))
    total_unallocated = _q2(sum((u.amount for u in unallocated_items), Decimal("0.00")))
    total_inv_outstanding = _q2(sum((i.outstanding_amount for i in invoices), Decimal("0.00")))
    total_ledger_rec = _q2(sum((c.net_ledger_receivable for c in customers), Decimal("0.00")))
    reconciliation_delta = _q2(
        total_ledger_rec - (total_inv_outstanding - total_unallocated)
    )

    open_invoices_all = [i for i in invoices if i.outstanding_amount > Decimal("0.00")]
    oldest_overall = max((i.invoice_age_days for i in open_invoices_all), default=None)

    total_pay_weight = sum((amt for _, amt, _ in payment_duration_pairs), Decimal("0.00"))
    avg_pay_overall = (
        _q2(
            sum((amt * Decimal(d) for _, amt, d in payment_duration_pairs), Decimal("0.00"))
            / total_pay_weight
        )
        if total_pay_weight > Decimal("0")
        else None
    )

    total_positive_open = _q2(sum(bucket_amounts.values(), Decimal("0.00")))
    ageing_buckets = [
        AgeingBucketItem(
            bucket=b,
            amount=_q2(bucket_amounts[b]),
            invoice_count=bucket_counts[b],
            share_percent=_safe_share_pct(_q2(bucket_amounts[b]), total_positive_open),
        )
        for b in AGEING_BUCKET_ORDER
    ]

    assumptions = [
        f"Invoice age and ageing buckets are computed as of dataset cutoff {cutoff_date}.",
        "Tally XML records do not include contractual due dates or credit terms; "
        "ageing buckets reflect invoice age since invoice date rather than contractual lateness.",
        "Unallocated receipts (On Account, Advance, or unmatched Agst Ref) are preserved separately "
        "and never silently allocated using FIFO.",
    ]

    sources = [f"Sales {i.voucher_number} ({i.invoice_date})" for i in open_invoices_all[:5]]

    return ReceivablesAnalysisResult(
        business_id=business_id,
        business_name=business.name,
        cutoff_date=cutoff_date,
        total_invoiced_incl_gst=total_invoiced,
        total_allocated_receipts=total_allocated,
        total_unallocated_receipts=total_unallocated,
        total_invoice_outstanding=total_inv_outstanding,
        total_ledger_receivables=total_ledger_rec,
        reconciliation_delta=reconciliation_delta,
        reconciles_with_ledger=(reconciliation_delta == Decimal("0.00")),
        outstanding_invoice_count=len(open_invoices_all),
        oldest_unpaid_invoice_age_days=oldest_overall,
        average_payment_days=avg_pay_overall,
        ageing_buckets=ageing_buckets,
        customers=customers,
        invoices=invoices,
        unallocated_receipt_items=unallocated_items,
        assumptions=assumptions,
        sources=sources,
    )


def get_customer_concentration(
    session: Session,
    business_id: int,
    top_n: int = 3,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    as_of: Optional[date] = None,
) -> CustomerConcentrationSummary:
    """Compute top-N customer concentration using revenue excluding GST."""
    cust_rev = get_customer_revenue(
        session=session,
        business_id=business_id,
        from_date=from_date,
        to_date=to_date,
        as_of=as_of,
    )
    all_items = [
        CustomerConcentrationItem(
            customer_ledger_id=c.ledger_id,
            customer_name=c.customer_name,
            revenue_excl_gst=c.revenue_excl_gst,
            revenue_share_percent=c.revenue_share_percent,
        )
        for c in cust_rev.customers
    ]
    top_items = all_items[: max(0, top_n)]
    top_sum = sum((c.revenue_excl_gst for c in top_items), Decimal("0.00"))
    top_share = _safe_share_pct(top_sum, cust_rev.total_revenue_excl_gst)

    return CustomerConcentrationSummary(
        total_revenue_excl_gst=cust_rev.total_revenue_excl_gst,
        top_n=top_n,
        top_n_share_percent=top_share,
        top_customers=top_items,
        all_customers=all_items,
    )
