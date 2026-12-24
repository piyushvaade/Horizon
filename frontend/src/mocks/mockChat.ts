import { getSharingCategoryLabel, SHARING_CATEGORY_LIST } from '../config/permissions';
import type { UserRole } from '../config/routes';
import type { ChatResponseData } from '../types/chat';
import type { LoanAssessmentData } from '../types/financial';
import type { SharingCategory, SharingPermissions } from '../types/permissions';
import {
  DEMO_EXISTING_LOANS,
  DEMO_OVERVIEW,
  DEMO_RECEIVABLES,
  DEMO_SALES_DECLINE,
} from './fixtures';

export type MockChatOutcome =
  | { kind: 'ok'; data: ChatResponseData }
  | { kind: 'restricted'; requiredPermission: SharingCategory; message: string };

/**
 * SYNTHETIC DEMO CHAT RESPONDER — FOR PROTOTYPE DEMONSTRATION ONLY.
 * All production AI answers, tool calls, and source authorization come from
 * the FastAPI + LangGraph + Gemini backend.
 */
export function buildMockChatOutcome(
  role: UserRole,
  question: string,
  permissions: SharingPermissions,
  computeLoan: () => LoanAssessmentData,
): MockChatOutcome {
  const q = question.trim().toLowerCase();
  const missingPermissions = SHARING_CATEGORY_LIST.filter(
    (cat) => !permissions[cat],
  );

  if (role === 'owner') {
    if (q.includes('call first') || q.includes('pending payment') || q.includes('priority')) {
      const highPriority = DEMO_RECEIVABLES.customers.filter(
        (c) => c.collection_priority === 'high',
      );
      return {
        kind: 'ok',
        data: {
          answer:
            '[Synthetic Demo · Owner Assistant] Follow up first with Apex Auto Components Pvt. Ltd. (₹18,50,000 outstanding; oldest unpaid invoice age 74 days) and Narmada Packaging Industries (₹11,50,000 outstanding; oldest unpaid invoice age 96 days). Both are ranked High Priority by backend ageing policy.',
          metrics: {
            high_priority_accounts: highPriority.length,
            apex_auto_outstanding: 1_850_000,
            narmada_packaging_outstanding: 1_150_000,
            total_receivables: DEMO_RECEIVABLES.total_receivables,
          },
          sources: [
            'Synthetic Receivables Ledger (as of 2026-11-29)',
            'Backend Collection Priority Ranking',
          ],
          suggested_questions: [
            'Who owes me money?',
            'Can I afford a INR 45 lakh loan?',
          ],
          missing_permissions: [],
          assumptions: [
            'Synthetic demo response; live prioritization comes from FastAPI.',
          ],
        },
      };
    }

    if (q.includes('who owes') || q.includes('receivable') || q.includes('owe me')) {
      return {
        kind: 'ok',
        data: {
          answer:
            '[Synthetic Demo · Owner Assistant] Customers currently owe ₹64,20,000 across 6 open accounts (11 unpaid/partial invoices). Top balances sit with Apex Auto Components (₹18,50,000), Kaveri Electricals (₹14,80,000), and Narmada Packaging (₹11,50,000).',
          metrics: {
            total_receivables: DEMO_RECEIVABLES.total_receivables,
            open_customer_accounts: DEMO_RECEIVABLES.customers.length,
            top_debtor_outstanding: 1_850_000,
          },
          sources: ['Synthetic Customer Receivables Summary (2026-11-29)'],
          suggested_questions: [
            'Who should I call first for pending payments?',
            'How much existing debt do I have?',
          ],
          missing_permissions: [],
          assumptions: [
            'Invoiced receivables reflect billed amounts minus cash collected to date.',
          ],
        },
      };
    }

    if (q.includes('decline') || q.includes('june') || q.includes('july') || q.includes('sales')) {
      return {
        kind: 'ok',
        data: {
          answer:
            '[Synthetic Demo · Owner Assistant] Monthly invoiced sales contracted in June 2026 (-7.58% MoM to ₹32,90,000) and July 2026 (-7.29% MoM to ₹30,50,000) from the May 2026 level of ₹35,60,000. Voucher comparisons show declines in auto housings and HDPE crates across key buyers; qualitative commercial causes are not recorded in Tally XML vouchers.',
          metrics: {
            may_2026_revenue: 3_560_000,
            june_2026_revenue: 3_290_000,
            july_2026_revenue: 3_050_000,
          },
          sources: DEMO_SALES_DECLINE.sources,
          suggested_questions: [
            'Who owes me money?',
            'Can I afford a INR 45 lakh loan?',
          ],
          missing_permissions: [],
          assumptions: [
            'Tally XML records invoiced quantities and values only; external commercial causes require owner confirmation.',
          ],
        },
      };
    }

    if (q.includes('afford') || q.includes('45 lakh') || q.includes('loan')) {
      const loan = computeLoan();
      return {
        kind: 'ok',
        data: {
          answer:
            `[Synthetic Demo · Owner Assistant] Under illustrative terms (12% p.a. over 60 months), a ₹45,00,000 moulding machine loan carries an estimated monthly EMI of ₹${loan.new_monthly_emi.toLocaleString('en-IN')}. Combined with existing debt service of ₹80,000/month, total repayments of ₹${loan.combined_monthly_debt_service.toLocaleString('en-IN')}/month yield an estimated DSCR of ${loan.estimated_dscr ?? 'N/A'}x.`,
          metrics: {
            proposed_monthly_emi: loan.new_monthly_emi,
            existing_monthly_debt_service: loan.existing_monthly_debt_service,
            combined_monthly_debt_service: loan.combined_monthly_debt_service,
            estimated_dscr: loan.estimated_dscr,
          },
          sources: loan.sources,
          suggested_questions: [
            'How much existing debt do I have?',
            'Who should I call first for pending payments?',
          ],
          missing_permissions: [],
          assumptions: loan.assumptions,
        },
      };
    }

    if (q.includes('existing debt') || q.includes('debt do i have')) {
      return {
        kind: 'ok',
        data: {
          answer:
            '[Synthetic Demo · Owner Assistant] Shree Ganesh Polymers has ₹19,20,000 remaining principal on its existing Sahyadri Co-op machinery term loan, after repaying ₹7,20,000 principal and ₹2,40,000 interest during the period (average ₹80,000/month debt service).',
          metrics: {
            remaining_loan_balance: DEMO_EXISTING_LOANS.remaining_loan_balance,
            principal_repaid: DEMO_EXISTING_LOANS.principal_repaid,
            interest_paid: DEMO_EXISTING_LOANS.interest_paid,
            average_monthly_debt_service:
              DEMO_EXISTING_LOANS.average_monthly_debt_service,
          },
          sources: ['Synthetic Existing Loan Ledger (Dec 2025 – Nov 2026)'],
          suggested_questions: [
            'Can I afford a INR 45 lakh loan?',
            'Who owes me money?',
          ],
          missing_permissions: [],
          assumptions: [
            'Reflects recorded loan ledger balances prior to the proposed ₹45,00,000 facility.',
          ],
        },
      };
    }

    return {
      kind: 'ok',
      data: {
        answer:
          '[Synthetic Demo · Owner Assistant] Shree Ganesh Polymers recorded ₹3,78,00,000 in synthetic annual invoiced revenue, ₹27,70,000 closing cash balance, ₹64,20,000 customer receivables, and ₹19,20,000 existing debt.',
        metrics: {
          total_revenue: DEMO_OVERVIEW.total_revenue,
          cash_balance: DEMO_OVERVIEW.cash_balance,
          total_receivables: DEMO_OVERVIEW.total_receivables,
          existing_debt: DEMO_OVERVIEW.existing_debt,
        },
        sources: ['Synthetic Tally Records (Dec 2025 – Nov 2026)'],
        suggested_questions: [
          'Who should I call first for pending payments?',
          'Why did sales decline in June and July?',
          'Can I afford a INR 45 lakh loan?',
        ],
        missing_permissions: [],
        assumptions: [
          'Synthetic demo response; production answers come exclusively from FastAPI + LangGraph + Gemini.',
        ],
      },
    };
  }

  // LENDER SCOPE — Strictly enforces active sharing permissions
  if (q.includes('revenue') || q.includes('stable')) {
    if (!permissions.revenue_summary) {
      return {
        kind: 'restricted',
        requiredPermission: 'revenue_summary',
        message:
          'Revenue summary is currently restricted by the owner. Request access to evaluate revenue stability.',
      };
    }
    return {
      kind: 'ok',
      data: {
        answer:
          '[Synthetic Demo · Lender Assistant] Authorized revenue averages ₹31,50,000/month across Dec 2025 – Nov 2026 with 9.09% monthly dispersion (CV). Peak revenue occurred in Mar 2026 (₹36,40,000) and trough in Oct 2026 (₹27,30,000), with sequential dips in June (-7.58%) and July (-7.29%).',
        metrics: {
          annual_revenue: DEMO_OVERVIEW.total_revenue,
          average_monthly_revenue: 3_150_000,
          revenue_volatility_percent: 9.09,
        },
        sources: ['Authorized Revenue Summary (Dec 2025 – Nov 2026)'],
        suggested_questions: [
          'How dependent is it on its top three customers?',
          'What is the customer payment risk?',
        ],
        missing_permissions: missingPermissions,
        assumptions: [
          'Synthetic demo analysis limited to owner-authorized revenue disclosures.',
        ],
      },
    };
  }

  if (q.includes('top three') || q.includes('customer') || q.includes('dependent') || q.includes('concentration')) {
    if (q.includes('name') || q.includes('identit')) {
      if (!permissions.customer_identities) {
        return {
          kind: 'restricted',
          requiredPermission: 'customer_identities',
          message:
            'Customer identities are restricted by the owner. Only anonymized counterparty shares may be viewed.',
        };
      }
    }
    if (!permissions.customer_concentration) {
      return {
        kind: 'restricted',
        requiredPermission: 'customer_concentration',
        message:
          'Customer concentration data is currently restricted by the owner.',
      };
    }
    const labelList = permissions.customer_identities
      ? 'Apex Auto Components Pvt. Ltd. (28.57%), Kaveri Electricals & Appliances (22.22%), and Narmada Packaging Industries (17.46%)'
      : 'Customer A (28.57%), Customer B (22.22%), and Customer C (17.46%)';

    return {
      kind: 'ok',
      data: {
        answer: `[Synthetic Demo · Lender Assistant] Top 3 buyers contribute 68.25% of annual invoiced revenue: ${labelList}. This represents meaningful buyer concentration risk.`,
        metrics: {
          top_3_share_percent: 68.25,
          top_customer_revenue: 10_800_000,
        },
        sources: ['Authorized Customer Concentration Schedule'],
        suggested_questions: [
          'What is the customer payment risk?',
          'What additional information should I request?',
        ],
        missing_permissions: permissions.customer_identities
          ? missingPermissions
          : Array.from(new Set([...missingPermissions, 'customer_identities'])),
        assumptions: [
          permissions.customer_identities
            ? 'Customer identities are currently authorized by the owner.'
            : 'Customer identities are anonymized per active owner sharing controls.',
        ],
      },
    };
  }

  if (q.includes('existing debt') || (q.includes('debt') && !q.includes('afford'))) {
    if (!permissions.existing_debt) {
      return {
        kind: 'restricted',
        requiredPermission: 'existing_debt',
        message:
          'Existing debt obligation details are restricted by the owner.',
      };
    }
    return {
      kind: 'ok',
      data: {
        answer:
          '[Synthetic Demo · Lender Assistant] The borrower carries ₹19,20,000 in remaining term debt prior to the proposed facility, with ₹80,000/month average debt service and ₹7,20,000 principal repaid over the period.',
        metrics: {
          existing_debt: DEMO_EXISTING_LOANS.remaining_loan_balance,
          principal_repaid: DEMO_EXISTING_LOANS.principal_repaid,
          existing_monthly_debt_service:
            DEMO_EXISTING_LOANS.average_monthly_debt_service,
        },
        sources: ['Authorized Existing Debt Obligations Schedule'],
        suggested_questions: [
          'Can it afford another INR 45 lakh loan?',
          'What additional information should I request?',
        ],
        missing_permissions: missingPermissions,
        assumptions: [
          'Reflects existing debt balances prior to the requested ₹45,00,000 loan.',
        ],
      },
    };
  }

  if (q.includes('payment risk') || q.includes('ageing') || q.includes('receivable')) {
    if (!permissions.receivables_summary) {
      return {
        kind: 'restricted',
        requiredPermission: 'receivables_summary',
        message:
          'Receivables summary and invoice ageing are currently restricted by the owner.',
      };
    }
    return {
      kind: 'ok',
      data: {
        answer:
          '[Synthetic Demo · Lender Assistant] Total receivables stand at ₹64,20,000 with an average payment duration of 44 days. While 77.26% sits in 0–60 day invoice age buckets, ₹14,60,000 (22.74%) exceeds 60 days by invoice age.',
        metrics: {
          total_receivables: DEMO_RECEIVABLES.total_receivables,
          average_payment_days: 44,
          aged_over_60_days_amount: 1_460_000,
        },
        sources: ['Authorized Receivables Ageing Summary (2026-11-29)'],
        suggested_questions: [
          'How dependent is it on its top three customers?',
          'What additional information should I request?',
        ],
        missing_permissions: missingPermissions,
        assumptions: [
          'Buckets reflect invoice age because buyer-specific contractual credit terms are not uniformly documented.',
        ],
      },
    };
  }

  if (q.includes('afford') || q.includes('45 lakh') || q.includes('loan')) {
    if (!permissions.cash_flow_summary) {
      return {
        kind: 'restricted',
        requiredPermission: 'cash_flow_summary',
        message:
          'Cash flow and pro-forma repayment coverage (DSCR) are restricted by the owner. Request Cash Flow & Repayment Coverage access to evaluate affordability.',
      };
    }
    const loan = computeLoan();
    return {
      kind: 'ok',
      data: {
        answer:
          `[Synthetic Demo · Lender Assistant] With cash flow coverage shared, a ₹45,00,000 facility (12% p.a., 60 months illustrative) adds ₹${loan.new_monthly_emi.toLocaleString('en-IN')}/month EMI for a combined repayment burden of ₹${loan.combined_monthly_debt_service.toLocaleString('en-IN')}/month and estimated DSCR of ${loan.estimated_dscr ?? 'N/A'}x.`,
        metrics: {
          proposed_monthly_emi: loan.new_monthly_emi,
          combined_monthly_debt_service: loan.combined_monthly_debt_service,
          estimated_dscr: loan.estimated_dscr,
        },
        sources: loan.sources,
        suggested_questions: [
          'What is the customer payment risk?',
          'What additional information should I request?',
        ],
        missing_permissions: missingPermissions,
        assumptions: loan.assumptions,
      },
    };
  }

  if (q.includes('additional information') || q.includes('request')) {
    const missingLabels = missingPermissions.map(getSharingCategoryLabel);
    return {
      kind: 'ok',
      data: {
        answer:
          missingLabels.length === 0
            ? '[Synthetic Demo · Lender Assistant] All 10 financial disclosure categories are currently shared by Mr. Kulkarni.'
            : `[Synthetic Demo · Lender Assistant] Currently restricted categories you may request include: ${missingLabels.join(', ')}. Prioritizing Cash Flow & Repayment Coverage and Customer Identities will address key underwriting gaps.`,
        metrics: {
          restricted_category_count: missingPermissions.length,
          authorized_category_count:
            SHARING_CATEGORY_LIST.length - missingPermissions.length,
        },
        sources: ['Active Owner Disclosure Policy'],
        suggested_questions: [
          'Is the business revenue stable?',
          'How dependent is it on its top three customers?',
        ],
        missing_permissions: missingPermissions,
        assumptions: [
          'Access requests must be submitted through Information Requests and approved by the owner.',
        ],
      },
    };
  }

  const overviewMetrics: Record<string, number | string | null> = {
    requested_loan_amount: 4_500_000,
    annual_revenue: permissions.revenue_summary ? DEMO_OVERVIEW.total_revenue : null,
    existing_debt: permissions.existing_debt ? DEMO_OVERVIEW.existing_debt : null,
  };

  return {
    kind: 'ok',
    data: {
      answer:
        '[Synthetic Demo · Lender Assistant] Ask about authorized revenue stability, top-3 customer concentration, existing debt, payment risk, or remaining disclosure gaps for Shree Ganesh Polymers.',
      metrics: overviewMetrics,
      sources: ['Authorized Lender Disclosure Scope (Synthetic Demo)'],
      suggested_questions: [
        'Is the business revenue stable?',
        'How dependent is it on its top three customers?',
        'What additional information should I request?',
      ],
      missing_permissions: missingPermissions,
      assumptions: [
        'Synthetic demo response strictly bounded by active owner sharing permissions.',
      ],
    },
  };
}
