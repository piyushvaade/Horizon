"""REST endpoints for demo session issuance, sharing controls, and data requests."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.models.business import DemoUserModel
from app.schemas.common import ApiSuccessResponse, ResponseMetadata
from app.schemas.sharing import (
    CreateDataRequestPayload,
    DataRequestItem,
    DataRequestListData,
    DemoSessionData,
    DemoSessionRequest,
    RespondDataRequestPayload,
    SharingPreviewData,
    SharingPreviewRequest,
    SharingStateData,
)
from app.security.auth_service import (
    AuthenticatedActor,
    get_current_actor,
    issue_demo_session,
    require_lender,
    require_owner,
)
from app.security.permissions import (
    get_lender_permissions,
    get_sharing_state,
    preview_lender_access,
    update_permissions,
)
from app.services.sharing_requests import (
    create_data_request,
    list_data_requests,
    respond_to_data_request,
)

router = APIRouter(prefix="/api", tags=["Authorization & Sharing"])


def _meta() -> ResponseMetadata:
    return ResponseMetadata(
        period_start="2025-12-01",
        period_end="2026-11-29",
        source="mysql",
    )


@router.post("/session/demo", response_model=ApiSuccessResponse[DemoSessionData])
def create_demo_session(
    payload: DemoSessionRequest,
    response: Response,
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[DemoSessionData]:
    """Issue a server-validated demo session for owner or lender."""
    actor, issued_at = issue_demo_session(db, role=payload.role, business_id=1)
    response.set_cookie(
        key="horizon_session",
        value=actor.session_id,
        httponly=True,
        samesite="lax",
    )
    active_perms = (
        get_lender_permissions(db, actor.business_id) if actor.role == "owner" else None
    )
    return ApiSuccessResponse(
        data=DemoSessionData(
            session_id=actor.session_id,
            role=actor.role,  # type: ignore[arg-type]
            actor_name=actor.display_name,
            business_name=actor.business_name,
            active_permissions=active_perms,
            issued_at=issued_at.isoformat() + "Z",
        ),
        metadata=_meta(),
    )


@router.get("/sharing", response_model=ApiSuccessResponse[SharingStateData])
def get_sharing_permissions_endpoint(
    actor: AuthenticatedActor = Depends(require_owner),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[SharingStateData]:
    """Owner-only: retrieve current lender sharing permissions."""
    return ApiSuccessResponse(
        data=get_sharing_state(db, actor.business_id),
        metadata=_meta(),
    )


@router.post("/sharing/preview", response_model=ApiSuccessResponse[SharingPreviewData])
def preview_sharing_permissions_endpoint(
    payload: SharingPreviewRequest,
    actor: AuthenticatedActor = Depends(require_owner),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[SharingPreviewData]:
    """Owner-only: non-persisting preview of lender access."""
    return ApiSuccessResponse(
        data=preview_lender_access(db, actor.business_id, payload.permissions.to_dict()),
        metadata=_meta(),
    )


@router.put("/sharing", response_model=ApiSuccessResponse[SharingStateData])
def update_sharing_permissions_endpoint(
    payload: SharingPreviewRequest,
    actor: AuthenticatedActor = Depends(require_owner),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[SharingStateData]:
    """Owner-only: persist sharing permission updates and invalidate lender caches."""
    return ApiSuccessResponse(
        data=update_permissions(db, actor, payload.permissions.to_dict()),
        metadata=_meta(),
    )


@router.get("/data-requests", response_model=ApiSuccessResponse[DataRequestListData])
def list_data_requests_endpoint(
    actor: AuthenticatedActor = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[DataRequestListData]:
    """List information requests scoped to the authenticated actor."""
    return ApiSuccessResponse(
        data=list_data_requests(db, actor),
        metadata=_meta(),
    )


@router.post("/data-requests", response_model=ApiSuccessResponse[DataRequestItem])
def create_data_request_endpoint(
    payload: CreateDataRequestPayload,
    actor: AuthenticatedActor = Depends(require_lender),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[DataRequestItem]:
    """Lender-only: request access to a restricted sharing category."""
    return ApiSuccessResponse(
        data=create_data_request(db, actor, payload.category, payload.reason),
        metadata=_meta(),
    )


@router.post(
    "/data-requests/{request_id}/respond",
    response_model=ApiSuccessResponse[DataRequestItem],
)
def respond_data_request_endpoint(
    request_id: str,
    payload: RespondDataRequestPayload,
    actor: AuthenticatedActor = Depends(require_owner),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[DataRequestItem]:
    """Owner-only: approve or decline a lender's information request."""
    return ApiSuccessResponse(
        data=respond_to_data_request(
            db, actor, request_id, payload.decision, payload.response_note
        ),
        metadata=_meta(),
    )


class AuthLoginRequest(BaseModel):
    email: str
    password: str


@router.post("/auth/login")
def auth_login(
    payload: AuthLoginRequest,
    response: Response,
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[dict[str, object]]:
    """P01 — Demo email/password login issuing a server-validated session."""
    user = db.scalar(
        select(DemoUserModel).where(
            DemoUserModel.email == payload.email.strip().lower(),
            DemoUserModel.is_active.is_(True),
        )
    )
    if user is None or not payload.password.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    actor, _ = issue_demo_session(db, role=user.role, business_id=user.business_id)
    response.set_cookie(
        key="horizon_session",
        value=actor.session_id,
        httponly=True,
        samesite="lax",
    )
    return ApiSuccessResponse(
        data={
            "user_id": actor.user_id,
            "role": actor.role,
            "business_id": actor.business_id,
            "session_id": actor.session_id,
            "display_name": actor.display_name,
        },
        metadata=_meta(),
    )


@router.get("/auth/me")
def auth_me(
    actor: AuthenticatedActor = Depends(get_current_actor),
) -> ApiSuccessResponse[dict[str, object]]:
    """P02 — Return current authenticated user."""
    return ApiSuccessResponse(
        data={
            "user_id": actor.user_id,
            "role": actor.role,
            "business_id": actor.business_id,
            "display_name": actor.display_name,
            "email": actor.email,
        },
        metadata=_meta(),
    )


@router.post("/auth/logout")
def auth_logout(response: Response) -> ApiSuccessResponse[dict[str, bool]]:
    """P03 — Clear session cookie."""
    response.delete_cookie("horizon_session")
    return ApiSuccessResponse(data={"logged_out": True}, metadata=_meta())
