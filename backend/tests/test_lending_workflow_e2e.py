"""End-to-end tests for loan application lifecycle, custom document requests, messaging, and notifications."""

from __future__ import annotations

from fastapi.testclient import TestClient


def _create_session(client: TestClient, role: str) -> dict[str, str]:
    res = client.post("/api/session/demo", json={"role": role})
    assert res.status_code == 200, res.text
    session_id = res.json()["data"]["session_id"]
    return {"X-Horizon-Role": role, "X-Horizon-Session": session_id}


def test_full_lending_lifecycle_e2e(client: TestClient) -> None:
    owner_headers = _create_session(client, "owner")
    lender_headers = _create_session(client, "lender")

    # 1. Owner submits loan application
    create_res = client.post(
        "/api/loan-applications",
        headers=owner_headers,
        json={
            "requested_amount": 4500000,
            "loan_purpose": "New Moulding Machine",
            "requested_tenure_months": 36,
            "owner_remarks": "Expansion capacity",
        },
    )
    assert create_res.status_code == 201, create_res.text
    app_data = create_res.json()["data"]
    app_id = app_data["id"]
    assert app_data["status"] == "SUBMITTED"

    # 2. Lender sees application and notification
    lender_list = client.get("/api/loan-applications", headers=lender_headers)
    assert lender_list.status_code == 200
    assert any(a["id"] == app_id for a in lender_list.json()["data"])

    lender_notifs = client.get("/api/notifications", headers=lender_headers)
    assert lender_notifs.status_code == 200
    assert any(
        n["related_application_id"] == app_id and n["notification_type"] == "APPLICATION_SUBMITTED"
        for n in lender_notifs.json()["data"]
    )

    # 3. Lender starts reviewing
    review_res = client.patch(
        f"/api/loan-applications/{app_id}/status",
        headers=lender_headers,
        json={
            "new_status": "UNDER_REVIEW",
            "owner_visible_remarks": "Initial review started.",
            "lender_internal_notes": "Confidential risk note",
        },
    )
    assert review_res.status_code == 200, review_res.text
    assert review_res.json()["data"]["status"] == "UNDER_REVIEW"

    # 4. Owner sees UNDER_REVIEW and never sees lender_internal_notes
    owner_detail = client.get(f"/api/loan-applications/{app_id}", headers=owner_headers)
    assert owner_detail.status_code == 200
    assert owner_detail.json()["data"]["status"] == "UNDER_REVIEW"
    assert owner_detail.json()["data"]["lender_internal_notes"] is None

    # 5. Lender requests custom document: Last 12 months bank statements
    doc_req_res = client.post(
        f"/api/loan-applications/{app_id}/document-requests",
        headers=lender_headers,
        json={
            "document_type": "custom",
            "custom_document_title": "Last 12 months bank statements",
            "reason": "Required to verify cash flow and repayment capacity.",
            "reporting_period": "Last 12 months",
            "priority": "HIGH",
        },
    )
    assert doc_req_res.status_code == 201, doc_req_res.text
    req_id = doc_req_res.json()["data"]["id"]
    assert doc_req_res.json()["data"]["display_title"] == "Last 12 months bank statements"

    # 6. Owner receives notification and system chat message
    conv_res = client.get(
        f"/api/loan-applications/{app_id}/conversation", headers=owner_headers
    )
    assert conv_res.status_code == 200
    conv_id = conv_res.json()["data"]["id"]

    msgs_res = client.get(
        f"/api/conversations/{conv_id}/messages", headers=owner_headers
    )
    assert msgs_res.status_code == 200
    assert any(
        m["sender_role"] == "system" and "Last 12 months bank statements" in m["body"]
        for m in msgs_res.json()["data"]
    )

    # 7 & 8. Owner sends clarification message, Lender replies
    send_owner = client.post(
        f"/api/conversations/{conv_id}/messages",
        headers=owner_headers,
        json={"body": "Should I upload all 3 bank accounts?", "related_document_request_id": req_id},
    )
    assert send_owner.status_code == 201
    assert send_owner.json()["data"]["sender_role"] == "owner"

    send_lender = client.post(
        f"/api/conversations/{conv_id}/messages",
        headers=lender_headers,
        json={"body": "Yes, primary operating account is sufficient."},
    )
    assert send_lender.status_code == 201
    assert send_lender.json()["data"]["sender_role"] == "lender"

    # 9. Owner uploads document
    upload_res = client.post(
        f"/api/document-requests/{req_id}/submit",
        headers=owner_headers,
        files={"files": ("bank_stmt_v1.pdf", b"%PDF-1.4 test content", "application/pdf")},
        data={"submission_remarks": "Uploaded primary account"},
    )
    assert upload_res.status_code == 200, upload_res.text
    assert upload_res.json()["data"]["status"] == "SUBMITTED"
    sub_v1_id = upload_res.json()["data"]["submissions"][0]["id"]

    # Private download works for lender
    dl_res = client.get(f"/api/documents/{sub_v1_id}/download", headers=lender_headers)
    assert dl_res.status_code == 200
    assert dl_res.content == b"%PDF-1.4 test content"

    # 11. Lender requests resubmission with mandatory reason
    resub_res = client.post(
        f"/api/document-requests/{req_id}/review",
        headers=lender_headers,
        json={"action": "RESUBMISSION_REQUIRED", "remarks": "Last 2 months missing"},
    )
    assert resub_res.status_code == 200
    assert resub_res.json()["data"]["status"] == "RESUBMISSION_REQUIRED"

    # 12. Owner resubmits (version 2 preserved)
    upload_v2 = client.post(
        f"/api/document-requests/{req_id}/submit",
        headers=owner_headers,
        files={"files": ("bank_stmt_v2.pdf", b"%PDF-1.4 full 12m", "application/pdf")},
    )
    assert upload_v2.status_code == 200
    assert len(upload_v2.json()["data"]["submissions"]) == 2

    # 13 & 14. Lender verifies document -> application returns to UNDER_REVIEW
    verify_res = client.post(
        f"/api/document-requests/{req_id}/review",
        headers=lender_headers,
        json={"action": "VERIFIED", "remarks": "All 12 months verified"},
    )
    assert verify_res.status_code == 200
    assert verify_res.json()["data"]["status"] == "VERIFIED"

    # 15 & 16. Lender approves application with valid loan terms
    approve_res = client.post(
        f"/api/loan-applications/{app_id}/decision",
        headers=lender_headers,
        json={
            "decision": "APPROVED",
            "approved_amount": 4000000,
            "annual_interest_rate": 11.5,
            "approved_tenure_months": 36,
            "owner_visible_remarks": "Approved subject to standard terms.",
        },
    )
    assert approve_res.status_code == 200, approve_res.text
    approved = approve_res.json()["data"]
    assert approved["status"] == "APPROVED"
    assert float(approved["estimated_emi"]) > 0

    # Duplicate decision is blocked
    dup_res = client.post(
        f"/api/loan-applications/{app_id}/decision",
        headers=lender_headers,
        json={"decision": "REJECTED", "rejection_reason": "Too late"},
    )
    assert dup_res.status_code == 409


