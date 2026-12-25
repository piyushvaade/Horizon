"""API tests for Phase 6A owner dashboard REST endpoints (A03–A11)."""

from __future__ import annotations

from fastapi.testclient import TestClient


def _owner_headers(client: TestClient) -> dict[str, str]:
    resp = client.post("/api/session/demo", json={"role": "owner"})
    assert resp.status_code == 200
    return {"X-Horizon-Session": resp.json()["data"]["session_id"]}


def _lender_headers(client: TestClient) -> dict[str, str]:
    resp = client.post("/api/session/demo", json={"role": "lender"})
    assert resp.status_code == 200
    return {"X-Horizon-Session": resp.json()["data"]["session_id"]}


def test_owner_endpoints_return_real_mysql_data(client: TestClient) -> None:
    """Verify all owner dashboard endpoints return 200 with real MySQL-derived values."""
    h = _owner_headers(client)

    ov = client.get("/api/overview", headers=h)
    assert ov.status_code == 200
    ov_data = ov.json()["data"]
    assert ov_data["business_name"] == "Shree Ganesh Polymers"
    assert ov_data["total_revenue"] == 65578062.5
    assert ov_data["operating_expenses"] == 18723264.0
    assert ov_data["total_receivables"] == 10577473.39
    assert ov_data["cash_balance"] == 6738694.35
    assert ov_data["existing_debt"] == 1480000.0

    ms = client.get("/api/monthly-sales", headers=h)
    assert ms.status_code == 200
    assert len(ms.json()["data"]["monthly_sales"]) == 12

    sd = client.get("/api/sales-decline?from_month=2026-05&to_month=2026-07", headers=h)
    assert sd.status_code == 200
    assert len(sd.json()["data"]["monthly_comparison"]) == 3
    assert len(sd.json()["data"]["customer_contributions"]) == 12

    exp = client.get("/api/expenses", headers=h)
    assert exp.status_code == 200
    assert exp.json()["data"]["total_operating_expenses"] == 18723264.0

    rec = client.get("/api/receivables", headers=h)
    assert rec.status_code == 200
    assert rec.json()["data"]["total_receivables"] == 10577473.39
    assert len(rec.json()["data"]["customers"]) == 12

    pay = client.get("/api/payables", headers=h)
    assert pay.status_code == 200
    assert pay.json()["data"]["total_payables"] == 3512029.28

    cf = client.get("/api/cash-flow", headers=h)
    assert cf.status_code == 200
    assert cf.json()["data"]["opening_balance"] == 2498000.0
    assert cf.json()["data"]["closing_balance"] == 6738694.35

    loans = client.get("/api/existing-loans", headers=h)
    assert loans.status_code == 200
    assert loans.json()["data"]["remaining_balance"] == 1480000.0

    la = client.post(
        "/api/loan-assessment",
        headers=h,
        json={"loan_amount": 4500000, "annual_interest_rate": 12, "tenure_months": 36},
    )
    assert la.status_code == 200
    assert la.json()["data"]["new_monthly_emi"] == 149464.39
    assert la.json()["data"]["estimated_dscr"] == 1.73


def test_lender_blocked_from_owner_endpoints(client: TestClient) -> None:
    """Lender cannot access owner-only financial endpoints."""
    lh = _lender_headers(client)
    assert client.get("/api/overview", headers=lh).status_code == 403
    assert client.get("/api/monthly-sales", headers=lh).status_code == 403
    assert client.get("/api/expenses", headers=lh).status_code == 403


def test_sales_decline_validation_and_openapi_docs(client: TestClient) -> None:
    """Invalid month range returns 422 and OpenAPI includes owner endpoints."""
    h = _owner_headers(client)
    bad = client.get("/api/sales-decline?from_month=2026-07&to_month=2026-05", headers=h)
    assert bad.status_code == 422

    openapi = client.get("/openapi.json")
    assert openapi.status_code == 200
    paths = openapi.json()["paths"]
    for expected in (
        "/api/overview",
        "/api/monthly-sales",
        "/api/sales-decline",
        "/api/expenses",
        "/api/receivables",
        "/api/payables",
        "/api/cash-flow",
        "/api/existing-loans",
        "/api/loan-assessment",
    ):
        assert expected in paths
