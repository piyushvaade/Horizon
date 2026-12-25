"""End-to-end API tests for Phase 6B lender dashboard, sharing, and revocation."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.schemas.sharing import SHARING_CATEGORIES


def _headers(client: TestClient, role: str) -> dict[str, str]:
    resp = client.post("/api/session/demo", json={"role": role})
    assert resp.status_code == 200
    return {"X-Horizon-Session": resp.json()["data"]["session_id"]}


def test_complete_lender_sharing_request_approval_and_revocation_workflow(
    client: TestClient,
) -> None:
    """Test: share revenue only -> deny concentration -> request -> approve -> anonymize -> revoke."""
    oh = _headers(client, "owner")
    lh = _headers(client, "lender")

    # 1. Owner shares revenue_summary only
    rev_only = {k: (k == "revenue_summary") for k in SHARING_CATEGORIES}
    assert (
        client.put("/api/sharing", headers=oh, json={"permissions": rev_only}).status_code
        == 200
    )

    # 2. Lender retrieves revenue-stability (200) and credit-overview (partial)
    rs = client.get("/api/revenue-stability", headers=lh)
    assert rs.status_code == 200
    assert rs.json()["data"]["average_monthly_revenue"] == 5464838.54

    co = client.get("/api/lender/credit-overview", headers=lh)
    assert co.status_code == 200
    co_data = co.json()["data"]
    assert co_data["annual_revenue"] == 65578062.5
    assert co_data["total_receivables"] is None
    assert co_data["existing_debt"] is None
    assert co_data["estimated_dscr"] is None
    assert "total_receivables" in co_data["restricted_fields"]

    # 3. Lender attempts to retrieve customer-concentration and receivables-ageing -> 403
    cc_denied = client.get("/api/customer-concentration", headers=lh)
    assert cc_denied.status_code == 403
    assert cc_denied.json()["status"] == "restricted"
    assert cc_denied.json()["required_permission"] == "customer_concentration"

    ra_denied = client.get("/api/receivables-ageing", headers=lh)
    assert ra_denied.status_code == 403

    # 4. Lender requests customer_concentration
    req_resp = client.post(
        "/api/data-requests",
        headers=lh,
        json={
            "category": "customer_concentration",
            "reason": "Need top-3 customer share for concentration risk.",
        },
    )
    assert req_resp.status_code == 200
    req_id = req_resp.json()["data"]["id"]

    # 5. Owner approves request
    app_resp = client.post(
        f"/api/data-requests/{req_id}/respond",
        headers=oh,
        json={"decision": "approve"},
    )
    assert app_resp.status_code == 200
    assert app_resp.json()["data"]["status"] == "approved"

    # 6. Lender receives newly authorized customer-concentration (anonymized!)
    cc_ok = client.get("/api/customer-concentration?top_n=3", headers=lh)
    assert cc_ok.status_code == 200
    cc_data = cc_ok.json()["data"]
    assert cc_data["top_3_share_percent"] == 47.92
    assert cc_data["identities_shared"] is False
    assert cc_data["restricted_fields"] == ["customer_identities"]
    assert [c["display_name"] for c in cc_data["customers"]] == [
        "Customer A",
        "Customer B",
        "Customer C",
    ]

    # 7. Owner revokes all permissions
    all_false = {k: False for k in SHARING_CATEGORIES}
    assert (
        client.put("/api/sharing", headers=oh, json={"permissions": all_false}).status_code
        == 200
    )

    # 8. Lender loses access immediately
    assert client.get("/api/revenue-stability", headers=lh).status_code == 403
    assert client.get("/api/customer-concentration", headers=lh).status_code == 403


def test_lender_credit_assessment_insufficient_vs_authorized(client: TestClient) -> None:
    """Credit assessment returns insufficient_information when core categories are off."""
    oh = _headers(client, "owner")
    lh = _headers(client, "lender")

    all_false = {k: False for k in SHARING_CATEGORIES}
    client.put("/api/sharing", headers=oh, json={"permissions": all_false})

    ca_insuff = client.get("/api/lender/credit-assessment", headers=lh)
    assert ca_insuff.status_code == 200
    assert ca_insuff.json()["data"]["recommendation"] == "insufficient_information"
    assert ca_insuff.json()["data"]["supporting_metrics"]["annual_revenue"] is None

    # Enable core categories
    core_on = {
        k: (k in {"revenue_summary", "existing_debt", "cash_flow_summary"})
        for k in SHARING_CATEGORIES
    }
    client.put("/api/sharing", headers=oh, json={"permissions": core_on})

    ca_ok = client.get("/api/lender/credit-assessment", headers=lh)
    assert ca_ok.status_code == 200
    ca_data = ca_ok.json()["data"]
    assert ca_data["recommendation"] == "yes_with_conditions"
    assert ca_data["supporting_metrics"]["annual_revenue"] == 65578062.5
    assert ca_data["supporting_metrics"]["estimated_dscr"] == 1.73

    # Reset
    client.put("/api/sharing", headers=oh, json={"permissions": all_false})
