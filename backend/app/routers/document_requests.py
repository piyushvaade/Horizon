"""REST endpoints for dynamic document requests, versioned submissions, review, and private downloads."""

from __future__ import annotations

import uuid
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.models.lending import (
    DocumentRequestModel,
    DocumentReviewHistoryModel,
    DocumentSubmissionModel,
    LoanApplicationModel,
)
from app.routers.loan_applications import _get_authorized_application
from app.schemas.common import ApiSuccessResponse, ResponseMetadata
from app.schemas.lending import (
    CancelDocumentRequestPayload,
    CreateDocumentRequestPayload,
    DocumentRequestItem,
    DocumentReviewHistoryItem,
    DocumentSubmissionItem,
    ExtensionRequestPayload,
    ExtensionResponsePayload,
    MarkUnavailablePayload,
    ReviewDocumentPayload,
)
from app.security.auth_service import (
    AuthenticatedActor,
    get_current_actor,
    require_lender,
    require_owner,
)
from app.services.lending_workflow import (
    FINALIZED_STATUSES,
    create_notification,
    create_system_chat_message,
    get_document_display_title,
    record_status_transition,
    save_private_upload,
    utcnow_naive,
)

router = APIRouter(prefix="/api", tags=["Document Requests"])


def _meta() -> ResponseMetadata:
    return ResponseMetadata(
        period_start="2025-12-01",
        period_end="2026-11-29",
        source="mysql",
    )


def _get_authorized_doc_request(
    db: Session, request_id: int, actor: AuthenticatedActor
) -> tuple[DocumentRequestModel, LoanApplicationModel]:
    req = db.get(DocumentRequestModel, request_id)
    if req is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document request {request_id} not found.",
        )
    app_row = _get_authorized_application(db, req.application_id, actor)
    return req, app_row


def _to_item(db: Session, req: DocumentRequestModel) -> DocumentRequestItem:
    subs = db.scalars(
        select(DocumentSubmissionModel)
        .where(DocumentSubmissionModel.document_request_id == req.id)
        .order_by(DocumentSubmissionModel.version_number.desc(), DocumentSubmissionModel.id.desc())
    ).all()
    reviews = db.scalars(
        select(DocumentReviewHistoryModel)
        .where(DocumentReviewHistoryModel.document_request_id == req.id)
        .order_by(DocumentReviewHistoryModel.created_at.desc(), DocumentReviewHistoryModel.id.desc())
    ).all()
    return DocumentRequestItem(
        id=req.id,
        request_code=req.request_code,
        application_id=req.application_id,
        requested_by_lender_id=req.requested_by_lender_id,
        owner_id=req.owner_id,
        document_type=req.document_type,
        custom_document_title=req.custom_document_title,
        display_title=get_document_display_title(req.document_type, req.custom_document_title),
        description=req.description,
        reason=req.reason,
        reporting_period=req.reporting_period,
        submission_deadline=req.submission_deadline,
        priority=req.priority,
        status=req.status,
        unavailable_reason=req.unavailable_reason,
        extension_requested_until=req.extension_requested_until,
        extension_reason=req.extension_reason,
        extension_status=req.extension_status,
        extension_response_note=req.extension_response_note,
        created_at=req.created_at,
        updated_at=req.updated_at,
        submissions=[
            DocumentSubmissionItem(
                id=s.id,
                document_request_id=s.document_request_id,
                version_number=s.version_number,
                uploaded_by_user_id=s.uploaded_by_user_id,
                original_filename=s.original_filename,
                content_type=s.content_type,
                file_size_bytes=s.file_size_bytes,
                submission_remarks=s.submission_remarks,
                created_at=s.created_at,
            )
            for s in subs
        ],
        review_history=[
            DocumentReviewHistoryItem(
                id=r.id,
                document_request_id=r.document_request_id,
                submission_id=r.submission_id,
                reviewer_user_id=r.reviewer_user_id,
                action=r.action,
                remarks=r.remarks,
                created_at=r.created_at,
            )
            for r in reviews
        ],
    )


