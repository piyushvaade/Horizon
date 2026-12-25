"""Structured JSON logging with sensitive-value redaction."""

from __future__ import annotations

import json
import logging
import re
import sys
from datetime import datetime, timezone
from typing import Any

_SENSITIVE_KEY_PATTERNS = re.compile(
    r"(password|passwd|secret|token|api[_-]?key|authorization|cookie|database_url)",
    re.IGNORECASE,
)

_SENSITIVE_VALUE_PATTERNS = [
    # Mask credentials inside URLs such as mysql+pymysql://user:pass@host/db
    (re.compile(r"([a-zA-Z][a-zA-Z0-9+.-]*://[^:\s/]+:)[^@\s]+(@)"), r"\1***\2"),
    # Mask key=value secret assignments
    (
        re.compile(
            r"((?:password|passwd|secret|token|api[_-]?key)\s*[=:]\s*)([^\s,;'\"]+)",
            re.IGNORECASE,
        ),
        r"\1***",
    ),
]


def redact_text(value: str) -> str:
    """Redact credentials and secret tokens from log messages."""
    redacted = value
    for pattern, replacement in _SENSITIVE_VALUE_PATTERNS:
        redacted = pattern.sub(replacement, redacted)
    return redacted


class RedactingJsonFormatter(logging.Formatter):
    """Formats log records as single-line structured JSON with secret redaction."""

    _RESERVED = {
        "name",
        "msg",
        "args",
        "levelname",
        "levelno",
        "pathname",
        "filename",
        "module",
        "exc_info",
        "exc_text",
        "stack_info",
        "lineno",
        "funcName",
        "created",
        "msecs",
        "relativeCreated",
        "thread",
        "threadName",
        "processName",
        "process",
        "message",
        "asctime",
    }

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestamp": datetime.fromtimestamp(record.created, tz=timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": redact_text(record.getMessage()),
        }

        for key, val in record.__dict__.items():
            if key in self._RESERVED or key.startswith("_"):
                continue
            if _SENSITIVE_KEY_PATTERNS.search(key):
                payload[key] = "***"
            elif isinstance(val, str):
                payload[key] = redact_text(val)
            else:
                payload[key] = val

        if record.exc_info:
            payload["exception"] = redact_text(self.formatException(record.exc_info))

        return json.dumps(payload, default=str)


def configure_logging(level: str = "INFO") -> None:
    """Configure root application logger with structured JSON output."""
    root = logging.getLogger()
    root.setLevel(level)

    # Avoid duplicating handlers if called multiple times (e.g. during tests)
    for existing in list(root.handlers):
        root.removeHandler(existing)

    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(RedactingJsonFormatter())
    root.addHandler(handler)

    # Prevent SQLAlchemy/Uvicorn from emitting duplicate unformatted logs
    for noisy in ("uvicorn.access", "sqlalchemy.engine"):
        logger = logging.getLogger(noisy)
        logger.propagate = True
