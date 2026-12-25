"""Shared helpers for loan application lifecycle, system chat events, notifications, and private file storage."""

from __future__ import annotations

import hashlib
import os
import re
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from typing import Optional

from fastapi import HTTPException, UploadFile, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.lending import (
    ApplicationConversationModel,
    ApplicationStatusHistoryModel,
    ConversationMessageModel,
    DocumentRequestModel,
    LoanApplicationModel,
    NotificationModel,
)
from app.services.credit_service import calculate_monthly_emi

ALLOWED_STATUS_TRANSITIONS: dict[str, set[str]] = {
    "SUBMITTED": {"UNDER_REVIEW", "DOCUMENTS_REQUIRED", "ON_HOLD", "REJECTED", "WITHDRAWN"},
    "UNDER_REVIEW": {
        "DOCUMENTS_REQUIRED",
        "ON_HOLD",
        "CONDITIONALLY_APPROVED",
        "APPROVED",
        "REJECTED",
        "WITHDRAWN",
    },
    "DOCUMENTS_REQUIRED": {
        "DOCUMENTS_SUBMITTED",
        "UNDER_REVIEW",
        "ON_HOLD",
        "REJECTED",
        "WITHDRAWN",
    },
    "DOCUMENTS_SUBMITTED": {
        "UNDER_REVIEW",
        "DOCUMENTS_REQUIRED",
        "ON_HOLD",
        "CONDITIONALLY_APPROVED",
        "APPROVED",
        "REJECTED",
        "WITHDRAWN",
    },
    "ON_HOLD": {
        "UNDER_REVIEW",
        "DOCUMENTS_REQUIRED",
        "CONDITIONALLY_APPROVED",
        "APPROVED",
        "REJECTED",
        "WITHDRAWN",
    },
    "CONDITIONALLY_APPROVED": {
        "UNDER_REVIEW",
        "DOCUMENTS_REQUIRED",
        "APPROVED",
        "REJECTED",
        "WITHDRAWN",
    },
    "APPROVED": set(),
    "REJECTED": set(),
    "WITHDRAWN": set(),
}

FINALIZED_STATUSES = {"APPROVED", "REJECTED", "WITHDRAWN"}

DOCUMENT_TYPE_LABELS: dict[str, str] = {
    "bank_statements": "Bank Statements",
    "gst_returns": "GST Returns",
    "itr": "Income Tax Returns (ITR)",
    "audited_financials": "Audited Financial Statements",
    "existing_loans": "Existing Loan Statements",
    "machinery_quotations": "Machinery Quotations",
    "business_registration": "Business Registration Documents",
    "receivables_statements": "Receivables Statements",
    "payables_statements": "Payables Statements",
    "custom": "Custom Document",
}

ALLOWED_UPLOAD_EXTENSIONS = {
    ".pdf",
    ".png",
    ".jpg",
    ".jpeg",
    ".webp",
    ".xlsx",
    ".xls",
    ".csv",
    ".doc",
    ".docx",
}

MAX_UPLOAD_SIZE_BYTES = 15 * 1024 * 1024  # 15 MB

PRIVATE_STORAGE_ROOT = (
    Path(__file__).resolve().parents[2] / "storage" / "private_documents"
)


def utcnow_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def get_document_display_title(doc_type: str, custom_title: Optional[str]) -> str:
    if custom_title and custom_title.strip():
        return custom_title.strip()
    return DOCUMENT_TYPE_LABELS.get(doc_type, doc_type.replace("_", " ").title())


def ensure_conversation_for_application(
    db: Session, application: LoanApplicationModel
) -> ApplicationConversationModel:
    conv = db.scalar(
        select(ApplicationConversationModel).where(
            ApplicationConversationModel.application_id == application.id
        )
    )
    if conv is None:
        conv = ApplicationConversationModel(
            application_id=application.id,
            owner_user_id=application.owner_user_id,
            lender_user_id=application.assigned_lender_id,
        )
        db.add(conv)
        db.flush()
    elif conv.lender_user_id is None and application.assigned_lender_id is not None:
        conv.lender_user_id = application.assigned_lender_id
        db.flush()
    return conv


