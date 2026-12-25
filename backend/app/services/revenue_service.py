"""Authoritative revenue and sales analysis services (independent of FastAPI & AI)."""

from __future__ import annotations

from collections import defaultdict
from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.accounting import (
    InventoryEntryModel,
    LedgerMasterModel,
    StockItemModel,
    VoucherModel,
)
from app.models.business import Business
from app.services.revenue_models import (
    CustomerDeclineContribution,
    CustomerRevenueItem,
    CustomerRevenueResult,
    MonthlyDeclineComparison,
    MonthlyRevenuePoint,
    ProductDeclineContribution,
    ProductRevenueItem,
    ProductRevenueResult,
    ReportingPeriodMeta,
    RevenueOverviewResult,
    SalesDeclineAnalysisResult,
)

TWO_DP = Decimal("0.01")
HUNDRED = Decimal("100")


def _q2(value: Decimal) -> Decimal:
    return value.quantize(TWO_DP, rounding=ROUND_HALF_UP)


def _safe_pct_change(numerator: Decimal, denominator: Decimal) -> Optional[Decimal]:
    """Compute percentage change safely; return None when denominator is zero."""
    if denominator == Decimal("0"):
        return None
    return _q2((numerator / denominator) * HUNDRED)


def _safe_share_pct(part: Decimal, total: Decimal) -> Optional[Decimal]:
    """Compute percentage share safely; return None when total is zero."""
    if total == Decimal("0"):
        return None
    return _q2((part / total) * HUNDRED)


def _month_key(d: date) -> str:
    return f"{d.year:04d}-{d.month:02d}"


def _build_sales_filters(
    business_id: int,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    as_of: Optional[date] = None,
) -> list:
    filters = [
        VoucherModel.business_id == business_id,
        VoucherModel.voucher_type == "Sales",
        VoucherModel.voucher_date.is_not(None),
    ]
    if from_date is not None:
        filters.append(VoucherModel.voucher_date >= from_date)
    effective_end = min(d for d in (to_date, as_of) if d is not None) if (to_date or as_of) else None
    if effective_end is not None:
        filters.append(VoucherModel.voucher_date <= effective_end)
    return filters


def _load_business_and_sources(
    session: Session,
    business_id: int,
    calculation_method: str,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    as_of: Optional[date] = None,
) -> ReportingPeriodMeta:
    business = session.get(Business, business_id)
    if business is None:
        raise ValueError(f"Business id={business_id} not found.")

    filters = _build_sales_filters(business_id, from_date, to_date, as_of)
    stats = session.execute(
        select(
            func.count(VoucherModel.id),
            func.min(VoucherModel.voucher_date),
            func.max(VoucherModel.voucher_date),
        ).where(*filters)
    ).one()

    sample_rows = session.execute(
        select(VoucherModel.voucher_number, VoucherModel.voucher_date)
        .where(*filters)
        .order_by(VoucherModel.voucher_date.asc(), VoucherModel.id.asc())
        .limit(5)
    ).all()
    samples = [f"Sales {r[0]} ({r[1]})" for r in sample_rows]

    return ReportingPeriodMeta(
        business_id=business_id,
        business_name=business.name,
        period_start=stats[1] or business.period_start,
        period_end=stats[2] or business.period_end,
        calculation_method=calculation_method,
        source_voucher_count=int(stats[0] or 0),
        sample_sources=samples,
    )


