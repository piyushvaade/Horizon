"""Tests for Phase 1 foundation: health, DB health, CORS, config, exceptions, logging."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings
from app.core.exceptions import RestrictedAccessError
from app.core.logging import redact_text
from app.routers import health as health_router


def test_health_endpoint_contract(client: TestClient) -> None:
    response = client.get("/api/health")
    assert response.status_code == 200

    body = response.json()
    assert body["status"] == "success"
    assert body["data"]["service"] == "horizon-api"
    assert body["data"]["status"] == "ok"
    assert body["data"]["database"] == "not_checked"
    assert body["data"]["version"]
    assert body["data"]["timestamp"]

    metadata = body["metadata"]
    assert metadata["currency"] == "INR"
    assert metadata["period_start"]
    assert metadata["period_end"]
    assert metadata["source"]
    assert metadata["is_demo_data"] is False


def test_health_db_connected_hides_credentials(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(health_router, "check_database_connection", lambda: (True, None))

    response = client.get("/api/health/db")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "success"
    assert body["data"]["database"] == "connected"
    assert body["data"]["dialect"] == "mysql"

    # Never expose credentials or raw connection strings in responses
    raw = response.text
    assert "password" not in raw.lower()
    assert "mysql+pymysql://" not in raw
    assert "sandhya" not in raw.lower()


def test_health_db_unavailable_returns_503_safely(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(
        health_router, "check_database_connection", lambda: (False, "OperationalError")
    )

    response = client.get("/api/health/db")
    assert response.status_code == 503
    body = response.json()
    assert body["status"] == "error"
    assert body["data"]["database"] == "unavailable"
    assert body["data"]["error_type"] == "OperationalError"
    assert "mysql+pymysql://" not in response.text
    assert "sandhya" not in response.text.lower()


def test_cors_allows_frontend_dev_origin(client: TestClient) -> None:
    response = client.options(
        "/api/health",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"
    assert response.headers.get("access-control-allow-credentials") == "true"


def test_openapi_docs_available(client: TestClient) -> None:
    docs = client.get("/docs")
    assert docs.status_code == 200

    schema = client.get("/openapi.json")
    assert schema.status_code == 200
    paths = schema.json()["paths"]
    assert "/api/health" in paths
    assert "/api/health/db" in paths


def test_not_found_uses_consistent_envelope(client: TestClient) -> None:
    response = client.get("/api/does-not-exist")
    assert response.status_code == 404
    body = response.json()
    assert body["status"] == "error"
    assert "message" in body


def test_config_rejects_sqlite_and_jdbc_urls() -> None:
    with pytest.raises(ValidationError):
        Settings(_env_file=None, database_url="sqlite:///./horizon.db")

    with pytest.raises(ValidationError):
        Settings(_env_file=None, database_url="jdbc:mysql://localhost:3306/horizon")


def test_log_redaction_masks_secrets() -> None:
    sample = "Failed connecting to mysql+pymysql://root:SuperSecret%401@localhost:3306/horizon api_key=abc123"
    redacted = redact_text(sample)
    assert "SuperSecret" not in redacted
    assert "abc123" not in redacted
    assert "mysql+pymysql://root:***@localhost:3306/horizon" in redacted


def test_restricted_access_error_shape() -> None:
    err = RestrictedAccessError("customer_identities")
    assert err.status_code == 403
    assert err.error_status == "restricted"
    assert err.extra["required_permission"] == "customer_identities"
