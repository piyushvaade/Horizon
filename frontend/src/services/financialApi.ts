import type { UserRole } from '../config/routes';
import type {
  ApiSuccessResponse,
  CustomerConcentrationQueryParams,
  ReportingQueryParams,
  SalesDeclineQueryParams,
} from '../types/api';
import type {
  CashFlowData,
  CreditAssessmentData,
  CustomerConcentrationData,
  ExistingLoansData,
  ExpensesData,
  LenderCreditOverviewData,
  LoanAssessmentData,
  LoanAssessmentRequest,
  MonthlySalesData,
  OverviewData,
  PayablesData,
  ReceivablesAgeingData,
  ReceivablesData,
  RevenueStabilityData,
  SalesDeclineData,
} from '../types/financial';
import { apiRequest } from './api';

/** A03: Owner financial overview KPIs. */
export function getOverview(
  query?: ReportingQueryParams,
  signal?: AbortSignal,
): Promise<ApiSuccessResponse<OverviewData>> {
  return apiRequest<OverviewData>('/api/overview', {
    method: 'GET',
    query,
    roleHeader: 'owner',
    signal,
  });
}

/** A04: Monthly revenue series with MoM growth percentages. */
export function getMonthlySales(
  query?: ReportingQueryParams,
  signal?: AbortSignal,
): Promise<ApiSuccessResponse<MonthlySalesData>> {
  return apiRequest<MonthlySalesData>('/api/monthly-sales', {
    method: 'GET',
    query,
    roleHeader: 'owner',
    signal,
  });
}

/** A05: Sales decline diagnostics across months, customers, and products. */
export function getSalesDecline(
  query?: SalesDeclineQueryParams,
  signal?: AbortSignal,
): Promise<ApiSuccessResponse<SalesDeclineData>> {
  return apiRequest<SalesDeclineData>('/api/sales-decline', {
    method: 'GET',
    query,
    roleHeader: 'owner',
    signal,
  });
}

/** A06: Operating expense breakdown by ledger category. */
export function getExpenses(
  query?: ReportingQueryParams,
  signal?: AbortSignal,
): Promise<ApiSuccessResponse<ExpensesData>> {
  return apiRequest<ExpensesData>('/api/expenses', {
    method: 'GET',
    query,
    roleHeader: 'owner',
    signal,
  });
}

/** A07: Customer receivables, unpaid invoice counts, and priority flags. */
export async function getReceivables(
  query?: ReportingQueryParams,
  signal?: AbortSignal,
): Promise<ApiSuccessResponse<ReceivablesData>> {
  const response = await apiRequest<ReceivablesData>('/api/receivables', {
    method: 'GET',
    query,
    roleHeader: 'owner',
    signal,
  });

  return {
    ...response,
    data: {
      ...response.data,
      customers: (response.data.customers ?? []).map((customer) => ({
        ...customer,
        total_invoiced: customer.total_invoiced ?? null,
        total_received: customer.total_received ?? null,
        outstanding: customer.outstanding ?? customer.outstanding_amount ?? null,
        oldest_unpaid_days:
          customer.oldest_unpaid_days ?? customer.oldest_invoice_days ?? null,
        unpaid_invoice_count: customer.unpaid_invoice_count ?? null,
        average_payment_days: customer.average_payment_days ?? null,
        invoices: customer.invoices ?? [],
      })),
    },
  };
}

/** A08: Supplier payables and unpaid vendor bills. */
export function getPayables(
  query?: ReportingQueryParams,
  signal?: AbortSignal,
): Promise<ApiSuccessResponse<PayablesData>> {
  return apiRequest<PayablesData>('/api/payables', {
    method: 'GET',
    query,
    roleHeader: 'owner',
    signal,
  });
}

/** A09: Operating cash inflows, outflows, and monthly liquidity trajectory. */
export function getCashFlow(
  query?: ReportingQueryParams,
  signal?: AbortSignal,
): Promise<ApiSuccessResponse<CashFlowData>> {
  return apiRequest<CashFlowData>('/api/cash-flow', {
    method: 'GET',
    query,
    roleHeader: 'owner',
    signal,
  });
}

/** A10: Existing term loans, repayments, and monthly debt service. */
export async function getExistingLoans(
  query?: ReportingQueryParams,
  signal?: AbortSignal,
  role?: UserRole,
): Promise<ApiSuccessResponse<ExistingLoansData>> {
  const response = await apiRequest<ExistingLoansData>('/api/existing-loans', {
    method: 'GET',
    query,
    roleHeader: role ?? 'owner',
    signal,
  });

  const data = response.data;
  return {
    ...response,
    data: {
      ...data,
      opening_loan_balance:
        data.opening_loan_balance ?? data.opening_balance ?? 0,
      remaining_loan_balance:
        data.remaining_loan_balance ??
        data.remaining_balance ??
        data.total_existing_debt ??
        0,
    },
  };
}

/** A11: Evaluate affordability for a proposed term loan via backend engine. */
export function assessLoanAffordability(
  payload: LoanAssessmentRequest,
  signal?: AbortSignal,
  role?: UserRole,
): Promise<ApiSuccessResponse<LoanAssessmentData>> {
  return apiRequest<LoanAssessmentData, LoanAssessmentRequest>(
    '/api/loan-assessment',
    {
      method: 'POST',
      body: payload,
      roleHeader: role ?? 'owner',
      signal,
    },
  );
}

/** A12: Lender credit overview respecting active sharing restrictions. */
export function getLenderCreditOverview(
  query?: ReportingQueryParams,
  signal?: AbortSignal,
): Promise<ApiSuccessResponse<LenderCreditOverviewData>> {
  return apiRequest<LenderCreditOverviewData>('/api/lender/credit-overview', {
    method: 'GET',
    query,
    roleHeader: 'lender',
    signal,
  });
}

/** A13: Lender revenue stability metrics and authorized monthly series. */
export function getRevenueStability(
  query?: ReportingQueryParams,
  signal?: AbortSignal,
): Promise<ApiSuccessResponse<RevenueStabilityData>> {
  return apiRequest<RevenueStabilityData>('/api/revenue-stability', {
    method: 'GET',
    query,
    roleHeader: 'lender',
    signal,
  });
}

/** A14: Lender customer concentration (identities anonymized unless permitted). */
export function getCustomerConcentration(
  query?: CustomerConcentrationQueryParams,
  signal?: AbortSignal,
): Promise<ApiSuccessResponse<CustomerConcentrationData>> {
  return apiRequest<CustomerConcentrationData>('/api/customer-concentration', {
    method: 'GET',
    query,
    roleHeader: 'lender',
    signal,
  });
}

/** A15: Lender receivables ageing buckets and payment behaviour. */
export function getReceivablesAgeing(
  query?: ReportingQueryParams,
  signal?: AbortSignal,
): Promise<ApiSuccessResponse<ReceivablesAgeingData>> {
  return apiRequest<ReceivablesAgeingData>('/api/receivables-ageing', {
    method: 'GET',
    query,
    roleHeader: 'lender',
    signal,
  });
}

/** A16: Lender structured credit assessment and underwriting conditions. */
export function getLenderCreditAssessment(
  query?: ReportingQueryParams,
  signal?: AbortSignal,
): Promise<ApiSuccessResponse<CreditAssessmentData>> {
  return apiRequest<CreditAssessmentData>('/api/lender/credit-assessment', {
    method: 'GET',
    query,
    roleHeader: 'lender',
    signal,
  });
}
