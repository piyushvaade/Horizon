"""REST endpoints for loan application lifecycle, status history, and decisions."""

from __future__ import annotations

import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.models.business import Business, DemoUserModel
from app.models.lending import ApplicationStatusHistoryModel, LoanApplicationModel
from app.schemas.common import ApiSuccessResponse, ResponseMetadata
from app.schemas.lending import (
    ApplicationDecisionRequest,
    ApplicationStatusHistoryItem,
    CreateLoanApplicationRequest,
    LoanApplicationDetail,
    LoanApplicationSummary,
    UpdateApplicationStatusRequest,
)
from app.security.auth_service import (
    AuthenticatedActor,
    get_current_actor,
    require_lender,
    require_owner,
)
from app.services.lending_workflow import (
    ALLOWED_STATUS_TRANSITIONS,
    FINALIZED_STATUSES,
    compute_emi_decimal,
    create_notification,
    create_system_chat_message,
    ensure_conversation_for_application,
    get_pending_document_count,
    get_required_owner_actions,
    record_status_transition,
    utcnow_naive,
)

router = APIRouter(prefix="/api/loan-applications", tags=["Loan Applications"])


def _meta() -> ResponseMetadata:
    return ResponseMetadata(
        period_start="2025-12-01",
        period_end="2026-11-29",
        source="mysql",
    )


def _get_authorized_application(
    db: Session,
    application_id: int,
    actor: AuthenticatedActor,
) -> LoanApplicationModel:
    app_row = db.get(LoanApplicationModel, application_id)
    if app_row is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Loan application {application_id} not found.",
        )
    if actor.role == "owner" and app_row.owner_user_id != actor.user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to access this loan application.",
        )
    if actor.role == "lender" and app_row.assigned_lender_id != actor.user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not assigned to this loan application.",
        )
    return app_row


def _to_summary(
    db: Session, app_row: LoanApplicationModel
) -> LoanApplicationSummary:
    business = db.get(Business, app_row.business_id)
    owner = db.get(DemoUserModel, app_row.owner_user_id)
    lender = (
        db.get(DemoUserModel, app_row.assigned_lender_id)
        if app_row.assigned_lender_id
        else None
    )
    return LoanApplicationSummary(
        id=app_row.id,
        reference_number=app_row.reference_number,
        business_id=app_row.business_id,
        business_name=business.name if business else "Business",
        owner_user_id=app_row.owner_user_id,
        owner_name=owner.display_name if owner else "Owner",
        assigned_lender_id=app_row.assigned_lender_id,
        assigned_lender_name=lender.display_name if lender else None,
        requested_amount=app_row.requested_amount,
        loan_purpose=app_row.loan_purpose,
        requested_tenure_months=app_row.requested_tenure_months,
        status=app_row.status,
        pending_document_count=get_pending_document_count(db, app_row.id),
        required_owner_actions=get_required_owner_actions(db, app_row),
        submitted_at=app_row.submitted_at,
        updated_at=app_row.updated_at,
    )


def _to_detail(
    db: Session, app_row: LoanApplicationModel, actor: AuthenticatedActor
) -> LoanApplicationDetail:
    summary = _to_summary(db, app_row)
    history_rows = db.scalars(
        select(ApplicationStatusHistoryModel)
        .where(ApplicationStatusHistoryModel.application_id == app_row.id)
        .order_by(ApplicationStatusHistoryModel.created_at.asc(), ApplicationStatusHistoryModel.id.asc())
    ).all()
    history = [
        ApplicationStatusHistoryItem(
            id=h.id,
            previous_status=h.previous_status,
            new_status=h.new_status,
            changed_by_user_id=h.changed_by_user_id,
            changed_by_role=h.changed_by_role,
            reason_or_remarks=h.reason_or_remarks,
            created_at=h.created_at,
        )
        for h in history_rows
    ]
    return LoanApplicationDetail(
        **summary.model_dump(),
        owner_remarks=app_row.owner_remarks,
        lender_owner_visible_remarks=app_row.lender_owner_visible_remarks,
        lender_internal_notes=(
            app_row.lender_internal_notes if actor.role == "lender" else None
        ),
        approved_amount=app_row.approved_amount,
        annual_interest_rate=app_row.annual_interest_rate,
        approved_tenure_months=app_row.approved_tenure_months,
        estimated_emi=app_row.estimated_emi,
        approval_conditions=app_row.approval_conditions,
        rejection_reason=app_row.rejection_reason,
        decision_date=app_row.decision_date,
        status_history=history,
    )


