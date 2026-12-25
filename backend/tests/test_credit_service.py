"""Tests for Phase 4D loan affordability and evidence-based credit assessment."""

from __future__ import annotations

from decimal import Decimal

import pytest

from app.db.database import get_session_factory
from app.services.credit_models import AffordabilityTier, CreditRecommendation
from app.services.credit_service import (
    _classify_affordability,
    assess_creditworthiness,
    assess_loan_affordability,
    calculate_monthly_emi,
)


def test_emi_standard_and_zero_interest() -> None:
    """Verify standard reducing-balance EMI and zero-interest edge case."""
    emi_12 = calculate_monthly_emi(Decimal("4500000.00"), Decimal("12.00"), 36)
    assert emi_12 == Decimal("149464.39")

    emi_zero = calculate_monthly_emi(Decimal("4500000.00"), Decimal("0.00"), 36)
    assert emi_zero == Decimal("125000.00")


def test_emi_invalid_inputs_raise_value_error() -> None:
    """Verify invalid principal, negative rate, or zero tenure are rejected."""
    with pytest.raises(ValueError):
        calculate_monthly_emi(Decimal("0"), Decimal("12"), 36)
    with pytest.raises(ValueError):
        calculate_monthly_emi(Decimal("4500000"), Decimal("-1"), 36)
    with pytest.raises(ValueError):
        calculate_monthly_emi(Decimal("4500000"), Decimal("12"), 0)


def test_affordability_classification_negative_surplus_and_missing_data() -> None:
    """Verify negative cash surplus -> strained and missing data -> insufficient_data."""
    assert (
        _classify_affordability(Decimal("0.95"), Decimal("-10000.00"))
        == AffordabilityTier.STRAINED
    )
    assert _classify_affordability(None, None) == AffordabilityTier.INSUFFICIENT_DATA


def test_real_dataset_loan_affordability_and_no_double_deduction() -> None:
    """Verify affordability on Shree Ganesh Polymers without double-deducting debt."""
    with get_session_factory()() as session:
        res = assess_loan_affordability(
            session,
            business_id=1,
            loan_amount=Decimal("4500000.00"),
            annual_interest_rate_percent=Decimal("12.00"),
            tenure_months=36,
        )

    assert res.new_monthly_emi == Decimal("149464.39")
    assert res.existing_monthly_debt_service == Decimal("131035.50")
    assert res.combined_monthly_debt_service == Decimal("280499.89")
    assert res.estimated_monthly_cash_available is not None
    assert res.estimated_dscr is not None
    assert res.estimated_dscr > Decimal("1.35")
    assert res.assessment == AffordabilityTier.COMFORTABLE
    assert len(res.sensitivity_matrix) == 9
    assert len(res.downside_scenarios) == 2


def test_real_dataset_credit_assessment_evidence_and_missing_docs() -> None:
    """Verify evidence-based credit assessment requests missing docs and human review."""
    with get_session_factory()() as session:
        credit = assess_creditworthiness(session, business_id=1)

    assert credit.requested_loan_amount == Decimal("4500000.00")
    assert credit.recommendation == CreditRecommendation.CONDITIONAL
    assert credit.subject_to_human_review is True
    assert len(credit.financial_strengths) >= 2
    assert len(credit.key_risks) >= 2
    assert any("bank statements" in m.lower() for m in credit.missing_information)
    assert any("quotation" in m.lower() for m in credit.missing_information)
    assert any("human" in a.lower() for a in credit.assumptions_and_limitations)
