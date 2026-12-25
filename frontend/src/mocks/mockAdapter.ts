import { SHARING_CATEGORY_LIST } from '../config/permissions';
import type { UserRole } from '../config/routes';
import type {
  CustomerConcentrationQueryParams,
  HttpMethod,
  ReportingQueryParams,
  SalesDeclineQueryParams,
} from '../types/api';
import type { ChatRequest } from '../types/chat';
import type {
  CreditAssessmentData,
  CustomerConcentrationData,
  LenderCreditOverviewData,
  LoanAssessmentData,
  LoanAssessmentRequest,
  MonthlySalesData,
  ReceivablesAgeingData,
  RevenueStabilityData,
} from '../types/financial';
import type {
  CreateDataRequestPayload,
  DemoSessionRequest,
  HealthData,
  RespondDataRequestPayload,
  SharingCategory,
  SharingPreviewData,
  SharingPreviewRequest,
  SharingStateData,
} from '../types/permissions';
import {
  DEMO_AGEING_BUCKETS,
  DEMO_CASH_FLOW,
  DEMO_EXISTING_LOANS,
  DEMO_EXPENSES,
  DEMO_METADATA,
  DEMO_MONTHLY_SALES,
  DEMO_OVERVIEW,
  DEMO_PAYABLES,
  DEMO_RECEIVABLES,
  DEMO_SALES_DECLINE,
} from './fixtures';
import { buildMockChatOutcome } from './mockChat';
import {
  addMockDataRequest,
  getMockDataRequests,
  getMockPermissions,
  issueMockRoleSession,
  respondMockDataRequest,
  setMockPermissions,
} from './mockStore';

export interface MockDispatchRequest {
  method: HttpMethod;
  endpoint: string;
  body?: unknown;
  query?:
    | CustomerConcentrationQueryParams
    | SalesDeclineQueryParams
    | ReportingQueryParams
    | Record<string, string | number | boolean | undefined>;
  role?: UserRole;
}

export interface MockDispatchResponse {
  statusCode: number;
  body: unknown;
}

function ok<T>(data: T): MockDispatchResponse {
  return {
    statusCode: 200,
    body: {
      status: 'success',
      data,
      metadata: DEMO_METADATA,
    },
  };
}

function restricted(
  requiredPermission: SharingCategory,
  message = 'The owner has not shared this information.',
): MockDispatchResponse {
  return {
    statusCode: 403,
    body: {
      status: 'restricted',
      data: null,
      message,
      required_permission: requiredPermission,
    },
  };
}

function notFound(message: string): MockDispatchResponse {
  return {
    statusCode: 404,
    body: {
      status: 'error',
      message,
    },
  };
}

function validationError(message: string, field = 'body'): MockDispatchResponse {
  return {
    statusCode: 422,
    body: {
      status: 'error',
      message,
      detail: [{ loc: [field], msg: message, type: 'value_error' }],
    },
  };
}

function computeDemoLoanAssessment(
  req: LoanAssessmentRequest,
): LoanAssessmentData {
  const monthlyRate = req.annual_interest_rate / 12 / 100;
  const n = req.tenure_months;
  const emi =
    monthlyRate === 0
      ? req.loan_amount / n
      : (req.loan_amount * monthlyRate * Math.pow(1 + monthlyRate, n)) /
        (Math.pow(1 + monthlyRate, n) - 1);

  const roundedEmi = Math.round(emi);
  const existingDebtService = DEMO_EXISTING_LOANS.average_monthly_debt_service;
  const combinedDebtService = existingDebtService + roundedEmi;
  // Synthetic average monthly operating surplus proxy (~380k-410k in demo dataset)
  const estimatedMonthlyCashAvailable = 405_000;
  const cashAfterDebt = estimatedMonthlyCashAvailable - combinedDebtService;
  const dscr = Number((estimatedMonthlyCashAvailable / combinedDebtService).toFixed(2));

  const assessment =
    dscr >= 1.5
      ? 'comfortable'
      : dscr >= 1.2
        ? 'manageable_with_tight_liquidity'
        : 'strained';

  return {
    new_monthly_emi: roundedEmi,
    existing_monthly_debt_service: existingDebtService,
    combined_monthly_debt_service: combinedDebtService,
    estimated_monthly_cash_available: estimatedMonthlyCashAvailable,
    estimated_cash_after_debt_service: cashAfterDebt,
    estimated_dscr: dscr,
    assessment,
    reasons: [
      `Estimated DSCR of ${dscr}x covers combined monthly obligations of INR ${combinedDebtService.toLocaleString('en-IN')}.`,
      'July–October 2026 operating cash dips indicate working capital discipline on overdue receivables is essential.',
    ],
    assumptions: [
      'Synthetic demo calculation for prototype preview only; authoritative underwriting DSCR is computed by FastAPI.',
      `Assumes ${req.annual_interest_rate}% p.a. reducing balance over ${req.tenure_months} months.`,
    ],
    sources: [
      'Synthetic Tally Ledger Summary (Dec 2025 – Nov 2026)',
      'Existing Loan Repayment Schedule',
    ],
  };
}