def get_revenue_overview(
    session: Session,
    business_id: int,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    as_of: Optional[date] = None,
) -> RevenueOverviewResult:
    """Compute total revenue (excl. GST), gross sales (incl. GST), monthly series, and stability."""
    meta = _load_business_and_sources(
        session=session,
        business_id=business_id,
        calculation_method=(
            "Sum of Sales voucher taxable_amount (excl. GST) and -gross_amount (incl. GST); "
            "volatility = population std_dev(monthly revenue) / mean(monthly revenue) * 100."
        ),
        from_date=from_date,
        to_date=to_date,
        as_of=as_of,
    )
    filters = _build_sales_filters(business_id, from_date, to_date, as_of)

    vouchers = session.execute(
        select(
            VoucherModel.voucher_date,
            VoucherModel.taxable_amount,
            VoucherModel.total_gst_amount,
            VoucherModel.gross_amount,
        ).where(*filters)
    ).all()

    monthly_buckets: dict[str, dict[str, Decimal | int]] = defaultdict(
        lambda: {
            "count": 0,
            "rev": Decimal("0.00"),
            "gst": Decimal("0.00"),
            "gross": Decimal("0.00"),
        }
    )

    total_rev = Decimal("0.00")
    total_gst = Decimal("0.00")
    total_gross = Decimal("0.00")

    for v_date, taxable, gst, gross in vouchers:
        rev_val = Decimal(taxable or 0)
        gst_val = Decimal(gst or 0)
        gross_val = -Decimal(gross or 0)  # Debtor debit is negative in Tally XML

        total_rev += rev_val
        total_gst += gst_val
        total_gross += gross_val

        m = _month_key(v_date)
        bucket = monthly_buckets[m]
        bucket["count"] = int(bucket["count"]) + 1
        bucket["rev"] = Decimal(bucket["rev"]) + rev_val
        bucket["gst"] = Decimal(bucket["gst"]) + gst_val
        bucket["gross"] = Decimal(bucket["gross"]) + gross_val

    monthly_sales: list[MonthlyRevenuePoint] = []
    prev_rev: Optional[Decimal] = None
    for month in sorted(monthly_buckets.keys()):
        b = monthly_buckets[month]
        rev = _q2(Decimal(b["rev"]))
        gst = _q2(Decimal(b["gst"]))
        gross = _q2(Decimal(b["gross"]))
        growth = (
            _safe_pct_change(rev - prev_rev, prev_rev)
            if prev_rev is not None
            else None
        )
        monthly_sales.append(
            MonthlyRevenuePoint(
                month=month,
                voucher_count=int(b["count"]),
                revenue_excl_gst=rev,
                gst_amount=gst,
                gross_invoiced_sales=gross,
                growth_percent=growth,
            )
        )
        prev_rev = rev

    total_rev = _q2(total_rev)
    total_gst = _q2(total_gst)
    total_gross = _q2(total_gross)

    monthly_sum = _q2(sum((m.revenue_excl_gst for m in monthly_sales), Decimal("0.00")))
    reconciliation_delta = _q2(total_rev - monthly_sum)

    avg_monthly: Optional[Decimal] = None
    highest_month: Optional[MonthlyRevenuePoint] = None
    lowest_month: Optional[MonthlyRevenuePoint] = None
    volatility_pct: Optional[Decimal] = None

    if monthly_sales:
        n = Decimal(len(monthly_sales))
        mean = total_rev / n
        avg_monthly = _q2(mean)
        highest_month = max(monthly_sales, key=lambda m: (m.revenue_excl_gst, m.month))
        lowest_month = min(monthly_sales, key=lambda m: (m.revenue_excl_gst, m.month))
        if mean != Decimal("0"):
            variance = (
                sum((m.revenue_excl_gst - mean) ** 2 for m in monthly_sales) / n
            )
            std_dev = variance.sqrt()
            volatility_pct = _q2((std_dev / mean) * HUNDRED)

    return RevenueOverviewResult(
        metadata=meta,
        total_revenue_excl_gst=total_rev,
        total_gst_amount=total_gst,
        gross_invoiced_sales_incl_gst=total_gross,
        average_monthly_revenue=avg_monthly,
        highest_revenue_month=highest_month,
        lowest_revenue_month=lowest_month,
        revenue_volatility_percent=volatility_pct,
        monthly_sales=monthly_sales,
        monthly_sum_reconciles=(reconciliation_delta == Decimal("0.00")),
        reconciliation_delta=reconciliation_delta,
    )


def get_customer_revenue(
    session: Session,
    business_id: int,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    as_of: Optional[date] = None,
) -> CustomerRevenueResult:
    """Compute customer-wise revenue (excl. GST) and top-3 concentration share."""
    meta = _load_business_and_sources(
        session=session,
        business_id=business_id,
        calculation_method=(
            "Sales vouchers grouped by party_ledger_id; revenue_excl_gst = SUM(taxable_amount); "
            "share_percent = customer_revenue / total_revenue * 100."
        ),
        from_date=from_date,
        to_date=to_date,
        as_of=as_of,
    )
    filters = _build_sales_filters(business_id, from_date, to_date, as_of)

    rows = session.execute(
        select(
            VoucherModel.party_ledger_id,
            func.coalesce(LedgerMasterModel.name, VoucherModel.party_ledger_name),
            func.count(VoucherModel.id),
            func.coalesce(func.sum(VoucherModel.taxable_amount), 0),
            func.coalesce(func.sum(-VoucherModel.gross_amount), 0),
        )
        .outerjoin(
            LedgerMasterModel, VoucherModel.party_ledger_id == LedgerMasterModel.id
        )
        .where(*filters)
        .group_by(
            VoucherModel.party_ledger_id,
            func.coalesce(LedgerMasterModel.name, VoucherModel.party_ledger_name),
        )
    ).all()

    total_rev = _q2(sum((Decimal(r[3] or 0) for r in rows), Decimal("0.00")))
    customers: list[CustomerRevenueItem] = []
    for ledger_id, name, v_count, rev, gross in rows:
        rev_dec = _q2(Decimal(rev or 0))
        gross_dec = _q2(Decimal(gross or 0))
        customers.append(
            CustomerRevenueItem(
                ledger_id=int(ledger_id or 0),
                customer_name=str(name or "Unspecified Customer"),
                voucher_count=int(v_count or 0),
                revenue_excl_gst=rev_dec,
                gross_invoiced_sales=gross_dec,
                revenue_share_percent=_safe_share_pct(rev_dec, total_rev),
            )
        )

    customers.sort(key=lambda c: (-c.revenue_excl_gst, c.customer_name))
    top_3_sum = sum((c.revenue_excl_gst for c in customers[:3]), Decimal("0.00"))
    top_3_share = _safe_share_pct(top_3_sum, total_rev) if customers else None

    return CustomerRevenueResult(
        metadata=meta,
        total_revenue_excl_gst=total_rev,
        top_3_share_percent=top_3_share,
        customers=customers,
    )


