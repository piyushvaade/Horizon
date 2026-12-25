"""Consistent API exceptions and FastAPI exception handlers."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("horizon.exceptions")


class HorizonAPIError(Exception):
    """Base application error carrying an HTTP status and safe client message."""

    def __init__(
        self,
        message: str,
        status_code: int = status.HTTP_500_INTERNAL_SERVER_ERROR,
        error_status: str = "error",
        extra: dict[str, Any] | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.error_status = error_status
        self.extra = extra or {}


class RestrictedAccessError(HorizonAPIError):
    """Raised when a lender requests data not shared by the business owner."""

    def __init__(
        self,
        required_permission: str,
        message: str = "The owner has not shared this information.",
    ) -> None:
        super().__init__(
            message=message,
            status_code=status.HTTP_403_FORBIDDEN,
            error_status="restricted",
            extra={"data": None, "required_permission": required_permission},
        )


class ServiceUnavailableError(HorizonAPIError):
    """Raised when a required backing service (e.g. MySQL) is unreachable."""

    def __init__(self, message: str = "Required service is currently unavailable.") -> None:
        super().__init__(
            message=message,
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            error_status="error",
        )


def register_exception_handlers(app: FastAPI) -> None:
    """Register uniform JSON exception handlers preserving docs/API_CONTRACT.md."""

    @app.exception_handler(HorizonAPIError)
    async def handle_horizon_error(request: Request, exc: HorizonAPIError) -> JSONResponse:
        logger.warning(
            "api_error",
            extra={
                "path": request.url.path,
                "method": request.method,
                "status_code": exc.status_code,
                "error_status": exc.error_status,
            },
        )
        body: dict[str, Any] = {
            "status": exc.error_status,
            "message": exc.message,
            **exc.extra,
        }
        return JSONResponse(status_code=exc.status_code, content=body)

    @app.exception_handler(RequestValidationError)
    async def handle_validation_error(
        request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        logger.info(
            "validation_error",
            extra={
                "path": request.url.path,
                "method": request.method,
                "issue_count": len(exc.errors()),
            },
        )
        # Preserve FastAPI's detail[] array so frontend ValidationError parses field issues
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content={
                "status": "error",
                "message": "Invalid request parameters.",
                "detail": exc.errors(),
            },
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http_exception(
        request: Request, exc: StarletteHTTPException
    ) -> JSONResponse:
        logger.info(
            "http_exception",
            extra={
                "path": request.url.path,
                "method": request.method,
                "status_code": exc.status_code,
            },
        )
        message = exc.detail if isinstance(exc.detail, str) else "Request failed."
        content: dict[str, Any] = {
            "status": "error",
            "message": message,
        }
        if isinstance(exc.detail, dict):
            content["detail"] = exc.detail
        return JSONResponse(status_code=exc.status_code, content=content)

    @app.exception_handler(Exception)
    async def handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
        logger.error(
            "unhandled_exception",
            exc_info=exc,
            extra={"path": request.url.path, "method": request.method},
        )
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            content={
                "status": "error",
                "message": "An unexpected internal server error occurred.",
            },
        )
