"""Shared pytest fixtures for Horizon backend tests."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.fixture
def client() -> TestClient:
    """Return a FastAPI TestClient wired to the Phase 1 application."""
    app = create_app()
    with TestClient(app) as test_client:
        yield test_client
