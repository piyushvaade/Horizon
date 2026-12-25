"""Business, import batch, demo user, sharing permission, and request ORM models."""

from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal
from typing import Any, Optional

from sqlalchemy import (
    JSON,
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
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base


class Business(Base):
    """Top-level SME business entity scoping all accounting and sharing records."""

    __tablename__ = "businesses"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    currency: Mapped[str] = mapped_column(CHAR(3), nullable=False, default="INR")
    period_start: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    period_end: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    requested_loan_amount: Mapped[Optional[Decimal]] = mapped_column(
        Numeric(18, 2), nullable=True
    )
    loan_purpose: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    data_source: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now(), onupdate=func.now()
    )

    import_batches: Mapped[list[ImportBatch]] = relationship(
        back_populates="business", cascade="all, delete-orphan"
    )
    demo_users: Mapped[list[DemoUserModel]] = relationship(
        back_populates="business", cascade="all, delete-orphan"
    )


class ImportBatch(Base):
    """Tracks each Tally XML import batch with SHA-256 idempotency and counts."""

    __tablename__ = "import_batches"
    __table_args__ = (
        UniqueConstraint("business_id", "file_sha256", name="uq_import_batches_biz_sha256"),
        Index("ix_import_batches_business_id", "business_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    business_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("businesses.id", ondelete="RESTRICT"), nullable=False
    )
    source_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    file_sha256: Mapped[str] = mapped_column(CHAR(64), nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="completed")
    reporting_period_start: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    reporting_period_end: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    total_messages: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    ledger_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    stock_item_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    voucher_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    ledger_entry_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    inventory_entry_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    bill_allocation_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    unbalanced_voucher_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    validation_summary_json: Mapped[Optional[dict[str, Any]]] = mapped_column(
        JSON, nullable=True
    )
    imported_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )

    business: Mapped[Business] = relationship(back_populates="import_batches")


class DemoUserModel(Base):
    """Owner and Lender demo/application user accounts scoped to a business."""

    __tablename__ = "demo_users"
    __table_args__ = (Index("ix_demo_users_business_id", "business_id"),)

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    business_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("businesses.id", ondelete="RESTRICT"), nullable=False
    )
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    role: Mapped[str] = mapped_column(String(32), nullable=False)
    password_hash: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )

    business: Mapped[Business] = relationship(back_populates="demo_users")


class SharingPermissionModel(Base):
    """Granular owner-to-lender data sharing permissions per category."""

    __tablename__ = "sharing_permissions"
    __table_args__ = (
        UniqueConstraint(
            "business_id",
            "lender_user_id",
            "category",
            name="uq_sharing_perm_biz_lender_cat",
        ),
        Index("ix_sharing_permissions_business_id", "business_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    business_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("businesses.id", ondelete="RESTRICT"), nullable=False
    )
    lender_user_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("demo_users.id", ondelete="SET NULL"), nullable=True
    )
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    updated_by_user_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("demo_users.id", ondelete="SET NULL"), nullable=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now(), onupdate=func.now()
    )


class InformationRequestModel(Base):
    """Lender information requests sent to the business owner for approval."""

    __tablename__ = "information_requests"
    __table_args__ = (
        Index("ix_information_requests_business_id", "business_id"),
        Index("ix_information_requests_status", "status"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    request_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    business_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("businesses.id", ondelete="RESTRICT"), nullable=False
    )
    requested_by_user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("demo_users.id", ondelete="RESTRICT"), nullable=False
    )
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="pending")
    responded_by_user_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("demo_users.id", ondelete="SET NULL"), nullable=True
    )
    response_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )
    responded_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)


class UserSessionModel(Base):
    """Server-validated opaque demo/application session."""

    __tablename__ = "user_sessions"
    __table_args__ = (
        Index("ix_user_sessions_user_id", "user_id"),
        Index("ix_user_sessions_business_id", "business_id"),
    )

    session_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("demo_users.id", ondelete="CASCADE"), nullable=False
    )
    business_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("businesses.id", ondelete="RESTRICT"), nullable=False
    )
    role: Mapped[str] = mapped_column(String(32), nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    revoked_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )


class SharingAuditLogModel(Base):
    """Minimal audit trail for owner sharing permission changes."""

    __tablename__ = "sharing_audit_logs"
    __table_args__ = (Index("ix_sharing_audit_logs_business_id", "business_id"),)

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    business_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("businesses.id", ondelete="RESTRICT"), nullable=False
    )
    actor_user_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("demo_users.id", ondelete="RESTRICT"), nullable=False
    )
    category: Mapped[str] = mapped_column(String(64), nullable=False)
    old_value: Mapped[bool] = mapped_column(Boolean, nullable=False)
    new_value: Mapped[bool] = mapped_column(Boolean, nullable=False)
    source: Mapped[str] = mapped_column(String(32), nullable=False)
    request_code: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.now()
    )
