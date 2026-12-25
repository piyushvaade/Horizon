"""Pydantic v2 schemas for POST /api/chat matching docs/API_CONTRACT.md (A23)."""

from __future__ import annotations

from typing import Optional, Union

from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    """A23 — POST /api/chat request body."""

    session_id: str = Field(min_length=1, max_length=128)
    question: str = Field(min_length=1, max_length=2000)


class ChatResponseData(BaseModel):
    """A23 — POST /api/chat response data."""

    answer: str
    metrics: dict[str, Union[float, int, str, None]] = Field(default_factory=dict)
    sources: list[str] = Field(default_factory=list)
    suggested_questions: list[str] = Field(default_factory=list)
    missing_permissions: list[str] = Field(default_factory=list)
    assumptions: list[str] = Field(default_factory=list)
    status: str = "ok"
    model_used: Optional[str] = None
