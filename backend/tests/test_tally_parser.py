"""Tests for Tally XML parser: real dataset records and synthetic edge-case fixtures."""

from __future__ import annotations

from datetime import date
from decimal import Decimal
from pathlib import Path

import pytest

from app.ingestion import (
    BalanceSide,
    TallyXMLParseError,
    parse_tally_xml_bytes,
    parse_tally_xml_file,
)

REAL_XML_PATH = Path(__file__).resolve().parents[2] / "data" / "shree_ganesh_polymers_tally.xml"


# ---------------------------------------------------------------------------
# 1. Real Dataset Tests (shree_ganesh_polymers_tally.xml)
# ---------------------------------------------------------------------------


def test_real_dataset_full_parse_and_validation_summary() -> None:
    """Parse the full supplied Tally XML dataset and verify real counts and period."""
    assert REAL_XML_PATH.is_file(), f"Missing dataset at {REAL_XML_PATH}"
    result = parse_tally_xml_file(REAL_XML_PATH)
    report = result.validation_report

    assert result.company.name == "Shree Ganesh Polymers"
    assert report.company_name == "Shree Ganesh Polymers"
    assert report.reporting_period.start_date == date(2025, 12, 1)
    assert report.reporting_period.end_date == date(2026, 11, 29)
    assert report.total_messages == 806

    assert report.voucher_counts_by_type == {
        "Payment": 171,
        "Purchase": 96,
        "Receipt": 230,
        "Sales": 264,
    }
    assert len(result.ledgers) == 34
    assert report.customer_count == 12
    assert report.supplier_count == 4
    assert report.inventory_item_count == 11
    assert report.bill_allocation_count == 678
    assert report.bill_allocation_counts_by_type == {"Agst Ref": 318, "New Ref": 360}
    assert report.unbalanced_voucher_count == 16
    assert report.malformed_record_count == 0
    assert report.duplicate_record_count == 0
    assert report.missing_field_count == 0


def test_real_sales_voucher_no_double_count_and_gst_split() -> None:
    """Verify real Sales voucher separates taxable, GST, and gross without double counting."""
    result = parse_tally_xml_file(REAL_XML_PATH)
    sales = next(
        v
        for v in result.vouchers
        if v.voucher_type == "Sales" and v.voucher_number == "SGP/2512/0001"
    )

    assert sales.voucher_date == date(2025, 12, 6)
    assert sales.party_ledger_name == "Ashoka Auto Components Pvt Ltd"
    assert sales.taxable_amount is not None
    assert sales.gst_breakdown.cgst_amount > Decimal("0")
    assert sales.gst_breakdown.sgst_amount > Decimal("0")
    assert sales.gst_breakdown.total_gst == (
        sales.gst_breakdown.cgst_amount + sales.gst_breakdown.sgst_amount
    )
    assert sales.gross_amount is not None
    assert sales.gross_amount < Decimal("0")  # Debtor debit is negative in Tally XML
    # Taxable (credit +) + GST (credit +) + Gross (debit -) == net_balance_delta (0.01)
    assert (
        sales.taxable_amount + sales.gst_breakdown.total_gst + sales.gross_amount
        == sales.net_balance_delta
    )
    assert sales.net_balance_delta == Decimal("0.01")
    assert sales.is_balanced is False


def test_real_loan_repayment_principal_vs_interest_split() -> None:
    """Verify real loan Payment voucher distinguishes principal from interest."""
    result = parse_tally_xml_file(REAL_XML_PATH)
    loan_vouchers = [v for v in result.vouchers if v.loan_repayment is not None]

    assert len(loan_vouchers) > 0
    first = loan_vouchers[0]
    assert first.voucher_type == "Payment"
    assert first.loan_repayment is not None
    assert first.loan_repayment.principal_amount < Decimal("0")
    assert first.loan_repayment.interest_amount < Decimal("0")
    assert first.loan_repayment.loan_ledgers == ["Term Loan - Sahyadri Co-op Bank"]
    assert first.loan_repayment.interest_ledgers == ["Interest on Term Loan"]
    assert first.is_balanced is True


def test_real_purchase_and_receipt_bill_allocations() -> None:
    """Verify Purchase New Ref and Receipt Agst Ref bill allocations are preserved."""
    result = parse_tally_xml_file(REAL_XML_PATH)
    purchase = next(v for v in result.vouchers if v.voucher_type == "Purchase")
    receipt = next(v for v in result.vouchers if v.voucher_type == "Receipt")

    purchase_bills = [b for e in purchase.ledger_entries for b in e.bill_allocations]
    receipt_bills = [b for e in receipt.ledger_entries for b in e.bill_allocations]

    assert any(b.bill_type == "New Ref" for b in purchase_bills)
    assert any(b.bill_type == "Agst Ref" for b in receipt_bills)
    assert purchase.is_balanced is True
    assert receipt.is_balanced is True


# ---------------------------------------------------------------------------
# 2. Synthetic Edge-Case Fixtures (Clearly Separated from Real Accounting Data)
# ---------------------------------------------------------------------------


def test_synthetic_rejects_xxe_doctype_payload() -> None:
    """Security: parser must reject XML containing DOCTYPE/ENTITY declarations."""
    xxe_xml = b"""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>
<ENVELOPE><BODY><IMPORTDATA><REQUESTDATA></REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>
"""
    with pytest.raises(TallyXMLParseError, match="DOCTYPE or ENTITY"):
        parse_tally_xml_bytes(xxe_xml)


