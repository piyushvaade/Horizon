"""Cached, authorization-enforced local retriever over TallyXMLLoader Documents."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Optional

from langchain_core.documents import Document

from app.ai.loaders.tally_xml_loader import TallyXMLLoader
from app.core.config import get_settings
from app.security.auth_service import AuthenticatedActor
from app.security.permissions import anonymize_customer_name, sanitize_sources

_DOC_CACHE: dict[str, tuple[int, int, list[Document]]] = {}
_VOUCHER_REF_RE = re.compile(r"\b(?:SGP/\d{4}/\d+|PY-\d+|RC-\d+|PR-\d+)\b", re.IGNORECASE)
_MONTH_RE = re.compile(r"\b(202[56]-\d{2})\b")


def invalidate_document_cache() -> None:
    """Clear cached Tally XML documents."""
    _DOC_CACHE.clear()


def load_cached_documents(
    xml_path: Optional[str | Path] = None,
    business_id: int = 1,
) -> list[Document]:
    """Load and cache Tally XML Documents; invalidate when file mtime or size changes."""
    path = Path(xml_path) if xml_path is not None else get_settings().resolved_tally_xml_path
    key = str(path.resolve()) if path.exists() else str(path)
    if path.is_file():
        stat = path.stat()
        cached = _DOC_CACHE.get(key)
        if cached is not None and cached[0] == stat.st_mtime_ns and cached[1] == stat.st_size:
            return cached[2]

    docs = TallyXMLLoader(path, business_id=business_id).load()
    if path.is_file():
        stat = path.stat()
        _DOC_CACHE[key] = (stat.st_mtime_ns, stat.st_size, docs)
    return docs


def retrieve_relevant_documents(
    question: str,
    xml_path: Optional[str | Path] = None,
    business_id: int = 1,
    top_k: int = 5,
) -> list[Document]:
    """Retrieve up to top_k relevant Tally XML Documents using exact + keyword scoring."""
    docs = load_cached_documents(xml_path=xml_path, business_id=business_id)
    q_lower = question.lower()
    v_refs = {m.group(0).lower() for m in _VOUCHER_REF_RE.finditer(question)}
    months = {m.group(0) for m in _MONTH_RE.finditer(question)}
    tokens = {t for t in re.findall(r"[a-z0-9]{3,}", q_lower)}

    # Map natural-language terms to Tally voucher/record types
    if "june" in q_lower:
        months.add("2026-06")
    if "july" in q_lower:
        months.add("2026-07")
    if "may" in q_lower:
        months.add("2026-05")

    scored: list[tuple[int, Document]] = []
    for doc in docs:
        score = 0
        meta = doc.metadata
        content_lower = doc.page_content.lower()

        vnum = str(meta.get("voucher_number") or "").lower()
        if vnum and vnum in v_refs:
            score += 100

        vdate = str(meta.get("voucher_date") or "")
        if any(vdate.startswith(m) for m in months):
            score += 25

        vtype = str(meta.get("voucher_type") or "").lower()
        if vtype and vtype in q_lower:
            score += 15
        if ("loan" in q_lower or "debt" in q_lower or "emi" in q_lower) and meta.get(
            "record_type"
        ) in {"loan_repayment", "ledger_master"}:
            score += 20
        if ("receivable" in q_lower or "owe" in q_lower or "paid" in q_lower) and vtype in {
            "sales",
            "receipt",
        }:
            score += 10
        if ("expense" in q_lower or "rent" in q_lower or "salary" in q_lower) and vtype == "payment":
            score += 10

        for tok in tokens:
            if tok in content_lower:
                score += 3

        if score > 0:
            scored.append((score, doc))

    scored.sort(key=lambda item: item[0], reverse=True)
    return [doc for _, doc in scored[:top_k]]


def filter_authorized_documents(
    docs: list[Document],
    actor: AuthenticatedActor,
    permissions: dict[str, bool],
) -> list[Document]:
    """Enforce document-level and field-level authorization before Gemini sees any doc."""
    if actor.role == "owner":
        return [d for d in docs if d.metadata.get("business_id") == actor.business_id]

    hide_identities = not permissions.get("customer_identities", False)
    hide_txns = not permissions.get("customer_transactions", False)
    hide_bank = not permissions.get("bank_details", False)
    hide_supplier = not permissions.get("supplier_details", False)

    authorized: list[Document] = []
    seen_customers: list[str] = []

    for doc in docs:
        if doc.metadata.get("business_id") != actor.business_id:
            continue
        req_cats = doc.metadata.get("permission_categories") or []
        # Require at least one authorized category, and block supplier/bank/txn docs if denied
        if not any(permissions.get(c, False) for c in req_cats):
            continue
        if hide_supplier and "supplier_details" in req_cats:
            continue
        if hide_txns and doc.metadata.get("record_type") in {"sales", "receipt"}:
            continue

        new_meta = dict(doc.metadata)
        cust_name = new_meta.get("customer_name")
        if hide_identities and isinstance(cust_name, str) and cust_name:
            if cust_name not in seen_customers:
                seen_customers.append(cust_name)
            anon = anonymize_customer_name(seen_customers.index(cust_name))
            new_meta["customer_name"] = anon
            if new_meta.get("ledger_name") == cust_name:
                new_meta["ledger_name"] = anon

        if hide_txns:
            new_meta.pop("voucher_number", None)
            new_meta.pop("bill_reference", None)

        if hide_bank and isinstance(new_meta.get("ledger_name"), str):
            if "bank" in str(new_meta["ledger_name"]).lower():
                new_meta["ledger_name"] = "[Bank Account Redacted]"

        cleaned_content = sanitize_sources(
            [doc.page_content],
            permissions,
            known_customer_names=seen_customers if hide_identities else None,
        )[0]

        authorized.append(Document(page_content=cleaned_content, metadata=new_meta))

    return authorized
