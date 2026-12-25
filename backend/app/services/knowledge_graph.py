"""Derived NetworkX MultiDiGraph for relationship retrieval and evidence tracing.

MySQL remains the authoritative financial database; this graph only models
verified entity relationships and source record provenance.
"""

from __future__ import annotations

from typing import Any, Optional

import networkx as nx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.accounting import (
    BillAllocationModel,
    InventoryEntryModel,
    LedgerMasterModel,
    StockItemModel,
    VoucherModel,
)
from app.models.business import Business, ImportBatch
from app.security.auth_service import AuthenticatedActor
from app.security.permissions import (
    anonymize_customer_name,
    get_lender_permissions,
    require_category,
    sanitize_sources,
)

_GRAPH_CACHE: dict[int, tuple[int, nx.MultiDiGraph]] = {}


def invalidate_knowledge_graph(business_id: Optional[int] = None) -> None:
    """Invalidate cached knowledge graph(s) when source data changes."""
    if business_id is None:
        _GRAPH_CACHE.clear()
    else:
        _GRAPH_CACHE.pop(business_id, None)


def build_financial_knowledge_graph(db: Session, business_id: int) -> nx.MultiDiGraph:
    """Build or return cached MultiDiGraph from validated MySQL records."""
    latest_batch = db.scalar(
        select(ImportBatch)
        .where(ImportBatch.business_id == business_id)
        .order_by(ImportBatch.id.desc())
        .limit(1)
    )
    batch_id = latest_batch.id if latest_batch else 0
    cached = _GRAPH_CACHE.get(business_id)
    if cached is not None and cached[0] == batch_id:
        return cached[1]

    business = db.get(Business, business_id)
    if business is None:
        raise ValueError(f"Business id={business_id} not found.")

    g = nx.MultiDiGraph()
    biz_node = f"business:{business.id}"
    g.add_node(biz_node, node_type="business", label=business.name, source_id=business.id)

    ledgers = db.scalars(
        select(LedgerMasterModel).where(LedgerMasterModel.business_id == business_id)
    ).all()
    for l in ledgers:
        if l.ledger_role == "customer":
            ntype, rel = "customer", "BUSINESS_HAS_CUSTOMER"
        elif l.ledger_role == "supplier":
            ntype, rel = "supplier", "BUSINESS_HAS_SUPPLIER"
        elif l.ledger_role == "loan_liability":
            ntype, rel = "loan", "BUSINESS_HAS_LOAN"
        else:
            ntype, rel = "ledger", "BUSINESS_HAS_LEDGER"
        lnode = f"{ntype}:{l.id}"
        g.add_node(
            lnode,
            node_type=ntype,
            label=l.name,
            ledger_role=l.ledger_role,
            source_id=l.id,
        )
        g.add_edge(biz_node, lnode, relation=rel)

    stocks = db.scalars(
        select(StockItemModel).where(StockItemModel.business_id == business_id)
    ).all()
    for s in stocks:
        snode = f"stock_item:{s.id}"
        g.add_node(snode, node_type="stock_item", label=s.name, source_id=s.id)

    vouchers = db.scalars(
        select(VoucherModel).where(VoucherModel.business_id == business_id)
    ).all()
    voucher_node_map: dict[int, str] = {}
    for v in vouchers:
        if v.voucher_type == "Sales":
            ntype = "sales_invoice"
        elif v.voucher_type == "Purchase":
            ntype = "purchase_invoice"
        elif v.voucher_type == "Receipt":
            ntype = "receipt"
        elif v.voucher_type == "Payment" and v.loan_principal_amount is not None:
            ntype = "loan_repayment"
        elif v.voucher_type == "Payment":
            ntype = "payment"
        else:
            ntype = "voucher"

        vnode = f"{ntype}:{v.id}"
        voucher_node_map[v.id] = vnode
        g.add_node(
            vnode,
            node_type=ntype,
            voucher_number=v.voucher_number,
            voucher_type=v.voucher_type,
            voucher_date=v.voucher_date.isoformat() if v.voucher_date else None,
            source_id=v.id,
        )

        if v.voucher_type == "Sales" and v.party_ledger_id:
            g.add_edge(
                f"customer:{v.party_ledger_id}",
                vnode,
                relation="CUSTOMER_HAS_INVOICE",
            )
        elif v.voucher_type == "Purchase" and v.party_ledger_id:
            g.add_edge(
                f"supplier:{v.party_ledger_id}",
                vnode,
                relation="SUPPLIER_HAS_PURCHASE",
            )
        elif ntype == "loan_repayment":
            for l in ledgers:
                if l.ledger_role == "loan_liability":
                    g.add_edge(
                        vnode,
                        f"loan:{l.id}",
                        relation="REPAYMENT_REDUCES_LOAN",
                    )

    inv_entries = db.scalars(
        select(InventoryEntryModel).where(InventoryEntryModel.business_id == business_id)
    ).all()
    for inv in inv_entries:
        vnode = voucher_node_map.get(inv.voucher_id)
        if vnode and inv.stock_item_id:
            g.add_edge(
                vnode,
                f"stock_item:{inv.stock_item_id}",
                relation="INVOICE_CONTAINS_PRODUCT",
            )

    agst_allocs = db.scalars(
        select(BillAllocationModel).where(
            BillAllocationModel.business_id == business_id,
            BillAllocationModel.bill_type == "Agst Ref",
            BillAllocationModel.target_voucher_id.is_not(None),
        )
    ).all()
    for ba in agst_allocs:
        src_node = voucher_node_map.get(ba.voucher_id)
        tgt_node = voucher_node_map.get(ba.target_voucher_id)  # type: ignore[arg-type]
        if src_node and tgt_node:
            rel = (
                "RECEIPT_SETTLES_INVOICE"
                if src_node.startswith("receipt:")
                else "PAYMENT_SETTLES_PURCHASE"
            )
            g.add_edge(src_node, tgt_node, relation=rel, bill_name=ba.bill_name)

    _GRAPH_CACHE[business_id] = (batch_id, g)
    return g