def test_synthetic_rejects_malformed_xml() -> None:
    """Parser must raise TallyXMLParseError on syntactically invalid XML."""
    bad_xml = b"<ENVELOPE><BODY><UNCLOSED></ENVELOPE>"
    with pytest.raises(TallyXMLParseError, match="Malformed Tally XML"):
        parse_tally_xml_bytes(bad_xml)


def test_synthetic_duplicate_voucher_partial_payments_and_on_account() -> None:
    """Synthetic fixture: duplicate voucher numbers, multiple partial Agst Ref, and On Account."""
    synthetic_xml = b"""<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>All Masters</REPORTNAME>
        <STATICVARIABLES><SVCURRENTCOMPANY>Synthetic Test Co</SVCURRENTCOMPANY></STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>
        <TALLYMESSAGE>
          <LEDGER NAME="Test Customer" ACTION="Create">
            <PARENT>Sundry Debtors</PARENT>
            <OPENINGBALANCE>0.00</OPENINGBALANCE>
          </LEDGER>
        </TALLYMESSAGE>
        <TALLYMESSAGE>
          <LEDGER NAME="Test Bank" ACTION="Create">
            <PARENT>Bank Accounts</PARENT>
            <OPENINGBALANCE>-10000.00</OPENINGBALANCE>
          </LEDGER>
        </TALLYMESSAGE>
        <TALLYMESSAGE>
          <VOUCHER VCHTYPE="Receipt" ACTION="Create">
            <DATE>20260401</DATE>
            <VOUCHERTYPENAME>Receipt</VOUCHERTYPENAME>
            <VOUCHERNUMBER>RC-DUP-1</VOUCHERNUMBER>
            <PARTYLEDGERNAME>Test Customer</PARTYLEDGERNAME>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>Test Bank</LEDGERNAME>
              <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
              <AMOUNT>-4000.00</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>Test Customer</LEDGERNAME>
              <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
              <AMOUNT>4000.00</AMOUNT>
              <BILLALLOCATIONS.LIST>
                <NAME>INV-100</NAME>
                <BILLTYPE>Agst Ref</BILLTYPE>
                <AMOUNT>4000.00</AMOUNT>
              </BILLALLOCATIONS.LIST>
            </ALLLEDGERENTRIES.LIST>
          </VOUCHER>
        </TALLYMESSAGE>
        <TALLYMESSAGE>
          <VOUCHER VCHTYPE="Receipt" ACTION="Create">
            <DATE>20260415</DATE>
            <VOUCHERTYPENAME>Receipt</VOUCHERTYPENAME>
            <VOUCHERNUMBER>RC-DUP-1</VOUCHERNUMBER>
            <PARTYLEDGERNAME>Test Customer</PARTYLEDGERNAME>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>Test Bank</LEDGERNAME>
              <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
              <AMOUNT>-6000.00</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>Test Customer</LEDGERNAME>
              <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
              <AMOUNT>6000.00</AMOUNT>
              <BILLALLOCATIONS.LIST>
                <NAME>INV-100</NAME>
                <BILLTYPE>Agst Ref</BILLTYPE>
                <AMOUNT>3500.00</AMOUNT>
              </BILLALLOCATIONS.LIST>
              <BILLALLOCATIONS.LIST>
                <NAME>ADV-1</NAME>
                <BILLTYPE>On Account</BILLTYPE>
                <AMOUNT>2500.00</AMOUNT>
              </BILLALLOCATIONS.LIST>
            </ALLLEDGERENTRIES.LIST>
          </VOUCHER>
        </TALLYMESSAGE>
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>
"""
    result = parse_tally_xml_bytes(synthetic_xml)
    report = result.validation_report

    assert len(result.vouchers) == 2
    assert result.vouchers[0].composite_key == "Receipt::RC-DUP-1#1"
    assert result.vouchers[1].composite_key == "Receipt::RC-DUP-1#2"
    assert report.duplicate_record_count == 1
    assert report.bill_allocation_counts_by_type == {"Agst Ref": 2, "On Account": 1}
    assert result.vouchers[0].ledger_entries[0].side == BalanceSide.DEBIT
    assert result.vouchers[0].ledger_entries[1].side == BalanceSide.CREDIT


def test_synthetic_missing_fields_unsupported_tag_and_journal_voucher() -> None:
    """Synthetic fixture: missing fields, unsupported message tag, and Journal voucher."""
    synthetic_xml = b"""<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <BODY>
    <IMPORTDATA>
      <REQUESTDATA>
        <TALLYMESSAGE>
          <COSTCENTRE NAME="Ignored Master" />
        </TALLYMESSAGE>
        <TALLYMESSAGE>
          <VOUCHER VCHTYPE="Journal" ACTION="Create">
            <VOUCHERTYPENAME>Journal</VOUCHERTYPENAME>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>Depreciation</LEDGERNAME>
              <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
              <AMOUNT>-1000.00</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>Plant &amp; Machinery</LEDGERNAME>
              <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
              <AMOUNT>950.00</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
          </VOUCHER>
        </TALLYMESSAGE>
      </REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>
"""
    result = parse_tally_xml_bytes(synthetic_xml)
    report = result.validation_report
    codes = {i.code for i in report.issues}

    assert report.voucher_counts_by_type == {"Journal": 1}
    assert report.malformed_record_count == 1
    assert report.missing_field_count >= 2
    assert report.unbalanced_voucher_count == 1
    assert "UNSUPPORTED_MESSAGE_TYPE" in codes
    assert "MISSING_VOUCHER_DATE" in codes
    assert "MISSING_VOUCHER_NUMBER" in codes
    assert "SIGN_CONVENTION_MISMATCH" in codes
    assert "UNBALANCED_VOUCHER" in codes
