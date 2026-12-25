"""Shared API response envelopes matching docs/API_CONTRACT.md."""

from __future__ import annotations

from typing import Generic, Literal, TypeVar

from pydantic import BaseModel, ConfigDict

from app.core.config import get_settings

T = TypeVar("T")


class ResponseMetadata(BaseModel):
    """Reporting context attached to every standard success response."""

    model_config = ConfigDict(extra="ignore")

    currency: str = "INR"
    period_start: str
    period_end: str
    source: str
    is_demo_data: bool = False


def build_default_metadata() -> ResponseMetadata:
    """Construct metadata using configured reporting period defaults."""
    settings = get_settings()
    return ResponseMetadata(
        currency=settings.default_currency,
        period_start=settings.reporting_period_start,
        period_end=settings.reporting_period_end,
        source=settings.data_source_label,
        is_demo_data=False,
    )


class ApiSuccessResponse(BaseModel, Generic[T]):
    """Standard success envelope expected by frontend/src/services/api.ts."""

    status: Literal["success"] = "success"
    data: T
    metadata: ResponseMetadata


class ApiRestrictedResponse(BaseModel):
    """Standard 403 restricted disclosure envelope."""

    status: Literal["restricted"] = "restricted"
    data: None = None
    message: str
    required_permission: str


class ApiErrorResponse(BaseModel):
    """Standard non-restricted error envelope."""

    status: Literal["error"] = "error"
    message: str