def create_system_chat_message(
    db: Session,
    application: LoanApplicationModel,
    body: str,
    related_document_request_id: Optional[int] = None,
) -> ConversationMessageModel:
    conv = ensure_conversation_for_application(db, application)
    msg = ConversationMessageModel(
        conversation_id=conv.id,
        sender_user_id=None,
        sender_role="system",
        message_type="system_event",
        body=body,
        related_document_request_id=related_document_request_id,
        is_read_by_owner=False,
        is_read_by_lender=False,
    )
    db.add(msg)
    conv.updated_at = utcnow_naive()
    db.flush()
    return msg


def create_notification(
    db: Session,
    recipient_user_id: Optional[int],
    notification_type: str,
    title: str,
    message: str,
    related_application_id: Optional[int] = None,
    related_document_request_id: Optional[int] = None,
) -> Optional[NotificationModel]:
    if recipient_user_id is None:
        return None
    notif = NotificationModel(
        recipient_user_id=recipient_user_id,
        notification_type=notification_type,
        title=title,
        message=message,
        related_application_id=related_application_id,
        related_document_request_id=related_document_request_id,
        is_read=False,
    )
    db.add(notif)
    db.flush()
    return notif


def record_status_transition(
    db: Session,
    application: LoanApplicationModel,
    new_status: str,
    changed_by_user_id: int,
    changed_by_role: str,
    reason_or_remarks: Optional[str] = None,
) -> ApplicationStatusHistoryModel:
    prev = application.status
    application.status = new_status
    application.updated_at = utcnow_naive()
    history = ApplicationStatusHistoryModel(
        application_id=application.id,
        previous_status=prev,
        new_status=new_status,
        changed_by_user_id=changed_by_user_id,
        changed_by_role=changed_by_role,
        reason_or_remarks=reason_or_remarks,
    )
    db.add(history)
    db.flush()
    return history


def compute_emi_decimal(
    principal: Decimal,
    annual_rate_percent: Decimal,
    tenure_months: int,
) -> Decimal:
    return calculate_monthly_emi(
        principal,
        annual_rate_percent,
        tenure_months,
    )


def get_pending_document_count(db: Session, application_id: int) -> int:
    count = db.scalar(
        select(func.count(DocumentRequestModel.id)).where(
            DocumentRequestModel.application_id == application_id,
            DocumentRequestModel.status.in_(["REQUESTED", "RESUBMISSION_REQUIRED"]),
        )
    )
    return int(count or 0)


def get_required_owner_actions(
    db: Session, application: LoanApplicationModel
) -> list[str]:
    actions: list[str] = []
    pending_docs = get_pending_document_count(db, application.id)
    if pending_docs > 0:
        actions.append(f"Upload {pending_docs} requested document(s)")
    if application.status == "CONDITIONALLY_APPROVED":
        actions.append("Review conditional approval requirements")
    if application.status == "ON_HOLD":
        actions.append("Check lender hold remarks")
    return actions


def sanitize_filename(filename: str) -> str:
    base = os.path.basename(filename or "document.pdf")
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base)
    return cleaned[:200] or "document.pdf"


async def save_private_upload(
    file: UploadFile,
    application_id: int,
    request_id: int,
) -> tuple[str, str, str, str, int, str]:
    """Validate and store an uploaded document in private local storage."""
    original_name = sanitize_filename(file.filename or "upload.pdf")
    ext = Path(original_name).suffix.lower()
    if ext not in ALLOWED_UPLOAD_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Unsupported file type '{ext}'. Allowed: {', '.join(sorted(ALLOWED_UPLOAD_EXTENSIONS))}",
        )

    content = await file.read()
    size = len(content)
    if size == 0:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Uploaded file is empty.",
        )
    if size > MAX_UPLOAD_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File exceeds maximum allowed size of 15 MB.",
        )

    sha256 = hashlib.sha256(content).hexdigest()
    stored_filename = f"{uuid.uuid4().hex}{ext}"
    target_dir = PRIVATE_STORAGE_ROOT / f"app_{application_id}" / f"req_{request_id}"
    target_dir.mkdir(parents=True, exist_ok=True)
    target_path = target_dir / stored_filename
    target_path.write_bytes(content)

    content_type = file.content_type or "application/octet-stream"
    return (
        original_name,
        stored_filename,
        str(target_path),
        content_type,
        size,
        sha256,
    )
