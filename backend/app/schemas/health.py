"""Health endpoint response schemas."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel


class HealthData(BaseModel):
    """Payload for A01 GET /api/health."""

    service: str
    status: Literal["ok", "degraded"]
    database: Literal["connected", "unavailable", "not_checked"]
    version: str
    timestamp: str


class DatabaseHealthData(BaseModel):
    """Payload for GET /api/health/db (no credentials or connection URLs)."""

    service: str
    status: Literal["ok", "unavailable"]
    database: Literal["connected", "unavailable", "not_configured"]
    dialect: str | None = None
    database_name: str | None = None
    error_type: str | None = None
    timestamp: str
