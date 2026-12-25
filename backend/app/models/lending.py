"""Loan application lifecycle, document requests, messaging, and notification ORM models."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Optional

from sqlalchemy import (
    BigInteger,
    Boolean,
    CHAR,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base


class LoanApplicationModel(Base):
    """Loan application submitted by an SME owner and reviewed by an assigned lender."""

    __tablename__ = "loan_applications"
    __table_args__ = (
        Index("ix_loan_applications_business_id", "business_id"),
        Index("ix_loan_applications_owner_user_id", "owner_user_id"),
        Index("ix_loan_applications_assigned_lender_id", "assigned_lender_id"),
        Index("ix_loan_applications_status", "status"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    reference_number: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    business_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("businesses.id", ondelete="RESTRICT"), nullable=False
    )
    owner_user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("demo_users.id", ondelete="RESTRICT"), nullable=False
    )
    assigned_lender_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("demo_users.id", ondelete="SET NULL"), nullable=True
    )
    requested_amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    loan_purpose: Mapped[str] = mapped_column(String(255), nullable=False)
    requested_tenure_months: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="SUBMITTED")
    owner_remarks: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    lender_owner_visible_remarks: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    lender_internal_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    approved_amount: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 2), nullable=True)
    annual_interest_rate: Mapped[Optional[Decimal]] = mapped_column(
        Numeric(6, 3), nullable=True
    )
    approved_tenure_months: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    estimated_emi: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 2), nullable=True)
    approval_conditions: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    rejection_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    decision_date: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now(), onupdate=func.now()
    )

    status_history: Mapped[list[ApplicationStatusHistoryModel]] = relationship(
        back_populates="application", cascade="all, delete-orphan"
    )
    document_requests: Mapped[list[DocumentRequestModel]] = relationship(
        back_populates="application", cascade="all, delete-orphan"
    )
    conversation: Mapped[Optional[ApplicationConversationModel]] = relationship(
        back_populates="application", cascade="all, delete-orphan", uselist=False
    )


class ApplicationStatusHistoryModel(Base):
    """Immutable audit log of every loan application status transition."""

    __tablename__ = "application_status_history"
    __table_args__ = (
        Index("ix_app_status_history_application_id", "application_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    application_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("loan_applications.id", ondelete="CASCADE"), nullable=False
    )
    previous_status: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    new_status: Mapped[str] = mapped_column(String(32), nullable=False)
    changed_by_user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("demo_users.id", ondelete="RESTRICT"), nullable=False
    )
    changed_by_role: Mapped[str] = mapped_column(String(32), nullable=False)
    reason_or_remarks: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )

    application: Mapped[LoanApplicationModel] = relationship(back_populates="status_history")


class DocumentRequestModel(Base):
    """Dynamic predefined or custom document request tied to a loan application."""

    __tablename__ = "document_requests"
    __table_args__ = (
        Index("ix_document_requests_application_id", "application_id"),
        Index("ix_document_requests_owner_id", "owner_id"),
        Index("ix_document_requests_status", "status"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    request_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    application_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("loan_applications.id", ondelete="CASCADE"), nullable=False
    )
    requested_by_lender_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("demo_users.id", ondelete="RESTRICT"), nullable=False
    )
    owner_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("demo_users.id", ondelete="RESTRICT"), nullable=False
    )
    document_type: Mapped[str] = mapped_column(String(64), nullable=False)
    custom_document_title: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    reporting_period: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    submission_deadline: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    priority: Mapped[str] = mapped_column(String(16), nullable=False, default="NORMAL")
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="REQUESTED")
    unavailable_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    extension_requested_until: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    extension_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    extension_status: Mapped[Optional[str]] = mapped_column(String(24), nullable=True)
    extension_response_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now(), onupdate=func.now()
    )

    application: Mapped[LoanApplicationModel] = relationship(back_populates="document_requests")
    submissions: Mapped[list[DocumentSubmissionModel]] = relationship(
        back_populates="document_request", cascade="all, delete-orphan"
    )
    review_history: Mapped[list[DocumentReviewHistoryModel]] = relationship(
        back_populates="document_request", cascade="all, delete-orphan"
    )


class DocumentSubmissionModel(Base):
    """Versioned private file submission for a document request."""

    __tablename__ = "document_submissions"
    __table_args__ = (
        Index("ix_document_submissions_request_id", "document_request_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    document_request_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("document_requests.id", ondelete="CASCADE"), nullable=False
    )
    version_number: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    uploaded_by_user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("demo_users.id", ondelete="RESTRICT"), nullable=False
    )
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    stored_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    storage_path: Mapped[str] = mapped_column(String(512), nullable=False)
    content_type: Mapped[str] = mapped_column(String(128), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(BigInteger, nullable=False)
    file_sha256: Mapped[str] = mapped_column(CHAR(64), nullable=False)
    submission_remarks: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )

    document_request: Mapped[DocumentRequestModel] = relationship(back_populates="submissions")


class DocumentReviewHistoryModel(Base):
    """Audit trail of lender reviews and extension decisions on a document request."""

    __tablename__ = "document_review_history"
    __table_args__ = (
        Index("ix_document_review_history_request_id", "document_request_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    document_request_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("document_requests.id", ondelete="CASCADE"), nullable=False
    )
    submission_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("document_submissions.id", ondelete="SET NULL"), nullable=True
    )
    reviewer_user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("demo_users.id", ondelete="RESTRICT"), nullable=False
    )
    action: Mapped[str] = mapped_column(String(32), nullable=False)
    remarks: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )

    document_request: Mapped[DocumentRequestModel] = relationship(back_populates="review_history")


class ApplicationConversationModel(Base):
    """Human-to-human conversation thread scoped to a single loan application."""

    __tablename__ = "application_conversations"
    __table_args__ = (
        Index("ix_app_conversations_owner_id", "owner_user_id"),
        Index("ix_app_conversations_lender_id", "lender_user_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    application_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("loan_applications.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    owner_user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("demo_users.id", ondelete="RESTRICT"), nullable=False
    )
    lender_user_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("demo_users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now(), onupdate=func.now()
    )

    application: Mapped[LoanApplicationModel] = relationship(back_populates="conversation")
    messages: Mapped[list[ConversationMessageModel]] = relationship(
        back_populates="conversation", cascade="all, delete-orphan"
    )


class ConversationMessageModel(Base):
    """Individual human or system-generated message in an application conversation."""

    __tablename__ = "conversation_messages"
    __table_args__ = (
        Index("ix_conv_messages_conversation_id", "conversation_id"),
        Index("ix_conv_messages_created_at", "created_at"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    conversation_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("application_conversations.id", ondelete="CASCADE"), nullable=False
    )
    sender_user_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("demo_users.id", ondelete="SET NULL"), nullable=True
    )
    sender_role: Mapped[str] = mapped_column(String(32), nullable=False)
    message_type: Mapped[str] = mapped_column(String(32), nullable=False, default="text")
    body: Mapped[str] = mapped_column(Text, nullable=False)
    related_document_request_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("document_requests.id", ondelete="SET NULL"), nullable=True
    )
    is_read_by_owner: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_read_by_lender: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )

    conversation: Mapped[ApplicationConversationModel] = relationship(back_populates="messages")


class NotificationModel(Base):
    """Persistent in-app notification for owner or lender."""

    __tablename__ = "notifications"
    __table_args__ = (
        Index("ix_notifications_recipient_user_id", "recipient_user_id"),
        Index("ix_notifications_is_read", "is_read"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    recipient_user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("demo_users.id", ondelete="CASCADE"), nullable=False
    )
    notification_type: Mapped[str] = mapped_column(String(64), nullable=False)
    title: Mapped[str] = mapped_column(String(255), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    related_application_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("loan_applications.id", ondelete="CASCADE"), nullable=True
    )
    related_document_request_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("document_requests.id", ondelete="CASCADE"), nullable=True
    )
    is_read: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )
