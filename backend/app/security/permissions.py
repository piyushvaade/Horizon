"""Central authorization, sharing permissions, anonymization, and cache invalidation."""

from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import RestrictedAccessError
from app.models.business import (
    Business,
    DemoUserModel,
    SharingAuditLogModel,
    SharingPermissionModel,
)
from app.schemas.sharing import (
    SHARING_CATEGORIES,
    SharingPreviewData,
    SharingStateData,
)
from app.security.auth_service import AuthenticatedActor
from app.services.operations_service import analyze_existing_debt
from app.services.receivables_service import analyze_customer_receivables
from app.services.revenue_service import get_revenue_overview

# In-process permission version & cached lender response store invalidated on any permission change
_PERMISSION_VERSION: dict[int, int] = {}
_LENDER_RESPONSE_CACHE: dict[tuple[int, int, str], object] = {}


def get_permission_version(business_id: int) -> int:
    """Return current permission version for a business (incremented on every update)."""
    return _PERMISSION_VERSION.get(business_id, 1)


def invalidate_lender_caches(business_id: int) -> int:
    """Invalidate cached lender responses and bump permission version for AI/REST."""
    new_ver = _PERMISSION_VERSION.get(business_id, 1) + 1
    _PERMISSION_VERSION[business_id] = new_ver
    stale_keys = [k for k in _LENDER_RESPONSE_CACHE if k[0] == business_id]
    for k in stale_keys:
        _LENDER_RESPONSE_CACHE.pop(k, None)
    return new_ver


def get_lender_permissions(db: Session, business_id: int) -> dict[str, bool]:
    """Return all 10 sharing categories for a business; default-deny (False) if missing."""
    perms = {cat: False for cat in SHARING_CATEGORIES}
    rows = db.scalars(
        select(SharingPermissionModel).where(
            SharingPermissionModel.business_id == business_id
        )
    ).all()
    for r in rows:
        if r.category in perms:
            perms[r.category] = bool(r.is_enabled)
    return perms


def get_sharing_state(db: Session, business_id: int) -> SharingStateData:
    """Return current sharing permissions with updated_at and updated_by metadata."""
    perms = get_lender_permissions(db, business_id)
    latest = db.scalar(
        select(SharingPermissionModel)
        .where(SharingPermissionModel.business_id == business_id)
        .order_by(SharingPermissionModel.updated_at.desc())
        .limit(1)
    )
    updated_at = (
        latest.updated_at.date().isoformat()
        if latest and latest.updated_at
        else datetime.now(timezone.utc).date().isoformat()
    )
    updated_by = "Mr. Kulkarni"
    if latest and latest.updated_by_user_id:
        user = db.get(DemoUserModel, latest.updated_by_user_id)
        if user:
            updated_by = user.display_name
    return SharingStateData(
        permissions=perms,
        updated_at=updated_at,
        updated_by=updated_by,
    )


def require_category(
    actor: AuthenticatedActor,
    permissions: dict[str, bool],
    category: str,
) -> None:
    """Enforce category authorization for lenders; owners can access their own business."""
    if actor.role == "owner":
        return
    if not permissions.get(category, False):
        raise RestrictedAccessError(
            message=f"Access to '{category}' is restricted by the business owner.",
            required_permission=category,
        )


def anonymize_customer_name(index: int) -> str:
    """Return non-recoverable anonymous customer label (Customer A, Customer B, ...)."""
    if 0 <= index < 26:
        return f"Customer {chr(ord('A') + index)}"
    return f"Customer {index + 1}"


def sanitize_sources(
    sources: list[str],
    permissions: dict[str, bool],
    known_customer_names: Optional[list[str]] = None,
) -> list[str]:
    """Strip restricted customer names, invoice IDs, or bank details from source citations."""
    hide_identities = not permissions.get("customer_identities", False)
    hide_txns = not permissions.get("customer_transactions", False)
    hide_bank = not permissions.get("bank_details", False)

    sanitized: list[str] = []
    for src in sources:
        text = src
        if hide_identities and known_customer_names:
            for idx, cname in enumerate(known_customer_names):
                if cname and cname in text:
                    text = text.replace(cname, anonymize_customer_name(idx))
        if hide_txns:
            text = re.sub(r"\bSGP/\d{4}/\d+\b", "[Invoice Redacted]", text)
            text = re.sub(r"\bRC-\d+\b", "[Receipt Redacted]", text)
        if hide_bank:
            text = re.sub(
                r"Union Commerce Bank[^,;]*",
                "[Bank Account Redacted]",
                text,
                flags=re.IGNORECASE,
            )
        sanitized.append(text)
    return sanitized


