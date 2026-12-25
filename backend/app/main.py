"""Horizon FastAPI application entry point (Phase 1 foundation)."""

from __future__ import annotations

import logging
import time
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging
from app.db.database import dispose_engine
from app.routers import health

logger = logging.getLogger("horizon.app")


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    settings = get_settings()
    configure_logging(settings.log_level)
    logger.info(
        "application_startup",
        extra={
            "app_name": settings.app_name,
            "version": settings.app_version,
            "environment": settings.app_env,
            "cors_origins": settings.cors_origins,
            "database_configured": settings.safe_database_summary["configured"],
            "database_dialect": settings.safe_database_summary["dialect"],
        },
    )
    try:
        yield
    finally:
        dispose_engine()
        logger.info("application_shutdown")


def create_app() -> FastAPI:
    """Create and configure the Horizon FastAPI application instance."""
    settings = get_settings()

    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Backend API for Horizon — an AI-powered SME financial analysis and "
            "lending marketplace for Shree Ganesh Polymers."
        ),
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "OPTIONS"],
        allow_headers=[
            "Accept",
            "Content-Type",
            "Authorization",
            "X-Horizon-Role",
            "X-Horizon-Session",
        ],
    )

    @application.middleware("http")
    async def request_logging_middleware(request: Request, call_next) -> Response:
        start = time.perf_counter()
        response: Response = await call_next(request)
        duration_ms = round((time.perf_counter() - start) * 1000, 2)
        logger.info(
            "http_request",
            extra={
                "method": request.method,
                "path": request.url.path,
                "status_code": response.status_code,
                "duration_ms": duration_ms,
            },
        )
        return response

    register_exception_handlers(application)

    from app.routers import (
        chat,
        document_requests,
        lender_financial,
        loan_applications,
        messaging,
        notifications,
        owner_financial,
        sharing,
    )

    # Register API routers under /api (matches frontend VITE_API_BASE_URL=/api)
    application.include_router(health.router, prefix="/api")
    application.include_router(sharing.router)
    application.include_router(owner_financial.router)
    application.include_router(lender_financial.router)
    application.include_router(chat.router)
    application.include_router(loan_applications.router)
    application.include_router(document_requests.router)
    application.include_router(messaging.router)
    application.include_router(notifications.router)

    return application


app = create_app()
