"""Chat REST endpoint (A23 POST /api/chat) backed by the LangGraph assistant."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.ai.graph.assistant_graph import run_assistant_graph
from app.core.exceptions import RestrictedAccessError
from app.db.database import get_db
from app.schemas.chat import ChatRequest, ChatResponseData
from app.schemas.common import ApiSuccessResponse, ResponseMetadata
from app.security.auth_service import AuthenticatedActor, get_current_actor

router = APIRouter(prefix="/api", tags=["AI Assistant"])


@router.post("/chat", response_model=ApiSuccessResponse[ChatResponseData])
def post_chat(
    payload: ChatRequest,
    actor: AuthenticatedActor = Depends(get_current_actor),
    db: Session = Depends(get_db),
) -> ApiSuccessResponse[ChatResponseData]:
    """A23 — Role-scoped LangGraph AI financial assistant."""
    state = run_assistant_graph(
        db=db,
        actor=actor,
        chat_session_id=payload.session_id,
        question=payload.question,
    )

    if state["route_status"] == "restricted" and not state["metrics"]:
        req_perm = (
            state["missing_permissions"][0]
            if state["missing_permissions"]
            else "owner_only"
        )
        raise RestrictedAccessError(
            message=state["final_answer"]
            or f"Access to '{req_perm}' is restricted by the business owner.",
            required_permission=req_perm,
        )

    return ApiSuccessResponse(
        data=ChatResponseData(
            answer=state["final_answer"],
            metrics=state["metrics"],
            sources=state["source_references"],
            suggested_questions=state["suggested_questions"],
            missing_permissions=state["missing_permissions"],
            assumptions=state["assumptions"],
            status=state["route_status"],
            model_used=state.get("model_used"),
        ),
        metadata=ResponseMetadata(
            period_start="2025-12-01",
            period_end="2026-11-29",
            source="mysql+langgraph",
        ),
    )
