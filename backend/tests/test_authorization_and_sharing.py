"""Tests for Phase 5 authorization, sharing permissions, anonymization, and data requests."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.core.exceptions import RestrictedAccessError
from app.db.database import get_session_factory
from app.schemas.sharing import SHARING_CATEGORIES
from app.security.auth_service import AuthenticatedActor
from app.security.permissions import (
    anonymize_customer_name,
    get_permission_version,
    require_category,
    sanitize_sources,
)


def _demo_session(client: TestClient, role: str) -> str:
    resp = client.post("/api/session/demo", json={"role": role})
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "success"
    assert body["data"]["role"] == role
    return body["data"]["session_id"]


def test_unauthenticated_and_spoofed_role_header_rejected(client: TestClient) -> None:
    """Requests without a valid server session or with spoofed X-Horizon-Role are rejected."""
    resp = client.get("/api/sharing", headers={"X-Horizon-Role": "owner"})
    assert resp.status_code == 401


def test_lender_cannot_modify_or_preview_sharing_permissions(client: TestClient) -> None:
    """Lender role escalation attempts on owner-only sharing endpoints return 403."""
    lender_sid = _demo_session(client, "lender")
    headers = {"X-Horizon-Session": lender_sid}

    assert client.get("/api/sharing", headers=headers).status_code == 403
    assert (
        client.post(
            "/api/sharing/preview",
            headers=headers,
            json={"permissions": {k: True for k in SHARING_CATEGORIES}},
        ).status_code
        == 403
    )
    assert (
        client.put(
            "/api/sharing",
            headers=headers,
            json={"permissions": {k: True for k in SHARING_CATEGORIES}},
        ).status_code
        == 403
    )


def test_owner_preview_update_and_revocation_invalidate_cache(client: TestClient) -> None:
    """Owner can preview (non-persisting), update, and revoke permissions immediately."""
    owner_sid = _demo_session(client, "owner")
    headers = {"X-Horizon-Session": owner_sid}

    # Initial state
    initial = client.get("/api/sharing", headers=headers)
    assert initial.status_code == 200
    orig_perms = initial.json()["data"]["permissions"]

    v_before = get_permission_version(1)

    # Preview with all enabled must NOT persist
    all_true = {k: True for k in SHARING_CATEGORIES}
    prev = client.post(
        "/api/sharing/preview", headers=headers, json={"permissions": all_true}
    )
    assert prev.status_code == 200
    assert len(prev.json()["data"]["visible_to_lender"]) == len(SHARING_CATEGORIES)
    assert client.get("/api/sharing", headers=headers).json()["data"]["permissions"] == orig_perms

    # Persist selective update then revoke back to default-deny
    selective = {k: (k == "revenue_summary") for k in SHARING_CATEGORIES}
    upd = client.put("/api/sharing", headers=headers, json={"permissions": selective})
    assert upd.status_code == 200
    assert upd.json()["data"]["permissions"]["revenue_summary"] is True
    assert upd.json()["data"]["permissions"]["cash_flow_summary"] is False
    assert get_permission_version(1) > v_before

    # Revoke all back to False
    all_false = {k: False for k in SHARING_CATEGORIES}
    rev = client.put("/api/sharing", headers=headers, json={"permissions": all_false})
    assert rev.status_code == 200
    assert all(v is False for v in rev.json()["data"]["permissions"].values())


def test_default_deny_and_require_category_guard() -> None:
    """Lender is denied restricted categories while owner is allowed."""
    lender = AuthenticatedActor(
        session_id="s1",
        user_id=2,
        business_id=1,
        business_name="Shree Ganesh Polymers",
        role="lender",
        display_name="Ms. Iyer",
        email="iyer@horizonlending.in",
    )
    owner = AuthenticatedActor(
        session_id="s2",
        user_id=1,
        business_id=1,
        business_name="Shree Ganesh Polymers",
        role="owner",
        display_name="Mr. Kulkarni",
        email="kulkarni@shreeganeshpolymers.in",
    )
    perms = {k: False for k in SHARING_CATEGORIES}
    require_category(owner, perms, "cash_flow_summary")
    with pytest.raises(RestrictedAccessError):
        require_category(lender, perms, "cash_flow_summary")


def test_anonymization_and_source_sanitization() -> None:
    """Restricted customer names, invoice IDs, and bank names are redacted."""
    assert anonymize_customer_name(0) == "Customer A"
    assert anonymize_customer_name(1) == "Customer B"

    perms = {k: False for k in SHARING_CATEGORIES}
    sources = [
        "Sales SGP/2512/0001 to Ashoka Auto Components Pvt Ltd via Union Commerce Bank - CA 4417"
    ]
    cleaned = sanitize_sources(
        sources, perms, known_customer_names=["Ashoka Auto Components Pvt Ltd"]
    )
    assert "Ashoka Auto Components Pvt Ltd" not in cleaned[0]
    assert "SGP/2512/0001" not in cleaned[0]
    assert "Union Commerce Bank" not in cleaned[0]
    assert "Customer A" in cleaned[0]


def test_information_request_workflow_approve_and_revoke(client: TestClient) -> None:
    """Lender requests cash_flow_summary -> Owner approves -> permission enabled."""
    owner_sid = _demo_session(client, "owner")
    lender_sid = _demo_session(client, "lender")
    owner_h = {"X-Horizon-Session": owner_sid}
    lender_h = {"X-Horizon-Session": lender_sid}

    # Ensure cash_flow_summary starts disabled
    all_false = {k: False for k in SHARING_CATEGORIES}
    client.put("/api/sharing", headers=owner_h, json={"permissions": all_false})

    # Lender creates request
    req_resp = client.post(
        "/api/data-requests",
        headers=lender_h,
        json={
            "category": "cash_flow_summary",
            "reason": "Need monthly cash flow to verify DSCR.",
        },
    )
    assert req_resp.status_code == 200
    req_id = req_resp.json()["data"]["id"]
    assert req_resp.json()["data"]["status"] == "pending"

    # Lender cannot approve their own request
    assert (
        client.post(
            f"/api/data-requests/{req_id}/respond",
            headers=lender_h,
            json={"decision": "approve"},
        ).status_code
        == 403
    )

    # Owner approves -> cash_flow_summary becomes True
    app_resp = client.post(
        f"/api/data-requests/{req_id}/respond",
        headers=owner_h,
        json={"decision": "approve", "response_note": "Approved for underwriting."},
    )
    assert app_resp.status_code == 200
    assert app_resp.json()["data"]["status"] == "approved"

    sharing_after = client.get("/api/sharing", headers=owner_h).json()["data"]["permissions"]
    assert sharing_after["cash_flow_summary"] is True

    # Reset back to default-deny
    client.put("/api/sharing", headers=owner_h, json={"permissions": all_false})
