"""Information request workflow between Lender and Business Owner."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.business import DemoUserModel, InformationRequestModel
from app.schemas.sharing import DataRequestItem, DataRequestListData
from app.security.auth_service import AuthenticatedActor
from app.security.permissions import get_lender_permissions, update_permissions


def _to_item(db: Session, row: InformationRequestModel) -> DataRequestItem:
    requester = db.get(DemoUserModel, row.requested_by_user_id)
    return DataRequestItem(
        id=row.request_code,
        category=row.category,  # type: ignore[arg-type]
        reason=row.reason,
        status=row.status,  # type: ignore[arg-type]
        created_at=row.created_at.date().isoformat(),
        requested_by=requester.display_name if requester else "Ms. Iyer",
        responded_at=row.responded_at.date().isoformat() if row.responded_at else None,
        response_note=row.response_note,
    )


def list_data_requests(db: Session, actor: AuthenticatedActor) -> DataRequestListData:
    """List information requests scoped to the actor's business (and requester for lender)."""
    stmt = select(InformationRequestModel).where(
        InformationRequestModel.business_id == actor.business_id
    )
    if actor.role == "lender":
        stmt = stmt.where(InformationRequestModel.requested_by_user_id == actor.user_id)
    rows = db.scalars(stmt.order_by(InformationRequestModel.id.desc())).all()
    return DataRequestListData(requests=[_to_item(db, r) for r in rows])


def create_data_request(
    db: Session,
    actor: AuthenticatedActor,
    category: str,
    reason: str,
) -> DataRequestItem:
    """Lender creates a request for a currently disabled sharing category."""
    if actor.role != "lender":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only lenders can submit information requests.",
        )

    perms = get_lender_permissions(db, actor.business_id)
    if perms.get(category, False):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Category '{category}' is already enabled.",
        )

    existing_pending = db.scalar(
        select(InformationRequestModel).where(
            InformationRequestModel.business_id == actor.business_id,
            InformationRequestModel.requested_by_user_id == actor.user_id,
            InformationRequestModel.category == category,
            InformationRequestModel.status == "pending",
        )
    )
    if existing_pending is not None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"A pending request for '{category}' already exists ({existing_pending.request_code}).",
        )

    count = db.scalar(select(func.count(InformationRequestModel.id))) or 0
    request_code = f"REQ-{1001 + int(count)}"

    row = InformationRequestModel(
        request_code=request_code,
        business_id=actor.business_id,
        requested_by_user_id=actor.user_id,
        category=category,
        reason=reason.strip(),
        status="pending",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _to_item(db, row)


def respond_to_data_request(
    db: Session,
    actor: AuthenticatedActor,
    request_code: str,
    decision: str,
    response_note: Optional[str] = None,
) -> DataRequestItem:
    """Owner approves or declines a pending information request."""
    if actor.role != "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the business owner can respond to information requests.",
        )

    row = db.scalar(
        select(InformationRequestModel).where(
            InformationRequestModel.business_id == actor.business_id,
            InformationRequestModel.request_code == request_code,
        )
    )
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Information request '{request_code}' not found.",
        )
    if row.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Information request '{request_code}' is already '{row.status}'.",
        )

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    row.status = "approved" if decision == "approve" else "declined"
    row.responded_by_user_id = actor.user_id
    row.response_note = response_note.strip() if response_note else None
    row.responded_at = now

    if decision == "approve":
        current_perms = get_lender_permissions(db, actor.business_id)
        current_perms[row.category] = True
        update_permissions(
            db=db,
            actor=actor,
            new_permissions=current_perms,
            source="request_approval",
            request_code=row.request_code,
        )
    else:
        db.commit()

    db.refresh(row)
    return _to_item(db, row)
