"""Pydantic schemas for loan applications, document requests, messaging, and notifications."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Literal, Optional

from pydantic import BaseModel, Field

ApplicationStatus = Literal[
    "SUBMITTED",
    "UNDER_REVIEW",
    "DOCUMENTS_REQUIRED",
    "DOCUMENTS_SUBMITTED",
    "ON_HOLD",
    "CONDITIONALLY_APPROVED",
    "APPROVED",
    "REJECTED",
    "WITHDRAWN",
]

DocumentRequestStatus = Literal[
    "REQUESTED",
    "SUBMITTED",
    "UNDER_VERIFICATION",
    "VERIFIED",
    "RESUBMISSION_REQUIRED",
    "UNAVAILABLE",
    "CANCELLED",
]

DocumentPriority = Literal["NORMAL", "HIGH", "URGENT"]

STANDARD_DOCUMENT_TYPES = [
    "bank_statements",
    "gst_returns",
    "itr",
    "audited_financials",
    "existing_loans",
    "machinery_quotations",
    "business_registration",
    "receivables_statements",
    "payables_statements",
    "custom",
]


class CreateLoanApplicationRequest(BaseModel):
    requested_amount: Decimal = Field(..., gt=0, le=Decimal("1000000000"))
    loan_purpose: str = Field(..., min_length=3, max_length=255)
    requested_tenure_months: Optional[int] = Field(default=36, ge=1, le=360)
    owner_remarks: Optional[str] = Field(default=None, max_length=2000)


class UpdateApplicationStatusRequest(BaseModel):
    new_status: ApplicationStatus
    owner_visible_remarks: Optional[str] = Field(default=None, max_length=2000)
    lender_internal_notes: Optional[str] = Field(default=None, max_length=4000)


class ApplicationDecisionRequest(BaseModel):
    decision: Literal["APPROVED", "CONDITIONALLY_APPROVED", "REJECTED"]
    approved_amount: Optional[Decimal] = Field(default=None, gt=0)
    annual_interest_rate: Optional[Decimal] = Field(default=None, gt=0, le=Decimal("100"))
    approved_tenure_months: Optional[int] = Field(default=None, ge=1, le=360)
    approval_conditions: Optional[str] = Field(default=None, max_length=2000)
    rejection_reason: Optional[str] = Field(default=None, max_length=2000)
    owner_visible_remarks: Optional[str] = Field(default=None, max_length=2000)
    lender_internal_notes: Optional[str] = Field(default=None, max_length=4000)


class ApplicationStatusHistoryItem(BaseModel):
    id: int
    previous_status: Optional[str]
    new_status: str
    changed_by_user_id: int
    changed_by_role: str
    reason_or_remarks: Optional[str]
    created_at: datetime


class LoanApplicationSummary(BaseModel):
    id: int
    reference_number: str
    business_id: int
    business_name: str
    owner_user_id: int
    owner_name: str
    assigned_lender_id: Optional[int]
    assigned_lender_name: Optional[str]
    requested_amount: Decimal
    loan_purpose: str
    requested_tenure_months: Optional[int]
    status: str
    pending_document_count: int
    required_owner_actions: list[str]
    submitted_at: datetime
    updated_at: datetime


class LoanApplicationDetail(LoanApplicationSummary):
    owner_remarks: Optional[str]
    lender_owner_visible_remarks: Optional[str]
    lender_internal_notes: Optional[str] = None  # Stripped for owner role
    approved_amount: Optional[Decimal]
    annual_interest_rate: Optional[Decimal]
    approved_tenure_months: Optional[int]
    estimated_emi: Optional[Decimal]
    approval_conditions: Optional[str]
    rejection_reason: Optional[str]
    decision_date: Optional[datetime]
    status_history: list[ApplicationStatusHistoryItem]


class CreateDocumentRequestPayload(BaseModel):
    document_type: str = Field(..., min_length=2, max_length=64)
    custom_document_title: Optional[str] = Field(default=None, max_length=255)
    description: Optional[str] = Field(default=None, max_length=2000)
    reason: str = Field(..., min_length=3, max_length=2000)
    reporting_period: Optional[str] = Field(default=None, max_length=120)
    submission_deadline: Optional[date] = None
    priority: DocumentPriority = "NORMAL"


class DocumentSubmissionItem(BaseModel):
    id: int
    document_request_id: int
    version_number: int
    uploaded_by_user_id: int
    original_filename: str
    content_type: str
    file_size_bytes: int
    submission_remarks: Optional[str]
    created_at: datetime


class DocumentReviewHistoryItem(BaseModel):
    id: int
    document_request_id: int
    submission_id: Optional[int]
    reviewer_user_id: int
    action: str
    remarks: Optional[str]
    created_at: datetime


class DocumentRequestItem(BaseModel):
    id: int
    request_code: str
    application_id: int
    requested_by_lender_id: int
    owner_id: int
    document_type: str
    custom_document_title: Optional[str]
    display_title: str
    description: Optional[str]
    reason: str
    reporting_period: Optional[str]
    submission_deadline: Optional[date]
    priority: str
    status: str
    unavailable_reason: Optional[str]
    extension_requested_until: Optional[date]
    extension_reason: Optional[str]
    extension_status: Optional[str]
    extension_response_note: Optional[str]
    created_at: datetime
    updated_at: datetime
    submissions: list[DocumentSubmissionItem] = []
    review_history: list[DocumentReviewHistoryItem] = []


class ReviewDocumentPayload(BaseModel):
    action: Literal["VERIFIED", "RESUBMISSION_REQUIRED", "UNDER_VERIFICATION"]
    remarks: Optional[str] = Field(default=None, max_length=2000)


class ExtensionRequestPayload(BaseModel):
    requested_until: date
    reason: str = Field(..., min_length=3, max_length=1000)


class ExtensionResponsePayload(BaseModel):
    decision: Literal["APPROVED", "DECLINED"]
    note: Optional[str] = Field(default=None, max_length=1000)


class MarkUnavailablePayload(BaseModel):
    reason: str = Field(..., min_length=3, max_length=1000)


class CancelDocumentRequestPayload(BaseModel):
    reason: Optional[str] = Field(default=None, max_length=1000)


class SendMessagePayload(BaseModel):
    body: str = Field(..., min_length=1, max_length=4000)
    related_document_request_id: Optional[int] = None


class ConversationMessageItem(BaseModel):
    id: int
    conversation_id: int
    sender_user_id: Optional[int]
    sender_name: str
    sender_role: str
    message_type: str
    body: str
    related_document_request_id: Optional[int]
    is_read_by_owner: bool
    is_read_by_lender: bool
    created_at: datetime


class ConversationSummary(BaseModel):
    id: int
    application_id: int
    application_reference: str
    application_status: str
    participant_name: str
    participant_role: str
    unread_count: int
    last_message_preview: Optional[str]
    last_message_at: Optional[datetime]
    updated_at: datetime


class NotificationItem(BaseModel):
    id: int
    recipient_user_id: int
    notification_type: str
    title: str
    message: str
    related_application_id: Optional[int]
    related_document_request_id: Optional[int]
    is_read: bool
    created_at: datetime
