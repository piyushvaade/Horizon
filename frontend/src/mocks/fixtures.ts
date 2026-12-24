import type { ResponseMetadata } from '../types/api';
import type {
  AgeingBucketItem,
  CashFlowData,
  ExistingLoansData,
  ExpensesData,
  MonthlyCashFlowPoint,
  MonthlySalePoint,
  OverviewData,
  PayablesData,
  ReceivablesData,
  SalesDeclineData,
} from '../types/financial';
import type { DataRequestItem, SharingPermissions } from '../types/permissions';

/**
 * SYNTHETIC DEMO DATA — FOR PROTOTYPE DEMONSTRATION ONLY.
 * Figures represent internally consistent synthetic test data for
 * Shree Ganesh Polymers (Dec 2025 – Nov 2026) and must not be treated
 * as audited or live Tally XML accounting records.
 */
export const DEMO_METADATA: ResponseMetadata = {
  currency: 'INR',
  period_start: '2025-12-01',
  period_end: '2026-11-29',
  source: 'Tally XML (Synthetic Demo Data)',
  is_demo_data: true,
};

export const DEMO_MONTHLY_SALES: MonthlySalePoint[] = [
  { month: '2025-12', revenue: 3_150_000, growth_percent: null },
  { month: '2026-01', revenue: 3_320_000, growth_percent: 5.4 },
  { month: '2026-02', revenue: 3_080_000, growth_percent: -7.23 },
  { month: '2026-03', revenue: 3_640_000, growth_percent: 18.18 },
  { month: '2026-04', revenue: 3_410_000, growth_percent: -6.32 },
  { month: '2026-05', revenue: 3_560_000, growth_percent: 4.4 },
  { month: '2026-06', revenue: 3_290_000, growth_percent: -7.58 },
  { month: '2026-07', revenue: 3_050_000, growth_percent: -7.29 },
  { month: '2026-08', revenue: 2_940_000, growth_percent: -3.61 },
  { month: '2026-09', revenue: 2_810_000, growth_percent: -4.42 },
  { month: '2026-10', revenue: 2_730_000, growth_percent: -2.85 },
  { month: '2026-11', revenue: 2_820_000, growth_percent: 3.3 },
];

export const DEMO_MONTHLY_CASH_FLOW: MonthlyCashFlowPoint[] = [
  { month: '2025-12', inflow: 3_020_000, outflow: 2_890_000, net_cash_flow: 130_000 },
  { month: '2026-01', inflow: 3_240_000, outflow: 3_060_000, net_cash_flow: 180_000 },
  { month: '2026-02', inflow: 3_010_000, outflow: 2_940_000, net_cash_flow: 70_000 },
  { month: '2026-03', inflow: 3_480_000, outflow: 3_210_000, net_cash_flow: 270_000 },
  { month: '2026-04', inflow: 3_310_000, outflow: 3_150_000, net_cash_flow: 160_000 },
  { month: '2026-05', inflow: 3_450_000, outflow: 3_260_000, net_cash_flow: 190_000 },
  { month: '2026-06', inflow: 3_180_000, outflow: 3_090_000, net_cash_flow: 90_000 },
  { month: '2026-07', inflow: 2_960_000, outflow: 3_020_000, net_cash_flow: -60_000 },
  { month: '2026-08', inflow: 2_840_000, outflow: 2_910_000, net_cash_flow: -70_000 },
  { month: '2026-09', inflow: 2_760_000, outflow: 2_810_000, net_cash_flow: -50_000 },
  { month: '2026-10', inflow: 2_720_000, outflow: 2_780_000, net_cash_flow: -60_000 },
  { month: '2026-11', inflow: 2_870_000, outflow: 2_800_000, net_cash_flow: 70_000 },
];

// Totals: inflow = 36,840,000; outflow = 35,920,000; net = +920,000; closing = 1,850,000 + 920,000 = 2,770,000
export const DEMO_CASH_FLOW: CashFlowData = {
  opening_balance: 1_850_000,
  closing_balance: 2_770_000,
  total_inflow: 36_840_000,
  total_outflow: 35_920_000,
  monthly_cash_flow: DEMO_MONTHLY_CASH_FLOW,
};

export const DEMO_OVERVIEW: OverviewData = {
  business_name: 'Shree Ganesh Polymers',
  total_revenue: 37_800_000,
  operating_expenses: 31_950_000,
  total_receivables: 6_420_000,
  total_payables: 3_840_000,
  cash_balance: 2_770_000,
  existing_debt: 1_920_000,
};