@router.get(
    "/loan-applications/{application_id}/document-requests",
    response_model=ApiSuccessResponse[list[DocumentRequestItem]],
)
def list_application_document_requests(
    application_id: int,
    actor: AuthenticatedActor = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[list[DocumentRequestItem]]:
    _get_authorized_application(db, application_id, actor)
    rows = db.scalars(
        select(DocumentRequestModel)
        .where(DocumentRequestModel.application_id == application_id)
        .order_by(DocumentRequestModel.created_at.desc())
    ).all()
    return ApiSuccessResponse(data=[_to_item(db, r) for r in rows], metadata=_meta())


@router.post(
    "/loan-applications/{application_id}/document-requests",
    response_model=ApiSuccessResponse[DocumentRequestItem],
    status_code=status.HTTP_201_CREATED,
)
def create_document_request(
    application_id: int,
    payload: CreateDocumentRequestPayload,
    actor: AuthenticatedActor = Depends(require_lender),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[DocumentRequestItem]:
    app_row = _get_authorized_application(db, application_id, actor)
    if app_row.status in FINALIZED_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot request documents for finalized application ({app_row.status}).",
        )

    if payload.document_type == "custom" and not (
        payload.custom_document_title and payload.custom_document_title.strip()
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Custom document title is required when document_type is 'custom'.",
        )

    req_code = f"DOC-{uuid.uuid4().hex[:8].upper()}"
    req = DocumentRequestModel(
        request_code=req_code,
        application_id=app_row.id,
        requested_by_lender_id=actor.user_id,
        owner_id=app_row.owner_user_id,
        document_type=payload.document_type.strip(),
        custom_document_title=(
            payload.custom_document_title.strip() if payload.custom_document_title else None
        ),
        description=payload.description.strip() if payload.description else None,
        reason=payload.reason.strip(),
        reporting_period=(
            payload.reporting_period.strip() if payload.reporting_period else None
        ),
        submission_deadline=payload.submission_deadline,
        priority=payload.priority,
        status="REQUESTED",
    )
    db.add(req)
    db.flush()

    if app_row.status in {"SUBMITTED", "UNDER_REVIEW", "DOCUMENTS_SUBMITTED", "ON_HOLD"}:
        record_status_transition(
            db,
            app_row,
            new_status="DOCUMENTS_REQUIRED",
            changed_by_user_id=actor.user_id,
            changed_by_role=actor.role,
            reason_or_remarks=f"Requested document: {get_document_display_title(req.document_type, req.custom_document_title)}",
        )

    title = get_document_display_title(req.document_type, req.custom_document_title)
    chat_body = f"Lender requested: {title}. Reason: {req.reason}"
    create_system_chat_message(
        db, app_row, chat_body, related_document_request_id=req.id
    )
    create_notification(
        db,
        recipient_user_id=app_row.owner_user_id,
        notification_type="DOCUMENT_REQUESTED",
        title=f"Document Requested: {title}",
        message=f"For {app_row.reference_number}: {req.reason}",
        related_application_id=app_row.id,
        related_document_request_id=req.id,
    )

    db.commit()
    db.refresh(req)
    return ApiSuccessResponse(data=_to_item(db, req), metadata=_meta())


@router.get(
    "/document-requests/{request_id}",
    response_model=ApiSuccessResponse[DocumentRequestItem],
)
def get_document_request(
    request_id: int,
    actor: AuthenticatedActor = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[DocumentRequestItem]:
    req, _ = _get_authorized_doc_request(db, request_id, actor)
    return ApiSuccessResponse(data=_to_item(db, req), metadata=_meta())


@router.post(
    "/document-requests/{request_id}/submit",
    response_model=ApiSuccessResponse[DocumentRequestItem],
)
async def submit_document_files(
    request_id: int,
    files: list[UploadFile] = File(...),
    submission_remarks: Optional[str] = Form(default=None),
    actor: AuthenticatedActor = Depends(require_owner),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[DocumentRequestItem]:
    req, app_row = _get_authorized_doc_request(db, request_id, actor)
    if req.status in {"VERIFIED", "CANCELLED"}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot submit files for a document request in status {req.status}.",
        )
    if not files:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="At least one file must be uploaded.",
        )

    current_max_ver = db.scalar(
        select(func.max(DocumentSubmissionModel.version_number)).where(
            DocumentSubmissionModel.document_request_id == req.id
        )
    )
    next_ver = int(current_max_ver or 0) + 1

    for upload in files:
        (
            orig_name,
            stored_name,
            storage_path,
            content_type,
            size_bytes,
            sha256,
        ) = await save_private_upload(upload, app_row.id, req.id)
        db.add(
            DocumentSubmissionModel(
                document_request_id=req.id,
                version_number=next_ver,
                uploaded_by_user_id=actor.user_id,
                original_filename=orig_name,
                stored_filename=stored_name,
                storage_path=storage_path,
                content_type=content_type,
                file_size_bytes=size_bytes,
                file_sha256=sha256,
                submission_remarks=submission_remarks.strip() if submission_remarks else None,
            )
        )
        next_ver += 1

    req.status = "SUBMITTED"
    req.updated_at = utcnow_naive()

    # Check if any other open requests remain
    remaining_open = db.scalar(
        select(func.count(DocumentRequestModel.id)).where(
            DocumentRequestModel.application_id == app_row.id,
            DocumentRequestModel.id != req.id,
            DocumentRequestModel.status.in_(["REQUESTED", "RESUBMISSION_REQUIRED"]),
        )
    )
    if (remaining_open or 0) == 0 and app_row.status == "DOCUMENTS_REQUIRED":
        record_status_transition(
            db,
            app_row,
            new_status="DOCUMENTS_SUBMITTED",
            changed_by_user_id=actor.user_id,
            changed_by_role=actor.role,
            reason_or_remarks="All requested documents submitted by owner.",
        )

    title = get_document_display_title(req.document_type, req.custom_document_title)
    create_system_chat_message(
        db,
        app_row,
        f"Owner uploaded {len(files)} file(s) for {title}.",
        related_document_request_id=req.id,
    )
    create_notification(
        db,
        recipient_user_id=app_row.assigned_lender_id,
        notification_type="DOCUMENT_SUBMITTED",
        title=f"Document Uploaded: {title}",
        message=f"Owner uploaded {len(files)} file(s) for {app_row.reference_number}.",
        related_application_id=app_row.id,
        related_document_request_id=req.id,
    )

    db.commit()
    db.refresh(req)
    return ApiSuccessResponse(data=_to_item(db, req), metadata=_meta())


@router.post(
    "/document-requests/{request_id}/review",
    response_model=ApiSuccessResponse[DocumentRequestItem],
)
def review_document_request(
    request_id: int,
    payload: ReviewDocumentPayload,
    actor: AuthenticatedActor = Depends(require_lender),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[DocumentRequestItem]:
    req, app_row = _get_authorized_doc_request(db, request_id, actor)
    if payload.action == "RESUBMISSION_REQUIRED" and not (
        payload.remarks and payload.remarks.strip()
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="A reason is required when requesting document resubmission.",
        )

    latest_sub = db.scalar(
        select(DocumentSubmissionModel)
        .where(DocumentSubmissionModel.document_request_id == req.id)
        .order_by(DocumentSubmissionModel.version_number.desc())
    )
    req.status = payload.action
    req.updated_at = utcnow_naive()

    db.add(
        DocumentReviewHistoryModel(
            document_request_id=req.id,
            submission_id=latest_sub.id if latest_sub else None,
            reviewer_user_id=actor.user_id,
            action=payload.action,
            remarks=payload.remarks.strip() if payload.remarks else None,
        )
    )

    if payload.action == "RESUBMISSION_REQUIRED" and app_row.status in {
        "UNDER_REVIEW",
        "DOCUMENTS_SUBMITTED",
    }:
        record_status_transition(
            db,
            app_row,
            new_status="DOCUMENTS_REQUIRED",
            changed_by_user_id=actor.user_id,
            changed_by_role=actor.role,
            reason_or_remarks=payload.remarks,
        )
    elif payload.action == "VERIFIED" and app_row.status == "DOCUMENTS_SUBMITTED":
        record_status_transition(
            db,
            app_row,
            new_status="UNDER_REVIEW",
            changed_by_user_id=actor.user_id,
            changed_by_role=actor.role,
            reason_or_remarks="Document verified; application returned to review.",
        )

    title = get_document_display_title(req.document_type, req.custom_document_title)
    if payload.action == "VERIFIED":
        msg = f"Lender verified {title}."
        notif_type = "DOCUMENT_VERIFIED"
    elif payload.action == "RESUBMISSION_REQUIRED":
        msg = f"Lender requested resubmission for {title}. Reason: {payload.remarks}"
        notif_type = "DOCUMENT_RESUBMISSION_REQUIRED"
    else:
        msg = f"Lender marked {title} as under verification."
        notif_type = "DOCUMENT_UNDER_VERIFICATION"

    create_system_chat_message(db, app_row, msg, related_document_request_id=req.id)
    create_notification(
        db,
        recipient_user_id=app_row.owner_user_id,
        notification_type=notif_type,
        title=f"Document Review: {title}",
        message=msg,
        related_application_id=app_row.id,
        related_document_request_id=req.id,
    )

    db.commit()
    db.refresh(req)
    return ApiSuccessResponse(data=_to_item(db, req), metadata=_meta())


@router.post(
    "/document-requests/{request_id}/extension",
    response_model=ApiSuccessResponse[DocumentRequestItem],
)
def request_document_extension(
    request_id: int,
    payload: ExtensionRequestPayload,
    actor: AuthenticatedActor = Depends(require_owner),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[DocumentRequestItem]:
    req, app_row = _get_authorized_doc_request(db, request_id, actor)
    req.extension_requested_until = payload.requested_until
    req.extension_reason = payload.reason.strip()
    req.extension_status = "PENDING"
    req.updated_at = utcnow_naive()

    title = get_document_display_title(req.document_type, req.custom_document_title)
    msg = (
        f"Owner requested submission extension for {title} until "
        f"{payload.requested_until.isoformat()}. Reason: {req.extension_reason}"
    )
    create_system_chat_message(db, app_row, msg, related_document_request_id=req.id)
    create_notification(
        db,
        recipient_user_id=app_row.assigned_lender_id,
        notification_type="EXTENSION_REQUESTED",
        title=f"Extension Requested: {title}",
        message=msg,
        related_application_id=app_row.id,
        related_document_request_id=req.id,
    )

    db.commit()
    db.refresh(req)
    return ApiSuccessResponse(data=_to_item(db, req), metadata=_meta())


@router.post(
    "/document-requests/{request_id}/extension/respond",
    response_model=ApiSuccessResponse[DocumentRequestItem],
)
def respond_document_extension(
    request_id: int,
    payload: ExtensionResponsePayload,
    actor: AuthenticatedActor = Depends(require_lender),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[DocumentRequestItem]:
    req, app_row = _get_authorized_doc_request(db, request_id, actor)
    req.extension_status = payload.decision
    req.extension_response_note = payload.note.strip() if payload.note else None
    if payload.decision == "APPROVED" and req.extension_requested_until:
        req.submission_deadline = req.extension_requested_until
    req.updated_at = utcnow_naive()

    db.add(
        DocumentReviewHistoryModel(
            document_request_id=req.id,
            reviewer_user_id=actor.user_id,
            action=f"EXTENSION_{payload.decision}",
            remarks=req.extension_response_note,
        )
    )

    title = get_document_display_title(req.document_type, req.custom_document_title)
    msg = f"Lender {payload.decision.lower()} extension request for {title}."
    create_system_chat_message(db, app_row, msg, related_document_request_id=req.id)
    create_notification(
        db,
        recipient_user_id=app_row.owner_user_id,
        notification_type=f"EXTENSION_{payload.decision}",
        title=f"Extension {payload.decision.title()}: {title}",
        message=msg,
        related_application_id=app_row.id,
        related_document_request_id=req.id,
    )

    db.commit()
    db.refresh(req)
    return ApiSuccessResponse(data=_to_item(db, req), metadata=_meta())


@router.post(
    "/document-requests/{request_id}/unavailable",
    response_model=ApiSuccessResponse[DocumentRequestItem],
)
def mark_document_unavailable(
    request_id: int,
    payload: MarkUnavailablePayload,
    actor: AuthenticatedActor = Depends(require_owner),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[DocumentRequestItem]:
    req, app_row = _get_authorized_doc_request(db, request_id, actor)
    req.status = "UNAVAILABLE"
    req.unavailable_reason = payload.reason.strip()
    req.updated_at = utcnow_naive()

    title = get_document_display_title(req.document_type, req.custom_document_title)
    msg = f"Owner marked {title} as unavailable. Explanation: {req.unavailable_reason}"
    create_system_chat_message(db, app_row, msg, related_document_request_id=req.id)
    create_notification(
        db,
        recipient_user_id=app_row.assigned_lender_id,
        notification_type="DOCUMENT_UNAVAILABLE",
        title=f"Document Unavailable: {title}",
        message=msg,
        related_application_id=app_row.id,
        related_document_request_id=req.id,
    )

    db.commit()
    db.refresh(req)
    return ApiSuccessResponse(data=_to_item(db, req), metadata=_meta())


@router.post(
    "/document-requests/{request_id}/cancel",
    response_model=ApiSuccessResponse[DocumentRequestItem],
)
def cancel_document_request(
    request_id: int,
    payload: CancelDocumentRequestPayload,
    actor: AuthenticatedActor = Depends(require_lender),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[DocumentRequestItem]:
    req, app_row = _get_authorized_doc_request(db, request_id, actor)
    req.status = "CANCELLED"
    req.updated_at = utcnow_naive()

    db.add(
        DocumentReviewHistoryModel(
            document_request_id=req.id,
            reviewer_user_id=actor.user_id,
            action="CANCELLED",
            remarks=payload.reason.strip() if payload.reason else None,
        )
    )

    title = get_document_display_title(req.document_type, req.custom_document_title)
    msg = f"Lender cancelled document request: {title}."
    create_system_chat_message(db, app_row, msg, related_document_request_id=req.id)
    create_notification(
        db,
        recipient_user_id=app_row.owner_user_id,
        notification_type="DOCUMENT_CANCELLED",
        title=f"Document Request Cancelled: {title}",
        message=msg,
        related_application_id=app_row.id,
        related_document_request_id=req.id,
    )

    db.commit()
    db.refresh(req)
    return ApiSuccessResponse(data=_to_item(db, req), metadata=_meta())


@router.get("/documents/{document_id}/download")
def download_submitted_document(
    document_id: int,
    actor: AuthenticatedActor = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> FileResponse:
    sub = db.get(DocumentSubmissionModel, document_id)
    if sub is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Document submission {document_id} not found.",
        )
    _get_authorized_doc_request(db, sub.document_request_id, actor)

    file_path = Path(sub.storage_path)
    if not file_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Stored document file not found on server.",
        )

    return FileResponse(
        path=str(file_path),
        media_type=sub.content_type,
        filename=sub.original_filename,
    )
