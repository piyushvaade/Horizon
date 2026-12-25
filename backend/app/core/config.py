"""Environment-based application configuration via Pydantic Settings."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url

BACKEND_ROOT = Path(__file__).resolve().parents[2]
ENV_FILE_PATH = BACKEND_ROOT / ".env"


class Settings(BaseSettings):
    """Typed runtime settings loaded exclusively from environment / .env."""

    model_config = SettingsConfigDict(
        env_file=ENV_FILE_PATH,
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application
    app_name: str = "Horizon API"
    app_version: str = "0.1.0"
    app_env: str = "development"
    log_level: str = "INFO"

    # MySQL Database (no hardcoded credentials; must be supplied via env / .env)
    database_url: str = Field(
        default="",
        description="SQLAlchemy 2.x MySQL URL (mysql+pymysql://...)",
    )
    db_echo: bool = False
    db_pool_size: int = Field(default=5, ge=1, le=50)
    db_max_overflow: int = Field(default=10, ge=0, le=100)
    db_connect_timeout: int = Field(default=5, ge=1, le=60)

    # Frontend CORS
    frontend_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Reporting metadata defaults
    default_currency: str = "INR"
    reporting_period_start: str = "2025-12-01"
    reporting_period_end: str = "2026-11-29"
    data_source_label: str = "Tally XML"

    # Gemini AI (Phase 7)
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-2.5-flash"

    # Tally XML Document Loader
    tally_xml_path: str = "data/shree_ganesh_polymers_tally.xml"

    # Demo Auth (Phase 2)
    demo_auth_enabled: bool = True
    session_secret_key: str = ""
    session_cookie_name: str = "horizon_session"
    session_cookie_secure: bool = False
    session_ttl_minutes: int = Field(default=480, ge=5, le=10080)

    @field_validator("log_level")
    @classmethod
    def normalize_log_level(cls, value: str) -> str:
        allowed = {"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"}
        upper = value.strip().upper()
        if upper not in allowed:
            raise ValueError(f"LOG_LEVEL must be one of {sorted(allowed)}.")
        return upper

    @field_validator("database_url")
    @classmethod
    def validate_mysql_url(cls, value: str) -> str:
        trimmed = value.strip()
        if not trimmed:
            return trimmed
        # Never allow silent fallback to SQLite
        if trimmed.lower().startswith("sqlite"):
            raise ValueError("SQLite is not permitted; configure a MySQL DATABASE_URL.")
        if trimmed.lower().startswith("jdbc:"):
            raise ValueError(
                "DATABASE_URL must use SQLAlchemy format (mysql+pymysql://...), not JDBC."
            )
        parsed = make_url(trimmed)
        if not parsed.drivername.startswith("mysql"):
            raise ValueError("DATABASE_URL must target MySQL (e.g. mysql+pymysql://...).")
        return trimmed

    @property
    def cors_origins(self) -> list[str]:
        """Parse comma-separated CORS origins cleanly."""
        return [origin.strip() for origin in self.frontend_origins.split(",") if origin.strip()]

    @property
    def resolved_tally_xml_path(self) -> Path:
        """Resolve TALLY_XML_PATH relative to the repository root if not absolute."""
        p = Path(self.tally_xml_path)
        if p.is_absolute():
            return p
        return (BACKEND_ROOT.parent / p).resolve()

    @property
    def safe_database_summary(self) -> dict[str, str | None]:
        """Return non-sensitive database metadata without user/password/query."""
        if not self.database_url:
            return {"configured": "false", "dialect": None, "database": None}
        parsed = make_url(self.database_url)
        return {
            "configured": "true",
            "dialect": parsed.get_backend_name(),
            "database": parsed.database,
        }


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()