export const DEMO_EXPENSES: ExpensesData = {
  total_operating_expenses: 31_950_000,
  categories: [
    { category: 'Raw Polymer Resin & Masterbatch', amount: 19_400_000, share_percent: 60.72 },
    { category: 'Direct Labour & Machine Operators', amount: 4_200_000, share_percent: 13.15 },
    { category: 'Industrial Power & Utilities', amount: 3_850_000, share_percent: 12.05 },
    { category: 'Mould Maintenance & Factory Overheads', amount: 2_150_000, share_percent: 6.73 },
    { category: 'Freight & Dispatch Logistics', amount: 1_450_000, share_percent: 4.54 },
    { category: 'Admin, Audit & Compliance', amount: 900_000, share_percent: 2.82 },
  ],
};

export const DEMO_RECEIVABLES: ReceivablesData = {
  total_receivables: 6_420_000,
  customers: [
    {
      customer_id: 'CUST-001',
      customer_name: 'Apex Auto Components Pvt. Ltd.',
      total_invoiced: 10_800_000,
      total_received: 8_950_000,
      outstanding: 1_850_000,
      oldest_unpaid_days: 74,
      unpaid_invoice_count: 3,
      collection_priority: 'high',
      priority_reason: 'Highest single-buyer balance with INR 7,20,000 overdue by 74 days.',
      invoices: [
        {
          invoice_number: 'SGP/26-27/041',
          invoice_date: '2026-08-17',
          due_date: '2026-09-16',
          amount: 720_000,
          paid_amount: 0,
          outstanding_amount: 720_000,
          days_overdue: 74,
          status: 'unpaid',
        },
        {
          invoice_number: 'SGP/26-27/058',
          invoice_date: '2026-09-22',
          due_date: '2026-10-22',
          amount: 680_000,
          paid_amount: 100_000,
          outstanding_amount: 580_000,
          days_overdue: 38,
          status: 'partial',
        },
        {
          invoice_number: 'SGP/26-27/072',
          invoice_date: '2026-10-24',
          due_date: '2026-11-23',
          amount: 550_000,
          paid_amount: 0,
          outstanding_amount: 550_000,
          days_overdue: 6,
          status: 'unpaid',
        },
      ],
    },
    {
      customer_id: 'CUST-002',
      customer_name: 'Kaveri Electricals & Appliances',
      total_invoiced: 8_400_000,
      total_received: 6_920_000,
      outstanding: 1_480_000,
      oldest_unpaid_days: 52,
      unpaid_invoice_count: 2,
      collection_priority: 'medium',
      priority_reason: 'Regular buyer; one September dispatch invoice crossed 50 days past due.',
      invoices: [
        {
          invoice_number: 'SGP/26-27/049',
          invoice_date: '2026-09-08',
          due_date: '2026-10-08',
          amount: 860_000,
          paid_amount: 0,
          outstanding_amount: 860_000,
          days_overdue: 52,
          status: 'unpaid',
        },
        {
          invoice_number: 'SGP/26-27/067',
          invoice_date: '2026-10-14',
          due_date: '2026-11-13',
          amount: 620_000,
          paid_amount: 0,
          outstanding_amount: 620_000,
          days_overdue: 16,
          status: 'unpaid',
        },
      ],
    },
    {
      customer_id: 'CUST-003',
      customer_name: 'Narmada Packaging Industries',
      total_invoiced: 6_600_000,
      total_received: 5_450_000,
      outstanding: 1_150_000,
      oldest_unpaid_days: 96,
      unpaid_invoice_count: 2,
      collection_priority: 'high',
      priority_reason: 'Oldest overdue invoice at 96 days; follow-up required before fresh credit.',
      invoices: [
        {
          invoice_number: 'SGP/26-27/031',
          invoice_date: '2026-07-26',
          due_date: '2026-08-25',
          amount: 740_000,
          paid_amount: 0,
          outstanding_amount: 740_000,
          days_overdue: 96,
          status: 'unpaid',
        },
        {
          invoice_number: 'SGP/26-27/064',
          invoice_date: '2026-10-05',
          due_date: '2026-11-04',
          amount: 410_000,
          paid_amount: 0,
          outstanding_amount: 410_000,
          days_overdue: 25,
          status: 'unpaid',
        },
      ],
    },
    {
      customer_id: 'CUST-004',
      customer_name: 'Sahyadri Agro Pipes LLP',
      total_invoiced: 5_200_000,
      total_received: 4_280_000,
      outstanding: 920_000,
      oldest_unpaid_days: 38,
      unpaid_invoice_count: 2,
      collection_priority: 'medium',
      priority_reason: 'Moderate overdue ageing aligned with seasonal agri-pipe demand cycle.',
      invoices: [
        {
          invoice_number: 'SGP/26-27/055',
          invoice_date: '2026-09-22',
          due_date: '2026-10-22',
          amount: 540_000,
          paid_amount: 0,
          outstanding_amount: 540_000,
          days_overdue: 38,
          status: 'unpaid',
        },
        {
          invoice_number: 'SGP/26-27/074',
          invoice_date: '2026-10-26',
          due_date: '2026-11-25',
          amount: 380_000,
          paid_amount: 0,
          outstanding_amount: 380_000,
          days_overdue: 4,
          status: 'unpaid',
        },
      ],
    },
    {
      customer_id: 'CUST-005',
      customer_name: 'Deccan Consumer Durables',
      total_invoiced: 4_100_000,
      total_received: 3_480_000,
      outstanding: 620_000,
      oldest_unpaid_days: 24,
      unpaid_invoice_count: 1,
      collection_priority: 'low',
      priority_reason: 'Within standard 30-day realization window.',
      invoices: [
        {
          invoice_number: 'SGP/26-27/069',
          invoice_date: '2026-10-06',
          due_date: '2026-11-05',
          amount: 620_000,
          paid_amount: 0,
          outstanding_amount: 620_000,
          days_overdue: 24,
          status: 'unpaid',
        },
      ],
    },
    {
      customer_id: 'CUST-006',
      customer_name: 'Vindhya Precision Moulds',
      total_invoiced: 2_700_000,
      total_received: 2_300_000,
      outstanding: 400_000,
      oldest_unpaid_days: 15,
      unpaid_invoice_count: 1,
      collection_priority: 'low',
      priority_reason: 'Consistent early settlement history.',
      invoices: [
        {
          invoice_number: 'SGP/26-27/071',
          invoice_date: '2026-10-15',
          due_date: '2026-11-14',
          amount: 400_000,
          paid_amount: 0,
          outstanding_amount: 400_000,
          days_overdue: 15,
          status: 'unpaid',
        },
      ],
    },
  ],
};