@router.get("", response_model=ApiSuccessResponse[list[LoanApplicationSummary]])
def list_loan_applications(
    status_filter: Optional[str] = None,
    actor: AuthenticatedActor = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[list[LoanApplicationSummary]]:
    stmt = select(LoanApplicationModel)
    if actor.role == "owner":
        stmt = stmt.where(LoanApplicationModel.owner_user_id == actor.user_id)
    else:
        stmt = stmt.where(LoanApplicationModel.assigned_lender_id == actor.user_id)

    if status_filter:
        stmt = stmt.where(LoanApplicationModel.status == status_filter)

    rows = db.scalars(stmt.order_by(LoanApplicationModel.updated_at.desc())).all()
    return ApiSuccessResponse(
        data=[_to_summary(db, row) for row in rows],
        metadata=_meta(),
    )


@router.post(
    "",
    response_model=ApiSuccessResponse[LoanApplicationDetail],
    status_code=status.HTTP_201_CREATED,
)
def create_loan_application(
    payload: CreateLoanApplicationRequest,
    actor: AuthenticatedActor = Depends(require_owner),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[LoanApplicationDetail]:
    lender = db.scalar(
        select(DemoUserModel).where(
            DemoUserModel.business_id == actor.business_id,
            DemoUserModel.role == "lender",
            DemoUserModel.is_active.is_(True),
        )
    )
    ref_num = f"APP-{utcnow_naive().strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"
    app_row = LoanApplicationModel(
        reference_number=ref_num,
        business_id=actor.business_id,
        owner_user_id=actor.user_id,
        assigned_lender_id=lender.id if lender else None,
        requested_amount=payload.requested_amount,
        loan_purpose=payload.loan_purpose.strip(),
        requested_tenure_months=payload.requested_tenure_months,
        status="SUBMITTED",
        owner_remarks=payload.owner_remarks.strip() if payload.owner_remarks else None,
    )
    db.add(app_row)
    db.flush()

    db.add(
        ApplicationStatusHistoryModel(
            application_id=app_row.id,
            previous_status=None,
            new_status="SUBMITTED",
            changed_by_user_id=actor.user_id,
            changed_by_role=actor.role,
            reason_or_remarks=payload.owner_remarks or "Application submitted by owner.",
        )
    )
    ensure_conversation_for_application(db, app_row)
    create_system_chat_message(
        db,
        app_row,
        f"Application {ref_num} submitted for INR {payload.requested_amount:,.2f} ({payload.loan_purpose}).",
    )
    if lender:
        create_notification(
            db,
            recipient_user_id=lender.id,
            notification_type="APPLICATION_SUBMITTED",
            title="New Loan Application Submitted",
            message=f"{actor.display_name} submitted {ref_num} for INR {payload.requested_amount:,.2f}.",
            related_application_id=app_row.id,
        )

    db.commit()
    db.refresh(app_row)
    return ApiSuccessResponse(data=_to_detail(db, app_row, actor), metadata=_meta())


@router.get("/{application_id}", response_model=ApiSuccessResponse[LoanApplicationDetail])
def get_loan_application(
    application_id: int,
    actor: AuthenticatedActor = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[LoanApplicationDetail]:
    app_row = _get_authorized_application(db, application_id, actor)
    return ApiSuccessResponse(data=_to_detail(db, app_row, actor), metadata=_meta())


@router.get(
    "/{application_id}/history",
    response_model=ApiSuccessResponse[list[ApplicationStatusHistoryItem]],
)
def get_loan_application_history(
    application_id: int,
    actor: AuthenticatedActor = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[list[ApplicationStatusHistoryItem]]:
    app_row = _get_authorized_application(db, application_id, actor)
    detail = _to_detail(db, app_row, actor)
    return ApiSuccessResponse(data=detail.status_history, metadata=_meta())


@router.patch(
    "/{application_id}/status",
    response_model=ApiSuccessResponse[LoanApplicationDetail],
)
def update_loan_application_status(
    application_id: int,
    payload: UpdateApplicationStatusRequest,
    actor: AuthenticatedActor = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[LoanApplicationDetail]:
    app_row = _get_authorized_application(db, application_id, actor)

    if app_row.status in FINALIZED_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Application is already finalized with status {app_row.status}.",
        )

    if payload.new_status == "WITHDRAWN":
        if actor.role != "owner":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only the application owner can withdraw an application.",
            )
    elif actor.role != "lender":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the assigned lender can update application review status.",
        )

    allowed = ALLOWED_STATUS_TRANSITIONS.get(app_row.status, set())
    if payload.new_status not in allowed:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Invalid status transition from {app_row.status} to {payload.new_status}.",
        )

    if payload.new_status == "ON_HOLD" and not (
        payload.owner_visible_remarks and payload.owner_visible_remarks.strip()
    ):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="A reason is required when placing an application on hold.",
        )

    if payload.owner_visible_remarks is not None and actor.role == "lender":
        app_row.lender_owner_visible_remarks = payload.owner_visible_remarks.strip() or None
    if payload.lender_internal_notes is not None and actor.role == "lender":
        app_row.lender_internal_notes = payload.lender_internal_notes.strip() or None

    record_status_transition(
        db,
        app_row,
        new_status=payload.new_status,
        changed_by_user_id=actor.user_id,
        changed_by_role=actor.role,
        reason_or_remarks=payload.owner_visible_remarks,
    )

    event_labels = {
        "UNDER_REVIEW": "Lender started reviewing the application.",
        "DOCUMENTS_REQUIRED": "Lender requested additional documents.",
        "ON_HOLD": f"Application placed on hold. Reason: {payload.owner_visible_remarks}",
        "WITHDRAWN": "Application withdrawn by owner.",
    }
    chat_msg = event_labels.get(
        payload.new_status,
        f"Application status updated to {payload.new_status}.",
    )
    create_system_chat_message(db, app_row, chat_msg)

    if actor.role == "lender":
        create_notification(
            db,
            recipient_user_id=app_row.owner_user_id,
            notification_type="APPLICATION_STATUS_CHANGED",
            title=f"Application {app_row.reference_number} Updated",
            message=chat_msg,
            related_application_id=app_row.id,
        )
    elif app_row.assigned_lender_id:
        create_notification(
            db,
            recipient_user_id=app_row.assigned_lender_id,
            notification_type="APPLICATION_WITHDRAWN",
            title=f"Application {app_row.reference_number} Withdrawn",
            message=f"Owner withdrew application {app_row.reference_number}.",
            related_application_id=app_row.id,
        )

    db.commit()
    db.refresh(app_row)
    return ApiSuccessResponse(data=_to_detail(db, app_row, actor), metadata=_meta())


