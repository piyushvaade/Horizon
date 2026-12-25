"""Normalized Tally accounting ORM models preserving signed amounts and provenance."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from typing import Optional

from sqlalchemy import (
    BigInteger,
    Boolean,
    Date,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base


class LedgerMasterModel(Base):
    """Tally LEDGER master record representing accounts, customers, suppliers, and loans."""

    __tablename__ = "ledger_masters"
    __table_args__ = (
        UniqueConstraint("business_id", "name", name="uq_ledger_masters_biz_name"),
        Index("ix_ledger_masters_business_id", "business_id"),
        Index("ix_ledger_masters_parent_group", "parent_group"),
        Index("ix_ledger_masters_ledger_role", "ledger_role"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    business_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("businesses.id", ondelete="RESTRICT"), nullable=False
    )
    import_batch_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("import_batches.id", ondelete="RESTRICT"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    parent_group: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    ledger_role: Mapped[str] = mapped_column(String(32), nullable=False, default="other")
    opening_balance: Mapped[Decimal] = mapped_column(
        Numeric(18, 2), nullable=False, default=Decimal("0.00")
    )
    opening_balance_side: Mapped[str] = mapped_column(
        String(16), nullable=False, default="zero"
    )
    action: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)


class StockItemModel(Base):
    """Tally STOCKITEM master record with opening and closing inventory values."""

    __tablename__ = "stock_items"
    __table_args__ = (
        UniqueConstraint("business_id", "name", name="uq_stock_items_biz_name"),
        Index("ix_stock_items_business_id", "business_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    business_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("businesses.id", ondelete="RESTRICT"), nullable=False
    )
    import_batch_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("import_batches.id", ondelete="RESTRICT"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    base_units: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    opening_qty: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 4), nullable=True)
    opening_value: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 2), nullable=True)
    closing_qty: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 4), nullable=True)
    closing_value: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 2), nullable=True)
    action: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)


class VoucherModel(Base):
    """Tally VOUCHER header with preserved signed totals, GST, and loan splits."""

    __tablename__ = "vouchers"
    __table_args__ = (
        UniqueConstraint(
            "business_id", "composite_key", name="uq_vouchers_biz_composite_key"
        ),
        Index("ix_vouchers_business_id", "business_id"),
        Index("ix_vouchers_voucher_date", "voucher_date"),
        Index("ix_vouchers_voucher_type", "voucher_type"),
        Index("ix_vouchers_biz_type_date", "business_id", "voucher_type", "voucher_date"),
        Index("ix_vouchers_party_ledger_id", "party_ledger_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    business_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("businesses.id", ondelete="RESTRICT"), nullable=False
    )
    import_batch_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("import_batches.id", ondelete="RESTRICT"), nullable=False
    )
    composite_key: Mapped[str] = mapped_column(String(255), nullable=False)
    voucher_type: Mapped[str] = mapped_column(String(64), nullable=False)
    vch_type_attr: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    voucher_number: Mapped[str] = mapped_column(String(128), nullable=False)
    voucher_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    party_ledger_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("ledger_masters.id", ondelete="SET NULL"), nullable=True
    )
    party_ledger_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    narration: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    taxable_amount: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 2), nullable=True)
    cgst_amount: Mapped[Decimal] = mapped_column(
        Numeric(18, 2), nullable=False, default=Decimal("0.00")
    )
    sgst_amount: Mapped[Decimal] = mapped_column(
        Numeric(18, 2), nullable=False, default=Decimal("0.00")
    )
    igst_amount: Mapped[Decimal] = mapped_column(
        Numeric(18, 2), nullable=False, default=Decimal("0.00")
    )
    total_gst_amount: Mapped[Decimal] = mapped_column(
        Numeric(18, 2), nullable=False, default=Decimal("0.00")
    )
    gross_amount: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 2), nullable=True)
    loan_principal_amount: Mapped[Optional[Decimal]] = mapped_column(
        Numeric(18, 2), nullable=True
    )
    loan_interest_amount: Mapped[Optional[Decimal]] = mapped_column(
        Numeric(18, 2), nullable=True
    )
    net_balance_delta: Mapped[Decimal] = mapped_column(
        Numeric(18, 2), nullable=False, default=Decimal("0.00")
    )
    is_balanced: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    action: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)

    ledger_entries: Mapped[list[LedgerEntryModel]] = relationship(
        back_populates="voucher", cascade="all, delete-orphan"
    )
    inventory_entries: Mapped[list[InventoryEntryModel]] = relationship(
        back_populates="voucher", cascade="all, delete-orphan"
    )


class LedgerEntryModel(Base):
    """Double-entry ledger posting line inside a voucher."""

    __tablename__ = "ledger_entries"
    __table_args__ = (
        UniqueConstraint(
            "voucher_id", "entry_index", name="uq_ledger_entries_voucher_entry_idx"
        ),
        Index("ix_ledger_entries_business_id", "business_id"),
        Index("ix_ledger_entries_voucher_id", "voucher_id"),
        Index("ix_ledger_entries_ledger_id", "ledger_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    business_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("businesses.id", ondelete="RESTRICT"), nullable=False
    )
    voucher_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("vouchers.id", ondelete="CASCADE"), nullable=False
    )
    ledger_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("ledger_masters.id", ondelete="RESTRICT"), nullable=False
    )
    entry_index: Mapped[int] = mapped_column(Integer, nullable=False)
    source_tag: Mapped[str] = mapped_column(String(64), nullable=False)
    is_deemed_positive: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    side: Mapped[str] = mapped_column(String(16), nullable=False)

    voucher: Mapped[VoucherModel] = relationship(back_populates="ledger_entries")
    bill_allocations: Mapped[list[BillAllocationModel]] = relationship(
        back_populates="ledger_entry", cascade="all, delete-orphan"
    )


class InventoryEntryModel(Base):
    """Inventory line item inside a Sales or Purchase voucher."""

    __tablename__ = "inventory_entries"
    __table_args__ = (
        UniqueConstraint(
            "voucher_id", "entry_index", name="uq_inventory_entries_voucher_idx"
        ),
        Index("ix_inventory_entries_business_id", "business_id"),
        Index("ix_inventory_entries_voucher_id", "voucher_id"),
        Index("ix_inventory_entries_stock_item_id", "stock_item_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    business_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("businesses.id", ondelete="RESTRICT"), nullable=False
    )
    voucher_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("vouchers.id", ondelete="CASCADE"), nullable=False
    )
    stock_item_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("stock_items.id", ondelete="SET NULL"), nullable=True
    )
    stock_item_name: Mapped[str] = mapped_column(String(255), nullable=False)
    entry_index: Mapped[int] = mapped_column(Integer, nullable=False)
    rate: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 4), nullable=True)
    rate_unit: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    actual_qty: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 4), nullable=True)
    billed_qty: Mapped[Optional[Decimal]] = mapped_column(Numeric(18, 4), nullable=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    side: Mapped[str] = mapped_column(String(16), nullable=False)

    voucher: Mapped[VoucherModel] = relationship(back_populates="inventory_entries")


class BillAllocationModel(Base):
    """Bill reference allocations supporting many-to-many invoice-payment matching."""

    __tablename__ = "bill_allocations"
    __table_args__ = (
        UniqueConstraint(
            "ledger_entry_id", "allocation_index", name="uq_bill_alloc_entry_idx"
        ),
        Index("ix_bill_allocations_business_id", "business_id"),
        Index(
            "ix_bill_allocations_bill_ref", "business_id", "bill_name", "bill_type"
        ),
        Index("ix_bill_allocations_ledger_id", "ledger_id"),
        Index("ix_bill_allocations_target_voucher_id", "target_voucher_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    business_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("businesses.id", ondelete="RESTRICT"), nullable=False
    )
    voucher_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("vouchers.id", ondelete="CASCADE"), nullable=False
    )
    ledger_entry_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("ledger_entries.id", ondelete="CASCADE"), nullable=False
    )
    ledger_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("ledger_masters.id", ondelete="RESTRICT"), nullable=False
    )
    allocation_index: Mapped[int] = mapped_column(Integer, nullable=False)
    bill_name: Mapped[str] = mapped_column(String(255), nullable=False)
    bill_type: Mapped[str] = mapped_column(String(32), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(18, 2), nullable=False)
    side: Mapped[str] = mapped_column(String(16), nullable=False)
    target_voucher_id: Mapped[Optional[int]] = mapped_column(
        BigInteger, ForeignKey("vouchers.id", ondelete="SET NULL"), nullable=True
    )

    ledger_entry: Mapped[LedgerEntryModel] = relationship(
        back_populates="bill_allocations"
    )


class SourceReferenceModel(Base):
    """XML provenance mapping each imported record back to its exact XML location."""

    __tablename__ = "source_references"
    __table_args__ = (
        UniqueConstraint(
            "import_batch_id",
            "entity_type",
            "entity_id",
            name="uq_source_refs_batch_entity",
        ),
        Index("ix_source_references_business_id", "business_id"),
        Index("ix_source_references_entity", "entity_type", "entity_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    business_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("businesses.id", ondelete="RESTRICT"), nullable=False
    )
    import_batch_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("import_batches.id", ondelete="CASCADE"), nullable=False
    )
    entity_type: Mapped[str] = mapped_column(String(32), nullable=False)
    entity_id: Mapped[int] = mapped_column(BigInteger, nullable=False)
    source_identifier: Mapped[str] = mapped_column(String(255), nullable=False)
    xml_record_index: Mapped[int] = mapped_column(Integer, nullable=False)
    xml_line: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
