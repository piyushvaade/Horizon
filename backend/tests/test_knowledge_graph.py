"""Tests for Phase 7 NetworkX financial knowledge graph and restricted traversal."""

from __future__ import annotations

import pytest

from app.core.exceptions import RestrictedAccessError
from app.db.database import get_session_factory
from app.security.auth_service import AuthenticatedActor
from app.services.knowledge_graph import (
    build_financial_knowledge_graph,
    invalidate_knowledge_graph,
    trace_metric_supporting_records,
    traverse_customer_invoices_and_receipts,
    traverse_invoice_products,
    traverse_loan_repayments,
)

OWNER = AuthenticatedActor(
    session_id="owner-s",
    user_id=1,
    business_id=1,
    business_name="Shree Ganesh Polymers",
    role="owner",
    display_name="Mr. Kulkarni",
    email="kulkarni@shreeganeshpolymers.in",
)

LENDER = AuthenticatedActor(
    session_id="lender-s",
    user_id=2,
    business_id=1,
    business_name="Shree Ganesh Polymers",
    role="lender",
    display_name="Ms. Iyer",
    email="iyer@horizonlending.in",
)


def test_knowledge_graph_nodes_and_edges_from_mysql() -> None:
    """Verify graph builds expected node types and relationships from MySQL."""
    invalidate_knowledge_graph(1)
    with get_session_factory()() as db:
        g = build_financial_knowledge_graph(db, business_id=1)

    node_types = {d.get("node_type") for _, d in g.nodes(data=True)}
    assert {
        "business",
        "customer",
        "supplier",
        "ledger",
        "sales_invoice",
        "purchase_invoice",
        "receipt",
        "payment",
        "loan",
        "loan_repayment",
        "stock_item",
    }.issubset(node_types)

    relations = {d.get("relation") for _, _, d in g.edges(data=True)}
    assert {
        "BUSINESS_HAS_CUSTOMER",
        "BUSINESS_HAS_SUPPLIER",
        "CUSTOMER_HAS_INVOICE",
        "INVOICE_CONTAINS_PRODUCT",
        "RECEIPT_SETTLES_INVOICE",
        "PAYMENT_SETTLES_PURCHASE",
        "BUSINESS_HAS_LOAN",
        "REPAYMENT_REDUCES_LOAN",
    }.issubset(relations)


def test_owner_traversals_and_lender_restrictions() -> None:
    """Owner can traverse all relationships; lender is blocked when permissions are off."""
    with get_session_factory()() as db:
        # Owner: loan repayments
        loan_res = traverse_loan_repayments(db, OWNER, max_repayments=5)
        assert loan_res["loan"] == "Term Loan - Sahyadri Co-op Bank"
        assert len(loan_res["repayments"]) == 5

        # Owner: metric -> supporting records
        rev_sources = trace_metric_supporting_records(db, OWNER, "revenue", limit=3)
        assert len(rev_sources) == 3
        assert all(s.startswith("Sales ") for s in rev_sources)

        # Lender: blocked by default-deny
        with pytest.raises(RestrictedAccessError):
            traverse_loan_repayments(db, LENDER)
        with pytest.raises(RestrictedAccessError):
            traverse_customer_invoices_and_receipts(db, LENDER, customer_ledger_id=19)
        with pytest.raises(RestrictedAccessError):
            traverse_invoice_products(db, LENDER, voucher_id=1)
        with pytest.raises(RestrictedAccessError):
            trace_metric_supporting_records(db, LENDER, "revenue")