@router.post(
    "/{application_id}/decision",
    response_model=ApiSuccessResponse[LoanApplicationDetail],
)
def record_application_decision(
    application_id: int,
    payload: ApplicationDecisionRequest,
    actor: AuthenticatedActor = Depends(require_lender),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[LoanApplicationDetail]:
    app_row = _get_authorized_application(db, application_id, actor)

    if app_row.status in FINALIZED_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Application is already finalized as {app_row.status}.",
        )

    allowed = ALLOWED_STATUS_TRANSITIONS.get(app_row.status, set())
    if payload.decision not in allowed:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Cannot record {payload.decision} from status {app_row.status}.",
        )

    now = utcnow_naive()

    if payload.decision in {"APPROVED", "CONDITIONALLY_APPROVED"}:
        if (
            payload.approved_amount is None
            or payload.annual_interest_rate is None
            or payload.approved_tenure_months is None
        ):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Approved amount, annual interest rate, and tenure months are required.",
            )
        if payload.decision == "CONDITIONALLY_APPROVED" and not (
            payload.approval_conditions and payload.approval_conditions.strip()
        ):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Approval conditions are required for conditional approval.",
            )
        app_row.approved_amount = payload.approved_amount
        app_row.annual_interest_rate = payload.annual_interest_rate
        app_row.approved_tenure_months = payload.approved_tenure_months
        app_row.estimated_emi = compute_emi_decimal(
            payload.approved_amount,
            payload.annual_interest_rate,
            payload.approved_tenure_months,
        )
        app_row.approval_conditions = (
            payload.approval_conditions.strip() if payload.approval_conditions else None
        )
        app_row.decision_date = now
    else:
        if not (payload.rejection_reason and payload.rejection_reason.strip()):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Rejection reason is required.",
            )
        app_row.rejection_reason = payload.rejection_reason.strip()
        app_row.decision_date = now

    if payload.owner_visible_remarks is not None:
        app_row.lender_owner_visible_remarks = (
            payload.owner_visible_remarks.strip() or None
        )
    if payload.lender_internal_notes is not None:
        app_row.lender_internal_notes = payload.lender_internal_notes.strip() or None

    reason_text = (
        payload.rejection_reason
        if payload.decision == "REJECTED"
        else payload.owner_visible_remarks or payload.approval_conditions
    )
    record_status_transition(
        db,
        app_row,
        new_status=payload.decision,
        changed_by_user_id=actor.user_id,
        changed_by_role=actor.role,
        reason_or_remarks=reason_text,
    )

    if payload.decision == "APPROVED":
        msg = (
            f"Application {app_row.reference_number} APPROVED for INR {app_row.approved_amount:,.2f} "
            f"at {app_row.annual_interest_rate}% p.a. for {app_row.approved_tenure_months} months "
            f"(Est. EMI: INR {app_row.estimated_emi:,.2f})."
        )
    elif payload.decision == "CONDITIONALLY_APPROVED":
        msg = (
            f"Application {app_row.reference_number} CONDITIONALLY APPROVED. "
            f"Conditions: {app_row.approval_conditions}"
        )
    else:
        msg = f"Application {app_row.reference_number} REJECTED. Reason: {app_row.rejection_reason}"

    create_system_chat_message(db, app_row, msg)
    create_notification(
        db,
        recipient_user_id=app_row.owner_user_id,
        notification_type=f"APPLICATION_{payload.decision}",
        title=f"Application {app_row.reference_number} {payload.decision.replace('_', ' ').title()}",
        message=msg,
        related_application_id=app_row.id,
    )

    db.commit()
    db.refresh(app_row)
    return ApiSuccessResponse(data=_to_detail(db, app_row, actor), metadata=_meta())
