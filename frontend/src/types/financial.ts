export type CollectionPriority = 'high' | 'medium' | 'low';

export interface OverviewData {
  business_name: string;
  total_revenue: number;
  operating_expenses: number;
  total_receivables: number;
  total_payables: number;
  cash_balance: number;
  existing_debt: number;
}

export interface MonthlySalePoint {
  month: string; // YYYY-MM
  revenue: number;
  growth_percent: number | null;
}

export interface MonthlySalesData {
  monthly_sales: MonthlySalePoint[];
}

export interface MonthlyComparisonPoint {
  month: string; // YYYY-MM
  revenue: number;
  previous_month_revenue: number | null;
  change_amount: number | null;
  change_percent: number | null;
}

export interface CustomerSalesContribution {
  customer_id: string;
  customer_name: string;
  earlier_period_revenue: number;
  recent_period_revenue: number;
  variance_amount: number;
  variance_percent: number | null;
}

export interface ProductSalesContribution {
  product_category: string;
  earlier_period_revenue: number;
  recent_period_revenue: number;
  variance_amount: number;
  variance_percent: number | null;
}

export interface SalesDeclineData {
  monthly_comparison: MonthlyComparisonPoint[];
  customer_contributions: CustomerSalesContribution[];
  product_contributions: ProductSalesContribution[];
  findings: string[];
  sources: string[];
  missing_evidence?: string[];
}

export interface ExpenseCategoryItem {
  category: string;
  amount: number;
  share_percent?: number;
}

export interface ExpensesData {
  total_operating_expenses: number;
  categories: ExpenseCategoryItem[];
}

export interface CustomerInvoiceItem {
  invoice_number: string;
  invoice_date: string; // YYYY-MM-DD
  due_date: string;     // YYYY-MM-DD
  amount: number;
  paid_amount: number;
  outstanding_amount: number;
  days_overdue: number;
  status: 'unpaid' | 'partial';
}

export interface ReceivableCustomer {
  customer_id: string;
  customer_name: string;
  total_invoiced: number | null;
  total_received: number | null;
  outstanding: number | null;
  oldest_unpaid_days: number | null;
  unpaid_invoice_count: number | null;
  outstanding_amount?: number | null;
  oldest_invoice_days?: number | null;
  average_payment_days?: number | null;
  collection_priority: CollectionPriority;
  priority_reason: string;
  invoices?: CustomerInvoiceItem[];
}

export interface ReceivablesData {
  total_receivables: number;
  customers: ReceivableCustomer[];
}

export interface PayableSupplier {
  supplier_id: string;
  supplier_name: string;
  category: string;
  total_billed: number;
  total_paid: number;
  outstanding: number;
  oldest_unpaid_days: number;
  unpaid_bill_count: number;
}

export interface PayablesData {
  total_payables: number;
  suppliers: PayableSupplier[];
}

export interface MonthlyCashFlowPoint {
  month: string; // YYYY-MM
  inflow: number;
  outflow: number;
  net_cash_flow: number;
}

export interface CashFlowData {
  opening_balance: number;
  closing_balance: number;
  total_inflow: number;
  total_outflow: number;
  monthly_cash_flow: MonthlyCashFlowPoint[];
}

export interface ExistingLoanFacility {
  facility_id: string;
  lender_name: string;
  facility_type: string;
  opening_balance: number;
  remaining_balance: number;
  monthly_emi: number;
  interest_rate_percent: number;
}

export interface ExistingLoansData {
  opening_loan_balance: number;
  principal_repaid: number;
  interest_paid: number;
  remaining_loan_balance: number;
  average_monthly_debt_service: number;
  opening_balance?: number;
  remaining_balance?: number;
  total_existing_debt?: number;
  facilities?: ExistingLoanFacility[];
}

export interface LoanAssessmentRequest {
  loan_amount: number;
  annual_interest_rate: number;
  tenure_months: number;
}

export type LoanAffordabilityAssessment =
  | 'comfortable'
  | 'manageable_with_tight_liquidity'
  | 'strained';

export interface LoanAssessmentData {
  new_monthly_emi: number;
  existing_monthly_debt_service: number;
  combined_monthly_debt_service: number;
  estimated_monthly_cash_available: number;
  estimated_cash_after_debt_service: number;
  estimated_dscr: number | null;
  assessment: LoanAffordabilityAssessment;
  reasons: string[];
  assumptions: string[];
  sources: string[];
}

export interface LenderCreditOverviewData {
  business_name: string;
  requested_loan_amount: number;
  loan_purpose: string;
  annual_revenue?: number | null;
  total_receivables?: number | null;
  existing_debt?: number | null;
  estimated_dscr?: number | null;
  restricted_fields: string[];
  missing_information: string[];
}

export interface RevenueMonthExtreme {
  month: string; // YYYY-MM
  revenue: number;
}

export interface RevenueStabilityData {
  average_monthly_revenue: number | null;
  highest_revenue_month: RevenueMonthExtreme | null;
  lowest_revenue_month: RevenueMonthExtreme | null;
  revenue_volatility_percent: number | null;
  monthly_sales: MonthlySalePoint[];
  findings: string[];
  restricted_fields?: string[];
}

export interface ConcentratedCustomerItem {
  display_name: string;
  revenue: number;
  revenue_share_percent: number;
}

export interface CustomerConcentrationData {
  top_3_share_percent: number;
  identities_shared: boolean;
  customers: ConcentratedCustomerItem[];
  restricted_fields?: string[];
}

export interface AgeingBucketItem {
  bucket: string;
  amount: number;
  invoice_count: number;
  share_percent: number;
}

export interface ReceivablesAgeingData {
  total_receivables: number | null;
  ageing_buckets: AgeingBucketItem[];
  average_payment_days: number | null;
  payment_behaviour: string[];
  assumptions: string[];
  restricted_fields?: string[];
}

export type CreditRecommendation =
  | 'yes'
  | 'no'
  | 'yes_with_conditions'
  | 'insufficient_information';

export interface CreditSupportingMetrics {
  annual_revenue?: number | null;
  estimated_dscr?: number | null;
  existing_debt?: number | null;
  top_3_customer_share_percent?: number | null;
  average_payment_days?: number | null;
  overdue_over_60_days_amount?: number | null;
}

export interface CreditAssessmentData {
  business_name?: string;
  requested_loan_amount?: number;
  loan_purpose?: string;
  recommendation: CreditRecommendation;
  positive_factors: string[];
  risk_factors: string[];
  supporting_metrics: CreditSupportingMetrics;
  conditions: string[];
  required_documents: string[];
  assumptions: string[];
  sources: string[];
  restricted_fields?: string[];
  missing_information?: string[];
}
