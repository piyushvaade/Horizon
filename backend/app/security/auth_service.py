"""Server-validated demo identity and session resolution."""

from __future__ import annotations

import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import Cookie, Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.models.business import Business, DemoUserModel, UserSessionModel


@dataclass(frozen=True)
class AuthenticatedActor:
    """Server-validated identity resolved from user_sessions (never from headers/params)."""

    session_id: str
    user_id: int
    business_id: int
    business_name: str
    role: str  # "owner" | "lender"
    display_name: str
    email: str


def issue_demo_session(
    db: Session,
    role: str,
    business_id: int = 1,
) -> tuple[AuthenticatedActor, datetime]:
    """Issue an opaque server-side session for the requested demo role."""
    if role not in {"owner", "lender"}:
        raise ValueError(f"Unsupported role '{role}'.")

    business = db.get(Business, business_id)
    if business is None:
        raise ValueError(f"Business id={business_id} not found.")

    user = db.scalar(
        select(DemoUserModel).where(
            DemoUserModel.business_id == business_id,
            DemoUserModel.role == role,
            DemoUserModel.is_active.is_(True),
        )
    )
    if user is None:
        raise ValueError(f"No active demo user found for role '{role}'.")

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    session_id = secrets.token_urlsafe(32)
    expires_at = now + timedelta(hours=24)

    db.add(
        UserSessionModel(
            session_id=session_id,
            user_id=user.id,
            business_id=business_id,
            role=user.role,
            is_demo=True,
            expires_at=expires_at,
        )
    )
    db.commit()

    return (
        AuthenticatedActor(
            session_id=session_id,
            user_id=user.id,
            business_id=business_id,
            business_name=business.name,
            role=user.role,
            display_name=user.display_name,
            email=user.email,
        ),
        now,
    )


def resolve_session(db: Session, session_id: Optional[str]) -> AuthenticatedActor:
    """Validate an opaque session token against MySQL user_sessions."""
    if not session_id or not session_id.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required: missing session token.",
        )

    sess = db.get(UserSessionModel, session_id.strip())
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    if sess is None or sess.revoked_at is not None or sess.expires_at < now:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session token.",
        )

    user = db.get(DemoUserModel, sess.user_id)
    business = db.get(Business, sess.business_id)
    if user is None or not user.is_active or business is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session user or business is inactive.",
        )

    return AuthenticatedActor(
        session_id=sess.session_id,
        user_id=user.id,
        business_id=sess.business_id,
        business_name=business.name,
        role=user.role,
        display_name=user.display_name,
        email=user.email,
    )


def get_current_actor(
    x_horizon_session: Optional[str] = Header(default=None, alias="X-Horizon-Session"),
    horizon_session: Optional[str] = Cookie(default=None),
    db: Session = Depends(get_db),
) -> AuthenticatedActor:
    """FastAPI dependency resolving the authenticated actor from header or cookie."""
    token = x_horizon_session or horizon_session
    return resolve_session(db, token)


def require_owner(
    actor: AuthenticatedActor = Depends(get_current_actor),
) -> AuthenticatedActor:
    """Require an authenticated business owner."""
    if actor.role != "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Owner role is required for this operation.",
        )
    return actor


def require_lender(
    actor: AuthenticatedActor = Depends(get_current_actor),
) -> AuthenticatedActor:
    """Require an authenticated lender."""
    if actor.role != "lender":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Lender role is required for this operation.",
        )
    return actor
