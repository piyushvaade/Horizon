"""Role-aware, permission-enforced LangChain financial tools."""

from __future__ import annotations

from decimal import Decimal
from typing import Any, Literal, Optional

from langchain_core.tools import StructuredTool
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import RestrictedAccessError
from app.models.lending import (
    ApplicationStatusHistoryModel,
    DocumentRequestModel,
    LoanApplicationModel,
)
from app.security.auth_service import AuthenticatedActor
from app.security.permissions import (
    anonymize_customer_name,
    get_lender_permissions,
    require_category,
    sanitize_sources,
)
from app.services.credit_service import (
    assess_creditworthiness,
    assess_loan_affordability,
)
from app.services.knowledge_graph import trace_metric_supporting_records
from app.services.operations_service import (
    analyze_cash_flow,
    analyze_existing_debt,
    analyze_expenses_and_purchases,
)
from app.services.receivables_service import (
    analyze_customer_receivables,
    get_customer_concentration,
)
from app.services.revenue_service import (
    analyze_june_july_sales_decline,
    get_revenue_overview,
)


class EmptyToolInput(BaseModel):
    """Input schema for parameterless financial tools."""


class TopNToolInput(BaseModel):
    """Input schema for top-N concentration queries."""

    top_n: int = Field(default=3, ge=1, le=20)


class LoanAffordabilityToolInput(BaseModel):
    """Input schema for proposed loan affordability calculations."""

    loan_amount: float = Field(default=4500000.0, gt=0)
    annual_interest_rate: float = Field(default=12.0, ge=0, le=50)
    tenure_months: int = Field(default=36, ge=1, le=360)


class SourceEvidenceToolInput(BaseModel):
    """Input schema for tracing supporting source records."""

    metric_name: Literal[
        "revenue", "receivables", "existing_debt", "expenses", "payables"
    ]
    limit: int = Field(default=5, ge=1, le=20)


class LoanApplicationsToolInput(BaseModel):
    """Input schema for listing authorized loan applications."""

    status_filter: Optional[str] = Field(default=None, max_length=32)
    limit: int = Field(default=10, ge=1, le=50)


class LoanApplicationDetailToolInput(BaseModel):
    """Input schema for retrieving a single authorized loan application."""

    application_id: Optional[int] = Field(default=None, ge=1)
    reference_number: Optional[str] = Field(default=None, max_length=32)


class DocumentRequestsToolInput(BaseModel):
    """Input schema for retrieving authorized document requests."""

    application_id: Optional[int] = Field(default=None, ge=1)
    status_filter: Optional[str] = Field(default=None, max_length=32)


def _restricted(category: str) -> dict[str, Any]:
    return {
        "status": "restricted",
        "required_permission": category,
        "message": f"Access to '{category}' is restricted by the business owner.",
        "data": None,
        "sources": [],
    }


def _ok(
    data: Any,
    assumptions: list[str] | None = None,
    sources: list[str] | None = None,
) -> dict[str, Any]:
    return {
        "status": "ok",
        "unit": "INR",
        "reporting_period": "2025-12-01 to 2026-11-29",
        "data": data,
        "assumptions": assumptions or [],
        "sources": sources or [],
    }


