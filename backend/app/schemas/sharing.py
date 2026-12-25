"""Pydantic v2 schemas for demo sessions, sharing permissions, and data requests."""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field

SharingCategory = Literal[
    "revenue_summary",
    "receivables_summary",
    "existing_debt",
    "cash_flow_summary",
    "customer_concentration",
    "customer_identities",
    "customer_transactions",
    "supplier_details",
    "expense_details",
    "bank_details",
]

SHARING_CATEGORIES: tuple[str, ...] = (
    "revenue_summary",
    "receivables_summary",
    "existing_debt",
    "cash_flow_summary",
    "customer_concentration",
    "customer_identities",
    "customer_transactions",
    "supplier_details",
    "expense_details",
    "bank_details",
)


class DemoSessionRequest(BaseModel):
    """Request body for POST /api/session/demo."""

    role: Literal["owner", "lender"]


class DemoSessionData(BaseModel):
    """Response payload for POST /api/session/demo."""

    session_id: str
    role: Literal["owner", "lender"]
    actor_name: str
    business_name: str
    active_permissions: Optional[dict[str, bool]] = None
    issued_at: str


class SharingPermissionsPayload(BaseModel):
    """All 10 sharing permission flags matching frontend SharingPermissions."""

    model_config = ConfigDict(extra="forbid")

    revenue_summary: bool = False
    receivables_summary: bool = False
    existing_debt: bool = False
    cash_flow_summary: bool = False
    customer_concentration: bool = False
    customer_identities: bool = False
    customer_transactions: bool = False
    supplier_details: bool = False
    expense_details: bool = False
    bank_details: bool = False

    def to_dict(self) -> dict[str, bool]:
        return {k: bool(getattr(self, k)) for k in SHARING_CATEGORIES}


class SharingStateData(BaseModel):
    """Response payload for GET /api/sharing and PUT /api/sharing."""

    permissions: dict[str, bool]
    updated_at: str
    updated_by: str


class SharingPreviewRequest(BaseModel):
    """Request body for POST /api/sharing/preview and PUT /api/sharing."""

    permissions: SharingPermissionsPayload


class SharingPreviewData(BaseModel):
    """Non-persisting preview of what the lender can and cannot see."""

    permissions: dict[str, bool]
    visible_to_lender: list[str]
    hidden_from_lender: list[str]
    restricted_lender_fields: list[str]
    summary_note: str
    lender_overview_preview: dict[str, object]


class DataRequestItem(BaseModel):
    """Single lender information request."""

    id: str
    category: SharingCategory
    reason: str
    status: Literal["pending", "approved", "declined"]
    created_at: str
    requested_by: str
    responded_at: Optional[str] = None
    response_note: Optional[str] = None


class DataRequestListData(BaseModel):
    """List of information requests."""

    requests: list[DataRequestItem] = Field(default_factory=list)


class CreateDataRequestPayload(BaseModel):
    """Request body for POST /api/data-requests."""

    category: SharingCategory
    reason: str = Field(min_length=1, max_length=2000)


class RespondDataRequestPayload(BaseModel):
    """Request body for POST /api/data-requests/{id}/respond."""

    decision: Literal["approve", "decline"]
    response_note: Optional[str] = Field(default=None, max_length=2000)