def test_rejection_invalid_transitions_and_auth_guards(client: TestClient) -> None:
    owner_headers = _create_session(client, "owner")
    lender_headers = _create_session(client, "lender")

    create_res = client.post(
        "/api/loan-applications",
        headers=owner_headers,
        json={"requested_amount": 1000000, "loan_purpose": "Working Capital"},
    )
    app_id = create_res.json()["data"]["id"]

    # Owner cannot approve/reject
    unauth_dec = client.post(
        f"/api/loan-applications/{app_id}/decision",
        headers=owner_headers,
        json={"decision": "REJECTED", "rejection_reason": "Self reject"},
    )
    assert unauth_dec.status_code == 403

    # Invalid transition: SUBMITTED -> APPROVED directly is not allowed
    invalid_trans = client.post(
        f"/api/loan-applications/{app_id}/decision",
        headers=lender_headers,
        json={
            "decision": "APPROVED",
            "approved_amount": 1000000,
            "annual_interest_rate": 12,
            "approved_tenure_months": 24,
        },
    )
    assert invalid_trans.status_code == 409

    # Rejection requires mandatory reason
    missing_reason = client.post(
        f"/api/loan-applications/{app_id}/decision",
        headers=lender_headers,
        json={"decision": "REJECTED"},
    )
    assert missing_reason.status_code == 422

    # Valid rejection
    reject_res = client.post(
        f"/api/loan-applications/{app_id}/decision",
        headers=lender_headers,
        json={"decision": "REJECTED", "rejection_reason": "Insufficient DSCR"},
    )
    assert reject_res.status_code == 200
    assert reject_res.json()["data"]["status"] == "REJECTED"