export const DEMO_AGEING_BUCKETS: AgeingBucketItem[] = [
  { bucket: '0–30 days', amount: 2_980_000, invoice_count: 6, share_percent: 46.42 },
  { bucket: '31–60 days', amount: 1_980_000, invoice_count: 3, share_percent: 30.84 },
  { bucket: '61–90 days', amount: 720_000, invoice_count: 1, share_percent: 11.21 },
  { bucket: '90+ days', amount: 740_000, invoice_count: 1, share_percent: 11.53 },
];

export const DEMO_PAYABLES: PayablesData = {
  total_payables: 3_840_000,
  suppliers: [
    {
      supplier_id: 'SUP-001',
      supplier_name: 'Reliance Polymer Distributors',
      category: 'PP & HDPE Granules',
      total_billed: 13_600_000,
      total_paid: 11_950_000,
      outstanding: 1_650_000,
      oldest_unpaid_days: 28,
      unpaid_bill_count: 2,
    },
    {
      supplier_id: 'SUP-002',
      supplier_name: 'Maharashtra Industrial Masterbatches',
      category: 'Colorants & Additives',
      total_billed: 5_800_000,
      total_paid: 4_820_000,
      outstanding: 980_000,
      oldest_unpaid_days: 34,
      unpaid_bill_count: 2,
    },
    {
      supplier_id: 'SUP-003',
      supplier_name: 'MSEDCL Industrial Power Supply',
      category: 'Electricity & Peak Load',
      total_billed: 3_850_000,
      total_paid: 3_460_000,
      outstanding: 390_000,
      oldest_unpaid_days: 14,
      unpaid_bill_count: 1,
    },
    {
      supplier_id: 'SUP-004',
      supplier_name: 'Western Tooling & Hydraulic Spares',
      category: 'Mould Maintenance',
      total_billed: 2_150_000,
      total_paid: 1_330_000,
      outstanding: 820_000,
      oldest_unpaid_days: 41,
      unpaid_bill_count: 2,
    },
  ],
};

