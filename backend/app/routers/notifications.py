"""REST endpoints for persistent in-app notifications."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.models.lending import NotificationModel
from app.schemas.common import ApiSuccessResponse, ResponseMetadata
from app.schemas.lending import NotificationItem
from app.security.auth_service import AuthenticatedActor, get_current_actor

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])


def _meta() -> ResponseMetadata:
    return ResponseMetadata(
        period_start="2025-12-01",
        period_end="2026-11-29",
        source="mysql",
    )


@router.get("", response_model=ApiSuccessResponse[list[NotificationItem]])
def list_notifications(
    limit: int = Query(default=30, ge=1, le=100),
    actor: AuthenticatedActor = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[list[NotificationItem]]:
    rows = db.scalars(
        select(NotificationModel)
        .where(NotificationModel.recipient_user_id == actor.user_id)
        .order_by(NotificationModel.created_at.desc(), NotificationModel.id.desc())
        .limit(limit)
    ).all()
    return ApiSuccessResponse(
        data=[
            NotificationItem(
                id=n.id,
                recipient_user_id=n.recipient_user_id,
                notification_type=n.notification_type,
                title=n.title,
                message=n.message,
                related_application_id=n.related_application_id,
                related_document_request_id=n.related_document_request_id,
                is_read=n.is_read,
                created_at=n.created_at,
            )
            for n in rows
        ],
        metadata=_meta(),
    )


@router.get("/unread-count", response_model=ApiSuccessResponse[dict[str, int]])
def get_unread_notification_count(
    actor: AuthenticatedActor = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[dict[str, int]]:
    count = int(
        db.scalar(
            select(func.count(NotificationModel.id)).where(
                NotificationModel.recipient_user_id == actor.user_id,
                NotificationModel.is_read.is_(False),
            )
        )
        or 0
    )
    return ApiSuccessResponse(data={"unread_count": count}, metadata=_meta())


@router.patch(
    "/{notification_id}/read",
    response_model=ApiSuccessResponse[NotificationItem],
)
def mark_notification_read(
    notification_id: int,
    actor: AuthenticatedActor = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[NotificationItem]:
    notif = db.get(NotificationModel, notification_id)
    if notif is None or notif.recipient_user_id != actor.user_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found.",
        )
    notif.is_read = True
    db.commit()
    db.refresh(notif)
    return ApiSuccessResponse(
        data=NotificationItem(
            id=notif.id,
            recipient_user_id=notif.recipient_user_id,
            notification_type=notif.notification_type,
            title=notif.title,
            message=notif.message,
            related_application_id=notif.related_application_id,
            related_document_request_id=notif.related_document_request_id,
            is_read=notif.is_read,
            created_at=notif.created_at,
        ),
        metadata=_meta(),
    )


@router.patch("/read-all", response_model=ApiSuccessResponse[dict[str, int]])
def mark_all_notifications_read(
    actor: AuthenticatedActor = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[dict[str, int]]:
    res = db.execute(
        update(NotificationModel)
        .where(
            NotificationModel.recipient_user_id == actor.user_id,
            NotificationModel.is_read.is_(False),
        )
        .values(is_read=True)
    )
    db.commit()
    return ApiSuccessResponse(
        data={"marked_read": int(res.rowcount or 0)},
        metadata=_meta(),
    )