def update_permissions(
    db: Session,
    actor: AuthenticatedActor,
    new_permissions: dict[str, bool],
    source: str = "owner_toggle",
    request_code: Optional[str] = None,
) -> SharingStateData:
    """Persist sharing permission updates, record audit logs, and invalidate caches."""
    if actor.role != "owner":
        raise RestrictedAccessError(
            message="Only the business owner can modify sharing permissions.",
            required_permission="owner_only",
        )

    lender = db.scalar(
        select(DemoUserModel).where(
            DemoUserModel.business_id == actor.business_id,
            DemoUserModel.role == "lender",
        )
    )
    lender_id = lender.id if lender else None

    existing_rows = {
        r.category: r
        for r in db.scalars(
            select(SharingPermissionModel).where(
                SharingPermissionModel.business_id == actor.business_id
            )
        ).all()
    }

    for cat in SHARING_CATEGORIES:
        new_val = bool(new_permissions.get(cat, False))
        row = existing_rows.get(cat)
        if row is None:
            old_val = False
            row = SharingPermissionModel(
                business_id=actor.business_id,
                lender_user_id=lender_id,
                category=cat,
                is_enabled=new_val,
                updated_by_user_id=actor.user_id,
            )
            db.add(row)
        else:
            old_val = bool(row.is_enabled)
            row.is_enabled = new_val
            row.updated_by_user_id = actor.user_id

        if old_val != new_val:
            db.add(
                SharingAuditLogModel(
                    business_id=actor.business_id,
                    actor_user_id=actor.user_id,
                    category=cat,
                    old_value=old_val,
                    new_value=new_val,
                    source=source,
                    request_code=request_code,
                )
            )

    db.commit()
    invalidate_lender_caches(actor.business_id)
    return get_sharing_state(db, actor.business_id)


def preview_lender_access(
    db: Session,
    business_id: int,
    candidate_permissions: dict[str, bool],
) -> SharingPreviewData:
    """Non-persisting preview of lender visibility under candidate permissions."""
    business = db.get(Business, business_id)
    if business is None:
        raise ValueError(f"Business id={business_id} not found.")

    visible = [cat for cat in SHARING_CATEGORIES if candidate_permissions.get(cat, False)]
    hidden = [cat for cat in SHARING_CATEGORIES if not candidate_permissions.get(cat, False)]

    restricted_fields: list[str] = []
    annual_revenue: Optional[float] = None
    total_receivables: Optional[float] = None
    existing_debt: Optional[float] = None

    if candidate_permissions.get("revenue_summary", False):
        annual_revenue = float(get_revenue_overview(db, business_id).total_revenue_excl_gst)
    else:
        restricted_fields.append("annual_revenue")

    if candidate_permissions.get("receivables_summary", False):
        total_receivables = float(
            analyze_customer_receivables(db, business_id).total_ledger_receivables
        )
    else:
        restricted_fields.append("total_receivables")

    if candidate_permissions.get("existing_debt", False):
        existing_debt = float(analyze_existing_debt(db, business_id).remaining_principal)
    else:
        restricted_fields.append("existing_debt")

    if not candidate_permissions.get("cash_flow_summary", False):
        restricted_fields.append("estimated_dscr")

    overview_preview = {
        "business_name": business.name,
        "requested_loan_amount": float(business.requested_loan_amount or 4500000),
        "loan_purpose": business.loan_purpose or "New moulding machine",
        "annual_revenue": annual_revenue,
        "total_receivables": total_receivables,
        "existing_debt": existing_debt,
        "estimated_dscr": None,
        "restricted_fields": restricted_fields,
        "missing_information": [],
    }

    return SharingPreviewData(
        permissions=candidate_permissions,
        visible_to_lender=visible,
        hidden_from_lender=hidden,
        restricted_lender_fields=restricted_fields,
        summary_note=(
            f"Lender can view {len(visible)} of {len(SHARING_CATEGORIES)} categories; "
            f"{len(hidden)} remain restricted."
        ),
        lender_overview_preview=overview_preview,
    )