def build_role_aware_tools(
    db: Session,
    actor: AuthenticatedActor,
) -> dict[str, StructuredTool]:
    """Build a role-aware registry of read-only financial tools bound to trusted actor."""

    def _perms() -> dict[str, bool]:
        return get_lender_permissions(db, actor.business_id)

    def _guard(category: str) -> dict[str, Any] | None:
        try:
            require_category(actor, _perms(), category)
            return None
        except RestrictedAccessError:
            return _restricted(category)

    def tool_business_overview() -> dict[str, Any]:
        perms = _perms()
        if actor.role == "owner":
            rev = get_revenue_overview(db, actor.business_id)
            exp = analyze_expenses_and_purchases(db, actor.business_id)
            rec = analyze_customer_receivables(db, actor.business_id)
            cf = analyze_cash_flow(db, actor.business_id)
            debt = analyze_existing_debt(db, actor.business_id)
            return _ok(
                {
                    "business_name": actor.business_name,
                    "total_revenue_excl_gst": float(rev.total_revenue_excl_gst),
                    "operating_expenses": float(exp.total_operating_expenses),
                    "total_receivables": float(rec.total_ledger_receivables),
                    "total_payables": float(exp.total_supplier_payables),
                    "cash_balance": float(cf.closing_total_cash_and_bank),
                    "existing_debt": float(debt.remaining_principal),
                }
            )
        # Lender: only include authorized categories
        out: dict[str, Any] = {"business_name": actor.business_name}
        restricted_fields: list[str] = []
        if perms.get("revenue_summary"):
            out["total_revenue_excl_gst"] = float(
                get_revenue_overview(db, actor.business_id).total_revenue_excl_gst
            )
        else:
            restricted_fields.append("revenue_summary")
        if perms.get("receivables_summary"):
            out["total_receivables"] = float(
                analyze_customer_receivables(db, actor.business_id).total_ledger_receivables
            )
        else:
            restricted_fields.append("receivables_summary")
        if perms.get("existing_debt"):
            out["existing_debt"] = float(
                analyze_existing_debt(db, actor.business_id).remaining_principal
            )
        else:
            restricted_fields.append("existing_debt")
        out["restricted_fields"] = restricted_fields
        return _ok(out)

    def tool_monthly_revenue() -> dict[str, Any]:
        if err := _guard("revenue_summary"):
            return err
        rev = get_revenue_overview(db, actor.business_id)
        return _ok(
            {
                "average_monthly_revenue": float(rev.average_monthly_revenue or 0),
                "revenue_volatility_percent": float(rev.revenue_volatility_percent or 0),
                "monthly_sales": [
                    {
                        "month": m.month,
                        "revenue": float(m.revenue_excl_gst),
                        "growth_percent": (
                            float(m.growth_percent)
                            if m.growth_percent is not None
                            else None
                        ),
                    }
                    for m in rev.monthly_sales
                ],
            },
            sources=sanitize_sources(rev.metadata.sample_sources, _perms()),
        )

    def tool_sales_decline() -> dict[str, Any]:
        if err := _guard("revenue_summary"):
            return err
        perms = _perms()
        dec = analyze_june_july_sales_decline(db, actor.business_id)
        hide_id = actor.role == "lender" and not perms.get("customer_identities", False)
        return _ok(
            {
                "may_revenue": float(dec.may_revenue),
                "june_revenue": float(dec.june_revenue),
                "july_revenue": float(dec.july_revenue),
                "may_to_june_change_percent": float(dec.may_to_june_change_percent or 0),
                "recovered_above_may_baseline": dec.recovered_above_may_baseline,
                "first_recovery_month": dec.first_recovery_month,
                "top_customer_drops": [
                    {
                        "customer": (
                            anonymize_customer_name(idx) if hide_id else c.customer_name
                        ),
                        "variance_amount": float(c.variance_vs_may_amount),
                    }
                    for idx, c in enumerate(dec.customer_contributions[:3])
                ],
            },
            assumptions=dec.missing_evidence,
        )

    def tool_receivables() -> dict[str, Any]:
        if err := _guard("receivables_summary"):
            return err
        rec = analyze_customer_receivables(db, actor.business_id)
        return _ok(
            {
                "total_receivables": float(rec.total_ledger_receivables),
                "outstanding_invoice_count": rec.outstanding_invoice_count,
                "oldest_unpaid_invoice_age_days": rec.oldest_unpaid_invoice_age_days,
            },
            assumptions=rec.assumptions,
            sources=sanitize_sources(rec.sources, _perms()),
        )

    def tool_collection_priority() -> dict[str, Any]:
        if err := _guard("receivables_summary"):
            return err
        perms = _perms()
        rec = analyze_customer_receivables(db, actor.business_id)
        hide_id = actor.role == "lender" and not perms.get("customer_identities", False)
        return _ok(
            {
                "customers": [
                    {
                        "customer": (
                            anonymize_customer_name(idx) if hide_id else c.customer_name
                        ),
                        "outstanding": float(c.net_ledger_receivable),
                        "priority": c.collection_priority.value,
                        "reason": c.priority_reason,
                    }
                    for idx, c in enumerate(rec.customers[:5])
                ]
            }
        )

    def tool_receivables_ageing() -> dict[str, Any]:
        if err := _guard("receivables_summary"):
            return err
        rec = analyze_customer_receivables(db, actor.business_id)
        return _ok(
            {
                "total_receivables": float(rec.total_ledger_receivables),
                "ageing_buckets": [
                    {
                        "bucket": b.bucket,
                        "amount": float(b.amount),
                        "invoice_count": b.invoice_count,
                        "share_percent": float(b.share_percent or 0),
                    }
                    for b in rec.ageing_buckets
                ],
            },
            assumptions=rec.assumptions,
        )

    def tool_customer_concentration(top_n: int = 3) -> dict[str, Any]:
        if err := _guard("customer_concentration"):
            return err
        perms = _perms()
        conc = get_customer_concentration(db, actor.business_id, top_n=top_n)
        hide_id = actor.role == "lender" and not perms.get("customer_identities", False)
        return _ok(
            {
                "top_n_share_percent": float(conc.top_n_share_percent or 0),
                "identities_shared": not hide_id,
                "customers": [
                    {
                        "display_name": (
                            anonymize_customer_name(idx) if hide_id else c.customer_name
                        ),
                        "revenue": float(c.revenue_excl_gst),
                        "share_percent": float(c.revenue_share_percent or 0),
                    }
                    for idx, c in enumerate(conc.top_customers)
                ],
            }
        )

    def tool_payment_behaviour() -> dict[str, Any]:
        if err := _guard("receivables_summary"):
            return err
        rec = analyze_customer_receivables(db, actor.business_id)
        return _ok(
            {
                "average_payment_days": float(rec.average_payment_days or 0),
                "oldest_unpaid_invoice_age_days": rec.oldest_unpaid_invoice_age_days,
            },
            assumptions=rec.assumptions,
        )

    def tool_expenses() -> dict[str, Any]:
        if err := _guard("expense_details"):
            return err
        exp = analyze_expenses_and_purchases(db, actor.business_id)
        return _ok(
            {
                "total_operating_expenses": float(exp.total_operating_expenses),
                "categories": [
                    {"category": c.category, "amount": float(c.amount)}
                    for c in exp.categories
                ],
            },
            assumptions=exp.assumptions,
        )

    def tool_cash_flow() -> dict[str, Any]:
        if err := _guard("cash_flow_summary"):
            return err
        cf = analyze_cash_flow(db, actor.business_id)
        return _ok(
            {
                "opening_balance": float(cf.opening_total_cash_and_bank),
                "closing_balance": float(cf.closing_total_cash_and_bank),
                "total_inflow": float(cf.total_inflow),
                "total_outflow": float(cf.total_outflow),
                "operating_cash_flow_estimate": float(
                    cf.operating_cash_flow_estimate or 0
                ),
            },
            assumptions=cf.assumptions,
        )

    def tool_existing_debt() -> dict[str, Any]:
        if err := _guard("existing_debt"):
            return err
        debt = analyze_existing_debt(db, actor.business_id)
        return _ok(
            {
                "loan_ledger_name": debt.loan_ledger_name,
                "opening_principal": float(debt.opening_principal),
                "principal_repaid": float(debt.principal_repaid),
                "interest_paid": float(debt.interest_paid),
                "remaining_principal": float(debt.remaining_principal),
                "average_monthly_debt_service": float(
                    debt.average_monthly_debt_service or 0
                ),
            },
            assumptions=debt.assumptions,
        )

    def tool_loan_affordability(
        loan_amount: float = 4500000.0,
        annual_interest_rate: float = 12.0,
        tenure_months: int = 36,
    ) -> dict[str, Any]:
        if err := _guard("cash_flow_summary"):
            return err
        res = assess_loan_affordability(
            db,
            actor.business_id,
            loan_amount=Decimal(str(loan_amount)),
            annual_interest_rate_percent=Decimal(str(annual_interest_rate)),
            tenure_months=tenure_months,
        )
        return _ok(
            {
                "new_monthly_emi": float(res.new_monthly_emi),
                "combined_monthly_debt_service": float(
                    res.combined_monthly_debt_service
                ),
                "estimated_monthly_cash_available": float(
                    res.estimated_monthly_cash_available or 0
                ),
                "estimated_dscr": float(res.estimated_dscr or 0),
                "assessment": res.assessment.value,
            },
            assumptions=res.assumptions,
        )

    def tool_credit_assessment() -> dict[str, Any]:
        perms = _perms()
        if actor.role == "lender":
            for cat in ("revenue_summary", "existing_debt", "cash_flow_summary"):
                if not perms.get(cat, False):
                    return {
                        "status": "insufficient_data",
                        "required_permission": cat,
                        "message": f"Cannot complete credit assessment without '{cat}'.",
                        "data": None,
                    }
        credit = assess_creditworthiness(db, actor.business_id)
        return _ok(
            {
                "recommendation": credit.recommendation.value,
                "estimated_dscr": float(credit.supporting_metrics.estimated_dscr or 0),
                "strengths": credit.financial_strengths,
                "risks": credit.key_risks,
                "conditions": credit.suggested_conditions,
            },
            assumptions=credit.assumptions_and_limitations,
        )

    def tool_sharing_status() -> dict[str, Any]:
        perms = _perms()
        return _ok(
            {
                "permissions": perms,
                "enabled_categories": [k for k, v in perms.items() if v],
                "restricted_categories": [k for k, v in perms.items() if not v],
            }
        )

    def tool_missing_information() -> dict[str, Any]:
        credit = assess_creditworthiness(db, actor.business_id)
        return _ok({"missing_documents": credit.missing_information})

    def tool_source_evidence(metric_name: str, limit: int = 5) -> dict[str, Any]:
        try:
            sources = trace_metric_supporting_records(db, actor, metric_name, limit=limit)
            return _ok({"metric": metric_name, "supporting_records": sources}, sources=sources)
        except RestrictedAccessError as exc:
            return _restricted(getattr(exc, "required_permission", metric_name))

    def tool_loan_applications(
        status_filter: Optional[str] = None, limit: int = 10
    ) -> dict[str, Any]:
        stmt = select(LoanApplicationModel)
        if actor.role == "owner":
            stmt = stmt.where(LoanApplicationModel.owner_user_id == actor.user_id)
        else:
            stmt = stmt.where(LoanApplicationModel.assigned_lender_id == actor.user_id)
        if status_filter:
            stmt = stmt.where(LoanApplicationModel.status == status_filter.strip().upper())
        rows = db.scalars(
            stmt.order_by(LoanApplicationModel.updated_at.desc()).limit(limit)
        ).all()
        return _ok(
            {
                "applications": [
                    {
                        "id": r.id,
                        "reference_number": r.reference_number,
                        "requested_amount": float(r.requested_amount),
                        "loan_purpose": r.loan_purpose,
                        "status": r.status,
                        "submitted_at": r.submitted_at.isoformat(),
                    }
                    for r in rows
                ]
            },
            sources=["mysql:loan_applications"],
        )

    def tool_loan_application_details(
        application_id: Optional[int] = None, reference_number: Optional[str] = None
    ) -> dict[str, Any]:
        stmt = select(LoanApplicationModel)
        if actor.role == "owner":
            stmt = stmt.where(LoanApplicationModel.owner_user_id == actor.user_id)
        else:
            stmt = stmt.where(LoanApplicationModel.assigned_lender_id == actor.user_id)
        if application_id is not None:
            stmt = stmt.where(LoanApplicationModel.id == application_id)
        elif reference_number:
            stmt = stmt.where(LoanApplicationModel.reference_number == reference_number.strip())
        else:
            stmt = stmt.order_by(LoanApplicationModel.updated_at.desc()).limit(1)
        app_row = db.scalar(stmt)
        if app_row is None:
            return _ok({"application": None, "message": "No matching authorized loan application found."})
        history = db.scalars(
            select(ApplicationStatusHistoryModel)
            .where(ApplicationStatusHistoryModel.application_id == app_row.id)
            .order_by(ApplicationStatusHistoryModel.created_at.asc())
        ).all()
        detail: dict[str, Any] = {
            "id": app_row.id,
            "reference_number": app_row.reference_number,
            "requested_amount": float(app_row.requested_amount),
            "loan_purpose": app_row.loan_purpose,
            "status": app_row.status,
            "lender_owner_visible_remarks": app_row.lender_owner_visible_remarks,
            "approved_amount": float(app_row.approved_amount) if app_row.approved_amount else None,
            "annual_interest_rate": float(app_row.annual_interest_rate) if app_row.annual_interest_rate else None,
            "approved_tenure_months": app_row.approved_tenure_months,
            "estimated_emi": float(app_row.estimated_emi) if app_row.estimated_emi else None,
            "approval_conditions": app_row.approval_conditions,
            "rejection_reason": app_row.rejection_reason,
            "status_history": [
                {
                    "previous_status": h.previous_status,
                    "new_status": h.new_status,
                    "changed_by_role": h.changed_by_role,
                    "reason_or_remarks": h.reason_or_remarks,
                    "created_at": h.created_at.isoformat(),
                }
                for h in history
            ],
        }
        if actor.role == "lender":
            detail["lender_internal_notes"] = app_row.lender_internal_notes
        return _ok(detail, sources=["mysql:loan_applications", "mysql:application_status_history"])

    def tool_document_requests(
        application_id: Optional[int] = None, status_filter: Optional[str] = None
    ) -> dict[str, Any]:
        app_stmt = select(LoanApplicationModel.id)
        if actor.role == "owner":
            app_stmt = app_stmt.where(LoanApplicationModel.owner_user_id == actor.user_id)
        else:
            app_stmt = app_stmt.where(LoanApplicationModel.assigned_lender_id == actor.user_id)
        if application_id is not None:
            app_stmt = app_stmt.where(LoanApplicationModel.id == application_id)
        auth_app_ids = list(db.scalars(app_stmt).all())
        if not auth_app_ids:
            return _ok({"document_requests": []})
        req_stmt = select(DocumentRequestModel).where(
            DocumentRequestModel.application_id.in_(auth_app_ids)
        )
        if status_filter:
            req_stmt = req_stmt.where(DocumentRequestModel.status == status_filter.strip().upper())
        reqs = db.scalars(req_stmt.order_by(DocumentRequestModel.created_at.desc())).all()
        return _ok(
            {
                "document_requests": [
                    {
                        "id": r.id,
                        "request_code": r.request_code,
                        "application_id": r.application_id,
                        "title": r.custom_document_title or r.document_type,
                        "reason": r.reason,
                        "reporting_period": r.reporting_period,
                        "priority": r.priority,
                        "status": r.status,
                    }
                    for r in reqs
                ]
            },
            sources=["mysql:document_requests"],
        )

    specs = [
        ("get_business_overview", "Get high-level business financial overview.", EmptyToolInput, tool_business_overview),
        ("get_monthly_revenue", "Get monthly revenue (excl. GST) and MoM growth.", EmptyToolInput, tool_monthly_revenue),
        ("get_sales_decline_analysis", "Analyze June and July sales decline and recovery.", EmptyToolInput, tool_sales_decline),
        ("get_receivables_summary", "Get total customer receivables and oldest unpaid invoice age.", EmptyToolInput, tool_receivables),
        ("get_collection_priority", "Get customer collection priority rankings.", EmptyToolInput, tool_collection_priority),
        ("get_receivables_ageing", "Get receivables ageing buckets (0-30, 31-60, 61-90, 90+ days).", EmptyToolInput, tool_receivables_ageing),
        ("get_customer_concentration", "Get top-N customer revenue concentration (excl. GST).", TopNToolInput, tool_customer_concentration),
        ("get_payment_behaviour", "Get weighted average customer payment duration.", EmptyToolInput, tool_payment_behaviour),
        ("get_expenses_breakdown", "Get operating expenses by category (excl. GST and debt).", EmptyToolInput, tool_expenses),
        ("get_cash_flow_summary", "Get opening/closing bank+cash balances and cash flow.", EmptyToolInput, tool_cash_flow),
        ("get_existing_debt_summary", "Get existing term loan balance and debt service.", EmptyToolInput, tool_existing_debt),
        ("assess_proposed_loan_affordability", "Calculate proposed loan EMI, DSCR, and affordability.", LoanAffordabilityToolInput, tool_loan_affordability),
        ("get_credit_assessment", "Get evidence-based credit assessment and conditions.", EmptyToolInput, tool_credit_assessment),
        ("get_sharing_status", "Get current owner-to-lender sharing permission status.", EmptyToolInput, tool_sharing_status),
        ("get_missing_information", "List missing underwriting documents (bank statements, quotations, etc.).", EmptyToolInput, tool_missing_information),
        ("get_authorized_source_evidence", "Trace supporting Tally voucher references for a metric.", SourceEvidenceToolInput, tool_source_evidence),
        ("get_loan_applications", "List authorized loan applications and their current status.", LoanApplicationsToolInput, tool_loan_applications),
        ("get_loan_application_details", "Get full details, status history, and approval/rejection terms for a loan application.", LoanApplicationDetailToolInput, tool_loan_application_details),
        ("get_document_requests", "List document requests and their submission/verification status for authorized applications.", DocumentRequestsToolInput, tool_document_requests),
    ]

    return {
        name: StructuredTool.from_function(
            func=fn,
            name=name,
            description=desc,
            args_schema=schema,
        )
        for name, desc, schema, fn in specs
    }