function buildLenderOverview(permissions: Record<SharingCategory, boolean>): LenderCreditOverviewData {
  const restrictedFields: string[] = [];
  const missingInformation: string[] = [];

  const data: LenderCreditOverviewData = {
    business_name: DEMO_OVERVIEW.business_name,
    requested_loan_amount: 4_500_000,
    loan_purpose: 'New Moulding Machine',
    restricted_fields: restrictedFields,
    missing_information: missingInformation,
  };

  if (permissions.revenue_summary) {
    data.annual_revenue = DEMO_OVERVIEW.total_revenue;
  } else {
    restrictedFields.push('annual_revenue');
    missingInformation.push('Annual revenue summary requires owner sharing approval.');
  }

  if (permissions.receivables_summary) {
    data.total_receivables = DEMO_OVERVIEW.total_receivables;
  } else {
    restrictedFields.push('total_receivables');
    missingInformation.push('Receivables summary requires owner sharing approval.');
  }

  if (permissions.existing_debt) {
    data.existing_debt = DEMO_OVERVIEW.existing_debt;
  } else {
    restrictedFields.push('existing_debt');
    missingInformation.push('Existing debt obligations require owner sharing approval.');
  }

  if (permissions.cash_flow_summary) {
    data.estimated_dscr = computeDemoLoanAssessment({
      loan_amount: 4_500_000,
      annual_interest_rate: 11.5,
      tenure_months: 60,
    }).estimated_dscr;
  } else {
    restrictedFields.push('estimated_dscr');
    restrictedFields.push('cash_flow_summary');
    missingInformation.push(
      'Cash flow summary and pro-forma repayment coverage require owner sharing approval.',
    );
  }

  if (!permissions.customer_identities) {
    missingInformation.push('Customer identities are anonymized until approved by the owner.');
  }

  return data;
}

function buildSharingPreview(permissions: Record<SharingCategory, boolean>): SharingPreviewData {
  const visible = SHARING_CATEGORY_LIST.filter((cat) => permissions[cat]);
  const hidden = SHARING_CATEGORY_LIST.filter((cat) => !permissions[cat]);
  const overview = buildLenderOverview(permissions);

  return {
    permissions: { ...permissions },
    visible_to_lender: visible,
    hidden_from_lender: hidden,
    restricted_lender_fields: overview.restricted_fields,
    summary_note:
      hidden.length === 0
        ? 'All 10 financial disclosure categories are enabled for Ms. Iyer.'
        : `${hidden.length} disclosure category(ies) remain restricted from lender access.`,
    lender_overview_preview: overview,
  };
}

const VALID_SHARING_CATEGORIES: ReadonlySet<SharingCategory> = new Set(
  SHARING_CATEGORY_LIST,
);

function isValidSharingCategory(value: unknown): value is SharingCategory {
  return (
    typeof value === 'string' &&
    VALID_SHARING_CATEGORIES.has(value as SharingCategory)
  );
}

function isValidPermissionsMap(
  value: unknown,
): value is Record<SharingCategory, boolean> {
  if (!value || typeof value !== 'object') return false;
  const record = value as Record<string, unknown>;
  for (const category of VALID_SHARING_CATEGORIES) {
    if (typeof record[category] !== 'boolean') {
      return false;
    }
  }
  return true;
}

function readQueryString(
  query: MockDispatchRequest['query'],
  key: string,
): string | null {
  if (!query) return null;
  const val = (query as Record<string, unknown>)[key];
  return typeof val === 'string' && val.trim() !== '' ? val.trim() : null;
}