def get_product_revenue(
    session: Session,
    business_id: int,
    from_date: Optional[date] = None,
    to_date: Optional[date] = None,
    as_of: Optional[date] = None,
) -> ProductRevenueResult:
    """Compute product-wise revenue (excl. GST) from Sales inventory entries."""
    meta = _load_business_and_sources(
        session=session,
        business_id=business_id,
        calculation_method=(
            "InventoryEntryModel.amount on Sales vouchers (excl. GST), reconciled against "
            "Sales VoucherModel.taxable_amount without double-counting."
        ),
        from_date=from_date,
        to_date=to_date,
        as_of=as_of,
    )
    filters = _build_sales_filters(business_id, from_date, to_date, as_of)

    total_sales_rev = _q2(
        Decimal(
            session.scalar(
                select(func.coalesce(func.sum(VoucherModel.taxable_amount), 0)).where(
                    *filters
                )
            )
            or 0
        )
    )

    rows = session.execute(
        select(
            InventoryEntryModel.stock_item_id,
            InventoryEntryModel.stock_item_name,
            StockItemModel.base_units,
            func.coalesce(func.sum(InventoryEntryModel.billed_qty), 0),
            func.coalesce(func.sum(InventoryEntryModel.amount), 0),
        )
        .join(VoucherModel, InventoryEntryModel.voucher_id == VoucherModel.id)
        .outerjoin(
            StockItemModel, InventoryEntryModel.stock_item_id == StockItemModel.id
        )
        .where(*filters)
        .group_by(
            InventoryEntryModel.stock_item_id,
            InventoryEntryModel.stock_item_name,
            StockItemModel.base_units,
        )
    ).all()

    total_prod_rev = _q2(sum((Decimal(r[4] or 0) for r in rows), Decimal("0.00")))
    products: list[ProductRevenueItem] = []
    for item_id, name, units, qty, rev in rows:
        rev_dec = _q2(Decimal(rev or 0))
        products.append(
            ProductRevenueItem(
                stock_item_id=int(item_id) if item_id is not None else None,
                product_name=str(name),
                base_units=units,
                total_billed_qty=Decimal(qty or 0),
                revenue_excl_gst=rev_dec,
                revenue_share_percent=_safe_share_pct(rev_dec, total_prod_rev),
            )
        )

    products.sort(key=lambda p: (-p.revenue_excl_gst, p.product_name))
    delta = _q2(total_sales_rev - total_prod_rev)

    return ProductRevenueResult(
        metadata=meta,
        total_product_revenue_excl_gst=total_prod_rev,
        total_sales_revenue_excl_gst=total_sales_rev,
        reconciliation_delta=delta,
        products=products,
    )


