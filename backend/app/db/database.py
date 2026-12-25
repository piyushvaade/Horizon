"""SQLAlchemy 2.x MySQL connection and session dependency management."""

from __future__ import annotations

import logging
from collections.abc import Generator
from functools import lru_cache

from sqlalchemy import Engine, create_engine, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings

logger = logging.getLogger("horizon.db")


class Base(DeclarativeBase):
    """Shared SQLAlchemy 2.x declarative base for all ORM models."""


@lru_cache(maxsize=1)
def get_engine() -> Engine:
    """Create and cache the SQLAlchemy engine targeting MySQL."""
    settings = get_settings()
    if not settings.database_url:
        raise RuntimeError(
            "DATABASE_URL is not configured. Set a MySQL SQLAlchemy URL in backend/.env."
        )

    return create_engine(
        settings.database_url,
        echo=settings.db_echo,
        pool_pre_ping=True,
        pool_size=settings.db_pool_size,
        max_overflow=settings.db_max_overflow,
        connect_args={"connect_timeout": settings.db_connect_timeout},
        future=True,
    )


def get_session_factory() -> sessionmaker[Session]:
    """Return a session factory bound to the configured MySQL engine."""
    return sessionmaker(
        bind=get_engine(),
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
        class_=Session,
    )


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a scoped SQLAlchemy database session."""
    session_factory = get_session_factory()
    db = session_factory()
    try:
        yield db
    finally:
        db.close()


def check_database_connection() -> tuple[bool, str | None]:
    """Run a non-destructive SELECT 1 probe against MySQL without exposing credentials.

    Returns (is_connected, error_category).
    """
    settings = get_settings()
    if not settings.database_url:
        return False, "not_configured"

    try:
        engine = get_engine()
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True, None
    except SQLAlchemyError as exc:
        logger.warning(
            "database_health_check_failed",
            extra={"error_type": type(exc).__name__},
        )
        return False, type(exc).__name__
    except Exception as exc:  # pragma: no cover - defensive guard
        logger.warning(
            "database_health_check_unexpected_error",
            extra={"error_type": type(exc).__name__},
        )
        return False, type(exc).__name__


def dispose_engine() -> None:
    """Cleanly dispose cached engine connections on shutdown."""
    if get_engine.cache_info().currsize > 0:
        get_engine().dispose()
        get_engine.cache_clear()