export const DEMO_EXISTING_LOANS: ExistingLoansData = {
  opening_loan_balance: 2_640_000,
  principal_repaid: 720_000,
  interest_paid: 240_000,
  remaining_loan_balance: 1_920_000,
  average_monthly_debt_service: 80_000,
  facilities: [
    {
      facility_id: 'LN-2024-01',
      lender_name: 'Sahyadri Co-op Industrial Bank',
      facility_type: 'Machinery Term Loan (Existing Press)',
      opening_balance: 2_640_000,
      remaining_balance: 1_920_000,
      monthly_emi: 80_000,
      interest_rate_percent: 10.75,
    },
  ],
};

export const DEMO_SALES_DECLINE: SalesDeclineData = {
  monthly_comparison: DEMO_MONTHLY_SALES.map((item, idx) => {
    const prev = idx > 0 ? DEMO_MONTHLY_SALES[idx - 1].revenue : null;
    const change = prev !== null ? item.revenue - prev : null;
    return {
      month: item.month,
      revenue: item.revenue,
      previous_month_revenue: prev,
      change_amount: change,
      change_percent: item.growth_percent,
    };
  }),
  customer_contributions: [
    {
      customer_id: 'CUST-001',
      customer_name: 'Apex Auto Components Pvt. Ltd.',
      earlier_period_revenue: 5_750_000,
      recent_period_revenue: 5_050_000,
      variance_amount: -700_000,
      variance_percent: -12.17,
    },
    {
      customer_id: 'CUST-003',
      customer_name: 'Narmada Packaging Industries',
      earlier_period_revenue: 3_620_000,
      recent_period_revenue: 2_980_000,
      variance_amount: -640_000,
      variance_percent: -17.68,
    },
    {
      customer_id: 'CUST-004',
      customer_name: 'Sahyadri Agro Pipes LLP',
      earlier_period_revenue: 2_890_000,
      recent_period_revenue: 2_310_000,
      variance_amount: -580_000,
      variance_percent: -20.07,
    },
  ],
  product_contributions: [
    {
      product_category: 'Injection Moulded Auto Housings',
      earlier_period_revenue: 8_900_000,
      recent_period_revenue: 7_750_000,
      variance_amount: -1_150_000,
      variance_percent: -12.92,
    },
    {
      product_category: 'HDPE Industrial Crates & Caps',
      earlier_period_revenue: 6_450_000,
      recent_period_revenue: 5_620_000,
      variance_amount: -830_000,
      variance_percent: -12.87,
    },
    {
      product_category: 'Precision Electrical Enclosures',
      earlier_period_revenue: 4_810_000,
      recent_period_revenue: 4_270_000,
      variance_amount: -540_000,
      variance_percent: -11.23,
    },
  ],
  findings: [
    'Monthly invoiced sales contracted in June 2026 (-7.58% MoM) and July 2026 (-7.29% MoM) from May 2026 peak levels.',
    'H2 revenue (Jun–Nov 2026: INR 1,76,40,000) was 12.5% lower than H1 (Dec 2025–May 2026: INR 2,01,60,000) across the synthetic ledger.',
    'Quantified variance is concentrated in Apex Auto Components, Narmada Packaging, and Sahyadri Agro Pipes vouchers.',
  ],
  missing_evidence: [
    'Qualitative commercial causes (order cancellations, plant downtime, or pricing revisions) are not captured in Tally XML vouchers.',
    'Customer purchase-order backlogs are outside the imported accounting records.',
  ],
  sources: [
    'Sales Register Vouchers (Dec 2025 – Nov 2026)',
    'Party-wise Ledger Summary',
  ],
};

export const DEFAULT_DEMO_SHARING_PERMISSIONS: SharingPermissions = {
  revenue_summary: true,
  receivables_summary: true,
  existing_debt: true,
  cash_flow_summary: false,
  customer_concentration: true,
  customer_identities: false,
  customer_transactions: false,
  supplier_details: false,
  expense_details: false,
  bank_details: false,
};

export const INITIAL_DEMO_DATA_REQUESTS: DataRequestItem[] = [
  {
    id: 'REQ-1001',
    category: 'cash_flow_summary',
    reason:
      'Need 12-month operating inflow and outflow schedule to verify monthly cash buffer for the INR 45,00,000 moulding machine EMI.',
    status: 'pending',
    created_at: '2026-11-26',
    requested_by: 'Ms. Iyer',
    responded_at: null,
    response_note: null,
  },
];