def analyze_june_july_sales_decline(
    session: Session,
    business_id: int,
    baseline_month: str = "2026-05",
    decline_month_1: str = "2026-06",
    decline_month_2: str = "2026-07",
) -> SalesDeclineAnalysisResult:
    """Analyze May -> June -> July sales decline by customer, product, and recovery."""
    meta = _load_business_and_sources(
        session=session,
        business_id=business_id,
        calculation_method=(
            f"Compares {baseline_month}, {decline_month_1}, and {decline_month_2} Sales "
            "revenue (excl. GST) by month, customer, and stock item, and checks subsequent months."
        ),
    )

    overview = get_revenue_overview(session, business_id)
    month_map = {m.month: m for m in overview.monthly_sales}

    may_rev = month_map[baseline_month].revenue_excl_gst if baseline_month in month_map else Decimal("0.00")
    jun_rev = month_map[decline_month_1].revenue_excl_gst if decline_month_1 in month_map else Decimal("0.00")
    jul_rev = month_map[decline_month_2].revenue_excl_gst if decline_month_2 in month_map else Decimal("0.00")

    may_to_jun_amt = _q2(jun_rev - may_rev)
    may_to_jun_pct = _safe_pct_change(may_to_jun_amt, may_rev)
    jun_to_jul_amt = _q2(jul_rev - jun_rev)
    jun_to_jul_pct = _safe_pct_change(jun_to_jul_amt, jun_rev)
    may_to_jul_amt = _q2(jul_rev - may_rev)
    may_to_jul_pct = _safe_pct_change(may_to_jul_amt, may_rev)

    target_months = (baseline_month, decline_month_1, decline_month_2)
    monthly_comparison: list[MonthlyDeclineComparison] = []
    prev_val: Optional[Decimal] = None
    for m_key in target_months:
        rev_val = month_map[m_key].revenue_excl_gst if m_key in month_map else Decimal("0.00")
        chg_amt = _q2(rev_val - prev_val) if prev_val is not None else None
        chg_pct = _safe_pct_change(chg_amt, prev_val) if (chg_amt is not None and prev_val is not None) else None
        monthly_comparison.append(
            MonthlyDeclineComparison(
                month=m_key,
                revenue_excl_gst=rev_val,
                previous_month_revenue=prev_val,
                change_amount=chg_amt,
                change_percent=chg_pct,
            )
        )
        prev_val = rev_val

    # Customer-wise breakdown across May, June, July
    sales_rows = session.execute(
        select(
            VoucherModel.voucher_date,
            VoucherModel.party_ledger_id,
            func.coalesce(LedgerMasterModel.name, VoucherModel.party_ledger_name),
            VoucherModel.taxable_amount,
        )
        .outerjoin(
            LedgerMasterModel, VoucherModel.party_ledger_id == LedgerMasterModel.id
        )
        .where(
            VoucherModel.business_id == business_id,
            VoucherModel.voucher_type == "Sales",
            VoucherModel.voucher_date.is_not(None),
        )
    ).all()

    cust_names: dict[int, str] = {}
    cust_monthly: dict[int, dict[str, Decimal]] = defaultdict(
        lambda: defaultdict(lambda: Decimal("0.00"))
    )
    for v_date, lid, cname, taxable in sales_rows:
        m_key = _month_key(v_date)
        if m_key not in target_months:
            continue
        cid = int(lid or 0)
        cust_names[cid] = str(cname or "Unspecified Customer")
        cust_monthly[cid][m_key] += Decimal(taxable or 0)

    customer_contributions: list[CustomerDeclineContribution] = []
    for cid, m_vals in cust_monthly.items():
        c_may = _q2(m_vals[baseline_month])
        c_jun = _q2(m_vals[decline_month_1])
        c_jul = _q2(m_vals[decline_month_2])
        c_m2j = _q2(c_jun - c_may)
        c_j2j = _q2(c_jul - c_jun)
        c_avg = _q2((c_jun + c_jul) / Decimal("2"))
        c_var = _q2(c_avg - c_may)
        customer_contributions.append(
            CustomerDeclineContribution(
                ledger_id=cid,
                customer_name=cust_names[cid],
                may_revenue=c_may,
                june_revenue=c_jun,
                july_revenue=c_jul,
                may_to_june_change=c_m2j,
                may_to_june_percent=_safe_pct_change(c_m2j, c_may),
                june_to_july_change=c_j2j,
                june_to_july_percent=_safe_pct_change(c_j2j, c_jun),
                recent_avg_jun_jul=c_avg,
                variance_vs_may_amount=c_var,
                variance_vs_may_percent=_safe_pct_change(c_var, c_may),
            )
        )
    customer_contributions.sort(key=lambda c: (c.variance_vs_may_amount, c.customer_name))

    # Product-wise breakdown across May, June, July
    prod_rows = session.execute(
        select(
            VoucherModel.voucher_date,
            InventoryEntryModel.stock_item_id,
            InventoryEntryModel.stock_item_name,
            InventoryEntryModel.amount,
        )
        .join(VoucherModel, InventoryEntryModel.voucher_id == VoucherModel.id)
        .where(
            VoucherModel.business_id == business_id,
            VoucherModel.voucher_type == "Sales",
            VoucherModel.voucher_date.is_not(None),
        )
    ).all()

    prod_ids: dict[str, Optional[int]] = {}
    prod_monthly: dict[str, dict[str, Decimal]] = defaultdict(
        lambda: defaultdict(lambda: Decimal("0.00"))
    )
    for v_date, sid, sname, amt in prod_rows:
        m_key = _month_key(v_date)
        if m_key not in target_months:
            continue
        pname = str(sname)
        prod_ids[pname] = int(sid) if sid is not None else None
        prod_monthly[pname][m_key] += Decimal(amt or 0)

    product_contributions: list[ProductDeclineContribution] = []
    for pname, m_vals in prod_monthly.items():
        p_may = _q2(m_vals[baseline_month])
        p_jun = _q2(m_vals[decline_month_1])
        p_jul = _q2(m_vals[decline_month_2])
        p_m2j = _q2(p_jun - p_may)
        p_j2j = _q2(p_jul - p_jun)
        p_avg = _q2((p_jun + p_jul) / Decimal("2"))
        p_var = _q2(p_avg - p_may)
        product_contributions.append(
            ProductDeclineContribution(
                stock_item_id=prod_ids[pname],
                product_name=pname,
                may_revenue=p_may,
                june_revenue=p_jun,
                july_revenue=p_jul,
                may_to_june_change=p_m2j,
                may_to_june_percent=_safe_pct_change(p_m2j, p_may),
                june_to_july_change=p_j2j,
                june_to_july_percent=_safe_pct_change(p_j2j, p_jun),
                recent_avg_jun_jul=p_avg,
                variance_vs_may_amount=p_var,
                variance_vs_may_percent=_safe_pct_change(p_var, p_may),
            )
        )
    product_contributions.sort(key=lambda p: (p.variance_vs_may_amount, p.product_name))

    subsequent_months = [m for m in overview.monthly_sales if m.month > decline_month_2]
    first_recovery = next(
        (m.month for m in subsequent_months if m.revenue_excl_gst >= may_rev),
        None,
    )
    recovered = first_recovery is not None

    observed_evidence = [
        (
            f"Sales revenue (excl. GST) declined from INR {may_rev:,.2f} in {baseline_month} "
            f"to INR {jun_rev:,.2f} in {decline_month_1} ({may_to_jun_amt:+,.2f}, "
            f"{may_to_jun_pct:+.2f}%)."
        ),
        (
            f"In {decline_month_2}, revenue edged up to INR {jul_rev:,.2f} "
            f"({jun_to_jul_amt:+,.2f} / {jun_to_jul_pct:+.2f}% vs {decline_month_1}), "
            f"remaining {may_to_jul_amt:,.2f} ({may_to_jul_pct:.2f}%) below {baseline_month}."
        ),
    ]
    if customer_contributions:
        top_drop_cust = customer_contributions[0]
        observed_evidence.append(
            f"Largest customer-level decline (Jun-Jul avg vs May): {top_drop_cust.customer_name} "
            f"({top_drop_cust.variance_vs_may_amount:+,.2f})."
        )
    if product_contributions:
        top_drop_prod = product_contributions[0]
        observed_evidence.append(
            f"Largest product-level decline (Jun-Jul avg vs May): {top_drop_prod.product_name} "
            f"({top_drop_prod.variance_vs_may_amount:+,.2f})."
        )
    if recovered and first_recovery is not None:
        rec_point = month_map[first_recovery]
        observed_evidence.append(
            f"Revenue recovered above the {baseline_month} baseline in {first_recovery} "
            f"(INR {rec_point.revenue_excl_gst:,.2f})."
        )

    missing_evidence = [
        "Tally XML accounting records do not contain operational root causes "
        "(e.g., machine downtime, raw-material delays, seasonal shutdowns, or order cancellations); "
        "qualitative causes cannot be confirmed from ledger data alone."
    ]

    return SalesDeclineAnalysisResult(
        metadata=meta,
        may_revenue=may_rev,
        june_revenue=jun_rev,
        july_revenue=jul_rev,
        may_to_june_change_amount=may_to_jun_amt,
        may_to_june_change_percent=may_to_jun_pct,
        june_to_july_change_amount=jun_to_jul_amt,
        june_to_july_change_percent=jun_to_jul_pct,
        may_to_july_change_amount=may_to_jul_amt,
        may_to_july_change_percent=may_to_jul_pct,
        monthly_comparison=monthly_comparison,
        customer_contributions=customer_contributions,
        product_contributions=product_contributions,
        subsequent_recovery_months=subsequent_months,
        recovered_above_may_baseline=recovered,
        first_recovery_month=first_recovery,
        observed_evidence=observed_evidence,
        missing_evidence=missing_evidence,
    )