def traverse_customer_invoices_and_receipts(
    db: Session,
    actor: AuthenticatedActor,
    customer_ledger_id: int,
    max_invoices: int = 25,
) -> dict[str, Any]:
    """Bounded traversal: Customer -> Sales Invoices -> Allocated Receipts."""
    perms = get_lender_permissions(db, actor.business_id)
    require_category(actor, perms, "receivables_summary")
    require_category(actor, perms, "customer_transactions")

    g = build_financial_knowledge_graph(db, actor.business_id)
    cnode = f"customer:{customer_ledger_id}"
    if cnode not in g:
        return {"customer": None, "invoices": []}

    hide_id = actor.role == "lender" and not perms.get("customer_identities", False)
    cust_label = (
        anonymize_customer_name(0) if hide_id else g.nodes[cnode].get("label")
    )

    invoices: list[dict[str, Any]] = []
    for _, inv_node, edata in g.out_edges(cnode, data=True):
        if edata.get("relation") != "CUSTOMER_HAS_INVOICE":
            continue
        inv_attrs = g.nodes[inv_node]
        receipts = [
            {
                "voucher_number": g.nodes[u].get("voucher_number"),
                "voucher_date": g.nodes[u].get("voucher_date"),
            }
            for u, _, r_data in g.in_edges(inv_node, data=True)
            if r_data.get("relation") == "RECEIPT_SETTLES_INVOICE"
        ]
        invoices.append(
            {
                "voucher_number": inv_attrs.get("voucher_number"),
                "voucher_date": inv_attrs.get("voucher_date"),
                "allocated_receipts": receipts,
            }
        )
        if len(invoices) >= max_invoices:
            break

    return {"customer": cust_label, "invoices": invoices}


def traverse_invoice_products(
    db: Session,
    actor: AuthenticatedActor,
    voucher_id: int,
) -> dict[str, Any]:
    """Bounded traversal: Sales Invoice -> Stock Items."""
    perms = get_lender_permissions(db, actor.business_id)
    require_category(actor, perms, "revenue_summary")
    if actor.role == "lender":
        require_category(actor, perms, "customer_transactions")

    g = build_financial_knowledge_graph(db, actor.business_id)
    vnode = f"sales_invoice:{voucher_id}"
    if vnode not in g:
        return {"invoice": None, "products": []}

    products = [
        g.nodes[v].get("label")
        for _, v, edata in g.out_edges(vnode, data=True)
        if edata.get("relation") == "INVOICE_CONTAINS_PRODUCT"
    ]
    return {
        "invoice": g.nodes[vnode].get("voucher_number"),
        "products": products,
    }


def traverse_loan_repayments(
    db: Session,
    actor: AuthenticatedActor,
    max_repayments: int = 25,
) -> dict[str, Any]:
    """Bounded traversal: Loan -> Repayment Vouchers."""
    perms = get_lender_permissions(db, actor.business_id)
    require_category(actor, perms, "existing_debt")

    g = build_financial_knowledge_graph(db, actor.business_id)
    loan_nodes = [
        n for n, d in g.nodes(data=True) if d.get("node_type") == "loan"
    ]
    if not loan_nodes:
        return {"loan": None, "repayments": []}

    lnode = loan_nodes[0]
    repayments = []
    for u, _, edata in g.in_edges(lnode, data=True):
        if edata.get("relation") == "REPAYMENT_REDUCES_LOAN":
            repayments.append(
                {
                    "voucher_number": g.nodes[u].get("voucher_number"),
                    "voucher_date": g.nodes[u].get("voucher_date"),
                }
            )
            if len(repayments) >= max_repayments:
                break

    return {"loan": g.nodes[lnode].get("label"), "repayments": repayments}


def trace_metric_supporting_records(
    db: Session,
    actor: AuthenticatedActor,
    metric_name: str,
    limit: int = 10,
) -> list[str]:
    """Map a financial metric to supporting source voucher identifiers with auth."""
    perms = get_lender_permissions(db, actor.business_id)
    metric_category_map = {
        "revenue": "revenue_summary",
        "receivables": "receivables_summary",
        "existing_debt": "existing_debt",
        "expenses": "expense_details",
        "payables": "supplier_details",
    }
    req_cat = metric_category_map.get(metric_name)
    if req_cat:
        require_category(actor, perms, req_cat)

    g = build_financial_knowledge_graph(db, actor.business_id)
    node_type_map = {
        "revenue": "sales_invoice",
        "receivables": "sales_invoice",
        "existing_debt": "loan_repayment",
        "expenses": "payment",
        "payables": "purchase_invoice",
    }
    target_type = node_type_map.get(metric_name, "sales_invoice")
    raw_sources = [
        f"{d.get('voucher_type')} {d.get('voucher_number')} ({d.get('voucher_date')})"
        for _, d in g.nodes(data=True)
        if d.get("node_type") == target_type
    ][:limit]

    if actor.role == "lender":
        return sanitize_sources(raw_sources, perms)
    return raw_sources
