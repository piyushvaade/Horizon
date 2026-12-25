"""Tests for Phase 8 role-aware LangChain financial tools (no Gemini API calls)."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.ai.tools.financial_tools import build_role_aware_tools
from app.db.database import get_session_factory
from app.security.auth_service import AuthenticatedActor

OWNER = AuthenticatedActor(
    session_id="owner-s",
    user_id=1,
    business_id=1,
    business_name="Shree Ganesh Polymers",
    role="owner",
    display_name="Mr. Kulkarni",
    email="kulkarni@shreeganeshpolymers.in",
)

LENDER = AuthenticatedActor(
    session_id="lender-s",
    user_id=2,
    business_id=1,
    business_name="Shree Ganesh Polymers",
    role="lender",
    display_name="Ms. Iyer",
    email="iyer@horizonlending.in",
)


def test_all_16_tools_work_for_owner_without_gemini() -> None:
    """Every tool in the registry executes cleanly for the owner."""
    with get_session_factory()() as db:
        tools = build_role_aware_tools(db, OWNER)
        assert len(tools) == 19

        assert tools["get_business_overview"].invoke({})["data"]["total_revenue_excl_gst"] == 65578062.5
        assert len(tools["get_monthly_revenue"].invoke({})["data"]["monthly_sales"]) == 12
        assert tools["get_sales_decline_analysis"].invoke({})["data"]["first_recovery_month"] == "2026-08"
        assert tools["get_receivables_summary"].invoke({})["data"]["total_receivables"] == 10577473.39
        assert len(tools["get_collection_priority"].invoke({})["data"]["customers"]) == 5
        assert len(tools["get_receivables_ageing"].invoke({})["data"]["ageing_buckets"]) == 4
        assert tools["get_customer_concentration"].invoke({"top_n": 3})["data"]["top_n_share_percent"] == 47.92
        assert tools["get_payment_behaviour"].invoke({})["data"]["average_payment_days"] == 41.17
        assert tools["get_expenses_breakdown"].invoke({})["data"]["total_operating_expenses"] == 18723264.0
        assert tools["get_cash_flow_summary"].invoke({})["data"]["closing_balance"] == 6738694.35
        assert tools["get_existing_debt_summary"].invoke({})["data"]["remaining_principal"] == 1480000.0
        assert tools["assess_proposed_loan_affordability"].invoke(
            {"loan_amount": 4500000, "annual_interest_rate": 12, "tenure_months": 36}
        )["data"]["estimated_dscr"] == 1.73
        assert tools["get_credit_assessment"].invoke({})["data"]["recommendation"] == "CONDITIONAL"
        assert "permissions" in tools["get_sharing_status"].invoke({})["data"]
        assert len(tools["get_missing_information"].invoke({})["data"]["missing_documents"]) >= 3
        assert len(
            tools["get_authorized_source_evidence"].invoke({"metric_name": "revenue", "limit": 3})["data"]["supporting_records"]
        ) == 3


def test_lender_default_deny_and_argument_validation() -> None:
    """Lender receives restricted/insufficient_data when permissions are off; invalid args fail."""
    with get_session_factory()() as db:
        tools = build_role_aware_tools(db, LENDER)

        assert tools["get_monthly_revenue"].invoke({})["status"] == "restricted"
        assert tools["get_cash_flow_summary"].invoke({})["status"] == "restricted"
        assert tools["get_credit_assessment"].invoke({})["status"] == "insufficient_data"
        assert (
            tools["get_authorized_source_evidence"].invoke({"metric_name": "revenue"})["status"]
            == "restricted"
        )

        with pytest.raises(ValidationError):
            tools["assess_proposed_loan_affordability"].invoke(
                {"loan_amount": -100, "annual_interest_rate": 12, "tenure_months": 36}
            )