function filterMonthlyByDate<T extends { month: string }>(
  items: T[],
  query?: MockDispatchRequest['query'],
): T[] {
  if (!query) return items;
  const fromMonthRaw =
    readQueryString(query, 'from_month') ?? readQueryString(query, 'from_date');
  const toMonthRaw =
    readQueryString(query, 'to_month') ?? readQueryString(query, 'to_date');
  const fromMonth = fromMonthRaw ? fromMonthRaw.slice(0, 7) : null;
  const toMonth = toMonthRaw ? toMonthRaw.slice(0, 7) : null;
  return items.filter((item) => {
    if (fromMonth && item.month < fromMonth) return false;
    if (toMonth && item.month > toMonth) return false;
    return true;
  });
}

export function dispatchMockRequest(req: MockDispatchRequest): MockDispatchResponse {
  const { method, endpoint, body, query, role } = req;

  // A01 GET /api/health
  if (method === 'GET' && endpoint === '/api/health') {
    const health: HealthData = {
      service: 'horizon-mock-api',
      status: 'ok',
      database: 'mocked',
      version: '0.2.0-demo',
      timestamp: '2026-11-29T10:00:00Z',
    };
    return ok(health);
  }

  // A02 POST /api/session/demo
  if (method === 'POST' && endpoint === '/api/session/demo') {
    const payload = body as Partial<DemoSessionRequest> | undefined;
    if (payload?.role !== 'owner' && payload?.role !== 'lender') {
      return validationError('Role must be either "owner" or "lender".', 'role');
    }
    return ok(issueMockRoleSession(payload.role));
  }

  // A03 GET /api/overview
  if (method === 'GET' && endpoint === '/api/overview') {
    return ok(DEMO_OVERVIEW);
  }

  // A04 GET /api/monthly-sales
  if (method === 'GET' && endpoint === '/api/monthly-sales') {
    const data: MonthlySalesData = {
      monthly_sales: filterMonthlyByDate(DEMO_MONTHLY_SALES, query),
    };
    return ok(data);
  }

  // A05 GET /api/sales-decline
  if (method === 'GET' && endpoint === '/api/sales-decline') {
    const filteredComparison = filterMonthlyByDate(
      DEMO_SALES_DECLINE.monthly_comparison,
      query,
    );
    const fromMonth = readQueryString(query, 'from_month');
    const toMonth = readQueryString(query, 'to_month');

    if (fromMonth && toMonth && fromMonth > toMonth) {
      return validationError(
        'from_month must be earlier than or equal to to_month.',
        'from_month',
      );
    }

    const startItem = filteredComparison[0];
    const endItem = filteredComparison[filteredComparison.length - 1];
    const windowSummary =
      fromMonth && toMonth && startItem && endItem
        ? [
            `Selected comparison (${fromMonth} to ${toMonth}): invoiced sales moved from INR ${startItem.revenue.toLocaleString('en-IN')} to INR ${endItem.revenue.toLocaleString('en-IN')} (${(endItem.revenue - startItem.revenue).toLocaleString('en-IN')}).`,
            ...DEMO_SALES_DECLINE.findings,
          ]
        : DEMO_SALES_DECLINE.findings;

    return ok({
      ...DEMO_SALES_DECLINE,
      monthly_comparison: filteredComparison,
      findings: windowSummary,
    });
  }

  // A06 GET /api/expenses
  if (method === 'GET' && endpoint === '/api/expenses') {
    return ok(DEMO_EXPENSES);
  }

  // A07 GET /api/receivables
  if (method === 'GET' && endpoint === '/api/receivables') {
    return ok(DEMO_RECEIVABLES);
  }

  // A08 GET /api/payables
  if (method === 'GET' && endpoint === '/api/payables') {
    return ok(DEMO_PAYABLES);
  }

  // A09 GET /api/cash-flow
  if (method === 'GET' && endpoint === '/api/cash-flow') {
    return ok({
      ...DEMO_CASH_FLOW,
      monthly_cash_flow: filterMonthlyByDate(DEMO_CASH_FLOW.monthly_cash_flow, query),
    });
  }

  // A10 GET /api/existing-loans
  if (method === 'GET' && endpoint === '/api/existing-loans') {
    const { permissions: currentPerms } = getMockPermissions();
    if (role === 'lender' && !currentPerms.existing_debt) {
      return restricted('existing_debt');
    }
    return ok(DEMO_EXISTING_LOANS);
  }

  // A11 POST /api/loan-assessment
  if (method === 'POST' && endpoint === '/api/loan-assessment') {
    const { permissions: currentPerms } = getMockPermissions();
    if (role === 'lender' && !currentPerms.cash_flow_summary) {
      return restricted('cash_flow_summary');
    }
    const payload = body as Partial<LoanAssessmentRequest> | undefined;
    if (
      !payload ||
      typeof payload.loan_amount !== 'number' ||
      payload.loan_amount <= 0 ||
      typeof payload.annual_interest_rate !== 'number' ||
      payload.annual_interest_rate < 0 ||
      typeof payload.tenure_months !== 'number' ||
      payload.tenure_months <= 0
    ) {
      return validationError(
        'loan_amount, annual_interest_rate, and tenure_months must be valid positive numbers.',
      );
    }
    return ok(computeDemoLoanAssessment(payload as LoanAssessmentRequest));
  }

  const { permissions } = getMockPermissions();

  // A12 GET /api/lender/credit-overview
  if (method === 'GET' && endpoint === '/api/lender/credit-overview') {
    return ok(buildLenderOverview(permissions));
  }

  // A13 GET /api/revenue-stability
  if (method === 'GET' && endpoint === '/api/revenue-stability') {
    if (!permissions.revenue_summary) {
      return restricted('revenue_summary');
    }
    const data: RevenueStabilityData = {
      average_monthly_revenue: 3_150_000,
      highest_revenue_month: { month: '2026-03', revenue: 3_640_000 },
      lowest_revenue_month: { month: '2026-10', revenue: 2_730_000 },
      revenue_volatility_percent: 9.09,
      monthly_sales: filterMonthlyByDate(DEMO_MONTHLY_SALES, query),
      findings: [
        '12-month synthetic revenue averages INR 31,50,000/month with 9.09% coefficient of variation.',
        'June 2026 (-7.58% MoM) and July 2026 (-7.29% MoM) mark the sharpest consecutive mid-year decline.',
        'November 2026 (+3.30% MoM) shows partial stabilization following Q3 softness.',
      ],
      restricted_fields: [],
    };
    return ok(data);
  }

  // A14 GET /api/customer-concentration
  if (method === 'GET' && endpoint === '/api/customer-concentration') {
    if (!permissions.customer_concentration) {
      return restricted('customer_concentration');
    }
    const identitiesShared = permissions.customer_identities;
    const totalRev = DEMO_OVERVIEW.total_revenue;
    const topNRaw = (query as Record<string, unknown> | undefined)?.top_n;
    const parsedTopN =
      typeof topNRaw === 'number'
        ? topNRaw
        : typeof topNRaw === 'string' && topNRaw.trim() !== ''
          ? Number(topNRaw)
          : undefined;
    const topN =
      parsedTopN !== undefined && Number.isInteger(parsedTopN) && parsedTopN > 0
        ? parsedTopN
        : undefined;

    const sorted = [...DEMO_RECEIVABLES.customers].sort(
      (a, b) => (b.total_invoiced ?? 0) - (a.total_invoiced ?? 0),
    );
    const sliced = topN ? sorted.slice(0, topN) : sorted;

    const customers = sliced.map((cust, index) => {
      const revenue = cust.total_invoiced ?? 0;
      return {
        display_name: identitiesShared
          ? cust.customer_name
          : `Customer ${String.fromCharCode(65 + index)}`,
        revenue,
        revenue_share_percent: Number(
          ((revenue / totalRev) * 100).toFixed(2),
        ),
      };
    });

    const data: CustomerConcentrationData = {
      top_3_share_percent: 68.25,
      identities_shared: identitiesShared,
      customers,
      restricted_fields: identitiesShared ? [] : ['customer_identities'],
    };
    return ok(data);
  }

  // A15 GET /api/receivables-ageing
  if (method === 'GET' && endpoint === '/api/receivables-ageing') {
    if (!permissions.receivables_summary) {
      return restricted('receivables_summary');
    }
    const data: ReceivablesAgeingData = {
      total_receivables: DEMO_RECEIVABLES.total_receivables,
      ageing_buckets: DEMO_AGEING_BUCKETS,
      average_payment_days: 44,
      payment_behaviour: [
        '77.26% of receivables sit within 0–60 days past invoice date.',
        '22.74% (INR 14,60,000) sits in 61+ day invoice age buckets across two accounts.',
      ],
      assumptions: [
        'Ageing calculated as of 2026-11-29 by invoice age; buyer-specific credit terms are not uniformly documented in Tally XML.',
      ],
    };
    return ok(data);
  }

  // A16 GET /api/lender/credit-assessment
  if (method === 'GET' && endpoint === '/api/lender/credit-assessment') {
    const overview = buildLenderOverview(permissions);
    const hasCoreFinancials =
      permissions.revenue_summary &&
      permissions.existing_debt &&
      permissions.cash_flow_summary;

    const positiveFactors: string[] = [];
    const riskFactors: string[] = [];
    const conditions: string[] = [
      'Hypothecation of the new INR 45,00,000 moulding machine.',
    ];
    const requiredDocuments: string[] = [
      'Pro-forma machine quotation & installation schedule',
      'Last 12 months GST-3B filing reconciliation',
    ];
    const sources: string[] = ['Authorized Lender Disclosure Scope'];

    if (permissions.revenue_summary) {
      positiveFactors.push(
        'Annualized synthetic revenue base of INR 3,78,00,000 supports capacity expansion.',
      );
      sources.push('Authorized Revenue Summary (Dec 2025 – Nov 2026)');
    }
    if (permissions.existing_debt) {
      positiveFactors.push(
        'Consistent repayment track record on existing term debt (INR 7,20,000 principal repaid).',
      );
      sources.push('Authorized Existing Debt Schedule');
    }
    if (
      permissions.cash_flow_summary &&
      overview.estimated_dscr !== null &&
      overview.estimated_dscr !== undefined
    ) {
      positiveFactors.push(
        `Pro-forma DSCR of ${overview.estimated_dscr.toFixed(2)}x indicates adequate baseline debt-service coverage.`,
      );
      sources.push('Authorized Cash Flow & Coverage Summary');
    }
    if (permissions.customer_concentration) {
      riskFactors.push(
        'Top 3 customers represent 68.25% of annual invoiced revenue, indicating buyer concentration risk.',
      );
      sources.push('Authorized Customer Concentration Metrics');
    }
    if (permissions.receivables_summary) {
      riskFactors.push(
        'INR 14,60,000 in receivables sits in 61+ day invoice age buckets, requiring collection discipline.',
      );
      conditions.push(
        'Quarterly receivables ageing submission until 61+ day aged receivables fall below 10%.',
      );
      sources.push('Authorized Receivables Summary & Ageing');
    }
    if (!permissions.cash_flow_summary) {
      riskFactors.push(
        'Detailed 12-month operating cash flow schedule is not yet shared by the owner.',
      );
      requiredDocuments.push(
        'Owner approval for 12-month cash flow summary disclosure',
      );
    }

    const data: CreditAssessmentData = {
      business_name: overview.business_name,
      requested_loan_amount: overview.requested_loan_amount,
      loan_purpose: overview.loan_purpose,
      recommendation: hasCoreFinancials
        ? 'yes_with_conditions'
        : 'insufficient_information',
      positive_factors: positiveFactors,
      risk_factors: riskFactors,
      supporting_metrics: {
        annual_revenue: overview.annual_revenue ?? null,
        estimated_dscr: overview.estimated_dscr ?? null,
        existing_debt: overview.existing_debt ?? null,
        top_3_customer_share_percent: permissions.customer_concentration
          ? 68.25
          : null,
        average_payment_days: permissions.receivables_summary ? 44 : null,
        overdue_over_60_days_amount: permissions.receivables_summary
          ? 1_460_000
          : null,
      },
      conditions,
      required_documents: requiredDocuments,
      assumptions: [
        'Synthetic demo underwriting evaluation; live scoring is generated by FastAPI & LangGraph.',
        'Recommendations reflect only currently authorized owner disclosures; restricted categories are excluded.',
      ],
      sources,
      restricted_fields: overview.restricted_fields,
      missing_information: overview.missing_information,
    };
    return ok(data);
  }

  // A17 GET /api/sharing
  if (method === 'GET' && endpoint === '/api/sharing') {
    const current = getMockPermissions();
    const data: SharingStateData = {
      permissions: current.permissions,
      updated_at: current.updated_at,
      updated_by: current.updated_by,
    };
    return ok(data);
  }

  // A18 POST /api/sharing/preview
  if (method === 'POST' && endpoint === '/api/sharing/preview') {
    const payload = body as Partial<SharingPreviewRequest> | undefined;
    if (!isValidPermissionsMap(payload?.permissions)) {
      return validationError(
        'permissions must include boolean values for all sharing categories.',
        'permissions',
      );
    }
    return ok(buildSharingPreview(payload.permissions));
  }

  // A19 PUT /api/sharing
  if (method === 'PUT' && endpoint === '/api/sharing') {
    const payload = body as Partial<SharingPreviewRequest> | undefined;
    if (!isValidPermissionsMap(payload?.permissions)) {
      return validationError(
        'permissions must include boolean values for all sharing categories.',
        'permissions',
      );
    }
    const updated = setMockPermissions(payload.permissions);
    const data: SharingStateData = {
      permissions: updated.permissions,
      updated_at: updated.updated_at,
      updated_by: updated.updated_by,
    };
    return ok(data);
  }

  // A20 GET /api/data-requests
  if (method === 'GET' && endpoint === '/api/data-requests') {
    return ok({ requests: getMockDataRequests() });
  }

  // A21 POST /api/data-requests
  if (method === 'POST' && endpoint === '/api/data-requests') {
    const payload = body as Partial<CreateDataRequestPayload> | undefined;
    if (!isValidSharingCategory(payload?.category) || !payload?.reason?.trim()) {
      return validationError('Valid category and non-empty reason are required.');
    }
    const existingRequests = getMockDataRequests();
    if (
      existingRequests.some(
        (item) =>
          item.category === payload.category && item.status === 'pending',
      )
    ) {
      return validationError(
        `A pending information request for "${payload.category}" already exists.`,
        'category',
      );
    }
    if (permissions[payload.category]) {
      return validationError(
        `Access to "${payload.category}" is already enabled.`,
        'category',
      );
    }
    return ok(addMockDataRequest(payload.category, payload.reason.trim()));
  }

  // A22 POST /api/data-requests/{id}/respond
  const respondMatch = endpoint.match(/^\/api\/data-requests\/([^/]+)\/respond$/);
  if (method === 'POST' && respondMatch) {
    const requestId = decodeURIComponent(respondMatch[1]);
    const payload = body as Partial<RespondDataRequestPayload> | undefined;
    const decision = payload?.decision as string | undefined;
    if (
      decision !== 'approve' &&
      decision !== 'decline' &&
      decision !== 'approved' &&
      decision !== 'declined'
    ) {
      return validationError('decision must be "approve" or "decline".', 'decision');
    }
    const outcome = respondMockDataRequest(
      requestId,
      decision,
      payload?.response_note,
    );
    if (outcome.kind === 'not_found') {
      return notFound(`Data request "${requestId}" was not found.`);
    }
    if (outcome.kind === 'already_resolved') {
      return validationError(
        `Data request "${requestId}" has already been ${outcome.currentStatus}.`,
        'decision',
      );
    }
    return ok(outcome.item);
  }

  // A23 POST /api/chat
  if (method === 'POST' && endpoint === '/api/chat') {
    const payload = body as Partial<ChatRequest> | undefined;
    if (!payload?.session_id?.trim() || !payload.question?.trim()) {
      return validationError('session_id and question are required.');
    }

    const effectiveRole: UserRole =
      role ?? (payload.session_id.includes('lender') ? 'lender' : 'owner');

    const outcome = buildMockChatOutcome(
      effectiveRole,
      payload.question,
      permissions,
      () =>
        computeDemoLoanAssessment({
          loan_amount: 4_500_000,
          annual_interest_rate: 12,
          tenure_months: 60,
        }),
    );

    if (outcome.kind === 'restricted') {
      return restricted(outcome.requiredPermission, outcome.message);
    }

    return ok(outcome.data);
  }

  return notFound(`Unknown mock API route: ${method} ${endpoint}`);
}
