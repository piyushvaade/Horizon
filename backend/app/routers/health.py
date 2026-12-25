"""Health and database connectivity diagnostic endpoints."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, status
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.db.database import check_database_connection
from app.schemas.common import ApiSuccessResponse, build_default_metadata
from app.schemas.health import DatabaseHealthData, HealthData

router = APIRouter(prefix="/health", tags=["Health"])


@router.get(
    "",
    response_model=ApiSuccessResponse[HealthData],
    summary="Application liveness check (A01)",
    description=(
        "Verifies that the Horizon FastAPI service is running. "
        "Use GET /api/health/db to verify live MySQL connectivity."
    ),
)
def get_health() -> ApiSuccessResponse[HealthData]:
    settings = get_settings()
    payload = HealthData(
        service="horizon-api",
        status="ok",
        database="not_checked",
        version=settings.app_version,
        timestamp=datetime.now(tz=timezone.utc).isoformat(),
    )
    return ApiSuccessResponse(data=payload, metadata=build_default_metadata())


@router.get(
    "/db",
    response_model=ApiSuccessResponse[DatabaseHealthData],
    responses={
        status.HTTP_503_SERVICE_UNAVAILABLE: {
            "description": "MySQL database is unreachable or not configured.",
        }
    },
    summary="Database connectivity check",
    description=(
        "Executes a non-destructive SELECT 1 probe against MySQL without "
        "exposing connection strings, hosts, usernames, or passwords."
    ),
)
def get_database_health() -> JSONResponse:
    settings = get_settings()
    is_connected, error_type = check_database_connection()
    db_info = settings.safe_database_summary
    timestamp = datetime.now(tz=timezone.utc).isoformat()

    if is_connected:
        payload = DatabaseHealthData(
            service="horizon-api",
            status="ok",
            database="connected",
            dialect=db_info["dialect"],
            database_name=db_info["database"],
            timestamp=timestamp,
        )
        envelope = ApiSuccessResponse(data=payload, metadata=build_default_metadata())
        return JSONResponse(status_code=status.HTTP_200_OK, content=envelope.model_dump())

    db_state = "not_configured" if error_type == "not_configured" else "unavailable"
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={
            "status": "error",
            "message": "Database connectivity check failed.",
            "data": {
                "service": "horizon-api",
                "status": "unavailable",
                "database": db_state,
                "dialect": db_info["dialect"],
                "database_name": db_info["database"],
                "error_type": error_type,
                "timestamp": timestamp,
            },
        },
    )
