"""REST endpoints for application-scoped owner-lender direct messaging."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.models.business import DemoUserModel
from app.models.lending import (
    ApplicationConversationModel,
    ConversationMessageModel,
    LoanApplicationModel,
)
from app.routers.loan_applications import _get_authorized_application
from app.schemas.common import ApiSuccessResponse, ResponseMetadata
from app.schemas.lending import (
    ConversationMessageItem,
    ConversationSummary,
    SendMessagePayload,
)
from app.security.auth_service import AuthenticatedActor, get_current_actor
from app.services.lending_workflow import (
    create_notification,
    ensure_conversation_for_application,
    utcnow_naive,
)

router = APIRouter(prefix="/api", tags=["Direct Messaging"])


def _meta() -> ResponseMetadata:
    return ResponseMetadata(
        period_start="2025-12-01",
        period_end="2026-11-29",
        source="mysql",
    )


def _get_authorized_conversation(
    db: Session, conversation_id: int, actor: AuthenticatedActor
) -> tuple[ApplicationConversationModel, LoanApplicationModel]:
    conv = db.get(ApplicationConversationModel, conversation_id)
    if conv is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Conversation {conversation_id} not found.",
        )
    app_row = _get_authorized_application(db, conv.application_id, actor)
    return conv, app_row


def _to_conv_summary(
    db: Session,
    conv: ApplicationConversationModel,
    app_row: LoanApplicationModel,
    actor: AuthenticatedActor,
) -> ConversationSummary:
    if actor.role == "owner":
        other_user = (
            db.get(DemoUserModel, conv.lender_user_id) if conv.lender_user_id else None
        )
        other_role = "lender"
        unread_col = ConversationMessageModel.is_read_by_owner
    else:
        other_user = db.get(DemoUserModel, conv.owner_user_id)
        other_role = "owner"
        unread_col = ConversationMessageModel.is_read_by_lender

    unread_count = int(
        db.scalar(
            select(func.count(ConversationMessageModel.id)).where(
                ConversationMessageModel.conversation_id == conv.id,
                unread_col.is_(False),
                ConversationMessageModel.sender_role != actor.role,
            )
        )
        or 0
    )

    last_msg = db.scalar(
        select(ConversationMessageModel)
        .where(ConversationMessageModel.conversation_id == conv.id)
        .order_by(ConversationMessageModel.created_at.desc(), ConversationMessageModel.id.desc())
    )

    return ConversationSummary(
        id=conv.id,
        application_id=app_row.id,
        application_reference=app_row.reference_number,
        application_status=app_row.status,
        participant_name=other_user.display_name if other_user else other_role.title(),
        participant_role=other_role,
        unread_count=unread_count,
        last_message_preview=last_msg.body[:120] if last_msg else None,
        last_message_at=last_msg.created_at if last_msg else None,
        updated_at=conv.updated_at,
    )


def _to_msg_item(db: Session, msg: ConversationMessageModel) -> ConversationMessageItem:
    if msg.sender_role == "system":
        sender_name = "Horizon Workflow"
    elif msg.sender_user_id:
        user = db.get(DemoUserModel, msg.sender_user_id)
        sender_name = user.display_name if user else msg.sender_role.title()
    else:
        sender_name = msg.sender_role.title()

    return ConversationMessageItem(
        id=msg.id,
        conversation_id=msg.conversation_id,
        sender_user_id=msg.sender_user_id,
        sender_name=sender_name,
        sender_role=msg.sender_role,
        message_type=msg.message_type,
        body=msg.body,
        related_document_request_id=msg.related_document_request_id,
        is_read_by_owner=msg.is_read_by_owner,
        is_read_by_lender=msg.is_read_by_lender,
        created_at=msg.created_at,
    )


@router.get("/conversations", response_model=ApiSuccessResponse[list[ConversationSummary]])
def list_conversations(
    actor: AuthenticatedActor = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[list[ConversationSummary]]:
    stmt = select(ApplicationConversationModel)
    if actor.role == "owner":
        stmt = stmt.where(ApplicationConversationModel.owner_user_id == actor.user_id)
    else:
        stmt = stmt.where(ApplicationConversationModel.lender_user_id == actor.user_id)

    convs = db.scalars(stmt.order_by(ApplicationConversationModel.updated_at.desc())).all()
    summaries: list[ConversationSummary] = []
    for conv in convs:
        app_row = db.get(LoanApplicationModel, conv.application_id)
        if app_row:
            summaries.append(_to_conv_summary(db, conv, app_row, actor))
    return ApiSuccessResponse(data=summaries, metadata=_meta())


@router.get(
    "/loan-applications/{application_id}/conversation",
    response_model=ApiSuccessResponse[ConversationSummary],
)
def get_application_conversation(
    application_id: int,
    actor: AuthenticatedActor = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[ConversationSummary]:
    app_row = _get_authorized_application(db, application_id, actor)
    conv = ensure_conversation_for_application(db, app_row)
    db.commit()
    return ApiSuccessResponse(
        data=_to_conv_summary(db, conv, app_row, actor),
        metadata=_meta(),
    )


@router.get(
    "/conversations/{conversation_id}/messages",
    response_model=ApiSuccessResponse[list[ConversationMessageItem]],
)
def list_conversation_messages(
    conversation_id: int,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    actor: AuthenticatedActor = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[list[ConversationMessageItem]]:
    _get_authorized_conversation(db, conversation_id, actor)
    rows = db.scalars(
        select(ConversationMessageModel)
        .where(ConversationMessageModel.conversation_id == conversation_id)
        .order_by(ConversationMessageModel.created_at.asc(), ConversationMessageModel.id.asc())
        .offset(offset)
        .limit(limit)
    ).all()
    return ApiSuccessResponse(
        data=[_to_msg_item(db, r) for r in rows],
        metadata=_meta(),
    )


@router.post(
    "/conversations/{conversation_id}/messages",
    response_model=ApiSuccessResponse[ConversationMessageItem],
    status_code=status.HTTP_201_CREATED,
)
def send_conversation_message(
    conversation_id: int,
    payload: SendMessagePayload,
    actor: AuthenticatedActor = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[ConversationMessageItem]:
    conv, app_row = _get_authorized_conversation(db, conversation_id, actor)

    msg = ConversationMessageModel(
        conversation_id=conv.id,
        sender_user_id=actor.user_id,
        sender_role=actor.role,  # Always derived from authenticated actor
        message_type="text",
        body=payload.body.strip(),
        related_document_request_id=payload.related_document_request_id,
        is_read_by_owner=(actor.role == "owner"),
        is_read_by_lender=(actor.role == "lender"),
    )
    db.add(msg)
    conv.updated_at = utcnow_naive()
    db.flush()

    recipient_id = (
        app_row.assigned_lender_id if actor.role == "owner" else app_row.owner_user_id
    )
    create_notification(
        db,
        recipient_user_id=recipient_id,
        notification_type="NEW_MESSAGE",
        title=f"New Message on {app_row.reference_number}",
        message=f"{actor.display_name}: {payload.body.strip()[:140]}",
        related_application_id=app_row.id,
        related_document_request_id=payload.related_document_request_id,
    )

    db.commit()
    db.refresh(msg)
    return ApiSuccessResponse(data=_to_msg_item(db, msg), metadata=_meta())


@router.patch(
    "/conversations/{conversation_id}/read",
    response_model=ApiSuccessResponse[dict[str, int]],
)
def mark_conversation_read(
    conversation_id: int,
    actor: AuthenticatedActor = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[dict[str, int]]:
    _get_authorized_conversation(db, conversation_id, actor)
    if actor.role == "owner":
        stmt = (
            update(ConversationMessageModel)
            .where(
                ConversationMessageModel.conversation_id == conversation_id,
                ConversationMessageModel.is_read_by_owner.is_(False),
            )
            .values(is_read_by_owner=True)
        )
    else:
        stmt = (
            update(ConversationMessageModel)
            .where(
                ConversationMessageModel.conversation_id == conversation_id,
                ConversationMessageModel.is_read_by_lender.is_(False),
            )
            .values(is_read_by_lender=True)
        )
    res = db.execute(stmt)
    db.commit()
    return ApiSuccessResponse(
        data={"marked_read": int(res.rowcount or 0)},
        metadata=_meta(),
    )
