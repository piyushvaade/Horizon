"""Tests for TallyXMLLoader, cached retrieval, field-level auth, and LangGraph RAG."""

from __future__ import annotations

from pathlib import Path

import pytest

from app.ai.graph.assistant_graph import run_assistant_graph
from app.ai.loaders.tally_xml_loader import TallyXMLLoadError, TallyXMLLoader
from app.ai.retrieval.tally_retriever import (
    filter_authorized_documents,
    invalidate_document_cache,
    load_cached_documents,
    retrieve_relevant_documents,
)
from app.db.database import get_session_factory
from app.schemas.sharing import SHARING_CATEGORIES
from app.security.auth_service import AuthenticatedActor

REAL_XML_PATH = (
    Path(__file__).resolve().parents[2] / "data" / "shree_ganesh_polymers_tally.xml"
)

OWNER = AuthenticatedActor(
    session_id="rag-owner",
    user_id=1,
    business_id=1,
    business_name="Shree Ganesh Polymers",
    role="owner",
    display_name="Mr. Kulkarni",
    email="kulkarni@shreeganeshpolymers.in",
)

LENDER = AuthenticatedActor(
    session_id="rag-lender",
    user_id=2,
    business_id=1,
    business_name="Shree Ganesh Polymers",
    role="lender",
    display_name="Ms. Iyer",
    email="iyer@horizonlending.in",
)


def test_tally_xml_loader_real_dataset_and_errors(tmp_path: Path) -> None:
    """Verify TallyXMLLoader loads 806 records and handles missing/malformed XML."""
    docs = TallyXMLLoader(REAL_XML_PATH, business_id=1).load()
    assert len(docs) == 806
    assert any(d.metadata.get("record_type") == "sales" for d in docs)
    assert any(d.metadata.get("record_type") == "loan_repayment" for d in docs)

    with pytest.raises(TallyXMLLoadError, match="not found"):
        TallyXMLLoader(tmp_path / "missing.xml").load()

    bad_xml = tmp_path / "bad.xml"
    bad_xml.write_text("<ENVELOPE><BROKEN></ENVELOPE>", encoding="utf-8")
    with pytest.raises(TallyXMLLoadError, match="Malformed"):
        TallyXMLLoader(bad_xml).load()


def test_cached_retrieval_and_lender_field_redaction() -> None:
    """Verify cache reuse, relevance ranking, and lender field-level anonymization."""
    invalidate_document_cache()
    docs1 = load_cached_documents(REAL_XML_PATH, business_id=1)
    docs2 = load_cached_documents(REAL_XML_PATH, business_id=1)
    assert docs1 is docs2

    hits = retrieve_relevant_documents("SGP/2512/0001", REAL_XML_PATH, top_k=3)
    assert len(hits) >= 1
    assert hits[0].metadata.get("voucher_number") == "SGP/2512/0001"

    # Owner sees full document
    owner_docs = filter_authorized_documents(
        hits, OWNER, {k: True for k in SHARING_CATEGORIES}
    )
    assert len(owner_docs) == len(hits)
    assert "Ashoka Auto Components Pvt Ltd" in owner_docs[0].page_content

    # Lender with default-deny sees 0 documents
    lender_none = filter_authorized_documents(
        hits, LENDER, {k: False for k in SHARING_CATEGORIES}
    )
    assert lender_none == []


def test_langgraph_rag_end_to_end_with_owner() -> None:
    """Verify StateGraph retrieves and validates XML evidence alongside MySQL tools."""
    with get_session_factory()() as db:
        state = run_assistant_graph(
            db=db,
            actor=OWNER,
            chat_session_id="rag-e2e",
            question="Why did sales decline in June and July?",
            llm_caller=lambda s, u: ("Grounded RAG answer.", "mock-gemini-2.5-flash"),
        )
    assert state["route_status"] == "authorized"
    assert state["retrieval_status"] == "ok"
    assert len(state["authorized_document_context"]) >= 1
    assert len(state["document_source_references"]) >= 1
