import type { SharingCategory } from '../types/permissions';

export interface SharingCategoryMeta {
  key: SharingCategory;
  label: string;
  description: string;
  sensitivity: 'standard' | 'sensitive';
}

export const SHARING_CATEGORY_LIST: SharingCategory[] = [
  'revenue_summary',
  'receivables_summary',
  'existing_debt',
  'cash_flow_summary',
  'customer_concentration',
  'customer_identities',
  'customer_transactions',
  'supplier_details',
  'expense_details',
  'bank_details',
];

export const SHARING_CATEGORY_META: Record<SharingCategory, SharingCategoryMeta> = {
  revenue_summary: {
    key: 'revenue_summary',
    label: 'Revenue Summary',
    description:
      'Annualized revenue total, monthly sales trajectory, and sequential growth stability.',
    sensitivity: 'standard',
  },
  receivables_summary: {
    key: 'receivables_summary',
    label: 'Receivables Summary & Ageing',
    description:
      'Total money owed by customers, invoice-age buckets, and average collection duration.',
    sensitivity: 'standard',
  },
  existing_debt: {
    key: 'existing_debt',
    label: 'Existing Debt Obligations',
    description:
      'Current loan balances, principal repaid, interest paid, and existing monthly debt service.',
    sensitivity: 'standard',
  },
  cash_flow_summary: {
    key: 'cash_flow_summary',
    label: 'Cash Flow & Repayment Coverage',
    description:
      'Monthly cash inflows, outflows, operating surplus available for repayments, and pro-forma DSCR.',
    sensitivity: 'sensitive',
  },
  customer_concentration: {
    key: 'customer_concentration',
    label: 'Customer Concentration',
    description:
      'Top buyer revenue shares and single-customer reliance percentages (anonymized unless identities are shared).',
    sensitivity: 'standard',
  },
  customer_identities: {
    key: 'customer_identities',
    label: 'Customer Identities',
    description:
      'Actual customer business names instead of anonymized labels like Customer A and Customer B.',
    sensitivity: 'sensitive',
  },
  customer_transactions: {
    key: 'customer_transactions',
    label: 'Customer Transactions',
    description:
      'Individual customer invoice numbers, voucher dates, and line-level payment histories.',
    sensitivity: 'sensitive',
  },
  supplier_details: {
    key: 'supplier_details',
    label: 'Supplier Details',
    description:
      'Vendor names, supplier payable balances, and raw-material procurement counterparties.',
    sensitivity: 'sensitive',
  },
  expense_details: {
    key: 'expense_details',
    label: 'Expense Details',
    description:
      'Granular operating cost breakdowns across resin purchases, labour, utilities, and overheads.',
    sensitivity: 'sensitive',
  },
  bank_details: {
    key: 'bank_details',
    label: 'Bank Details',
    description:
      'Bank ledger identifiers, account balances, and institution-level liquidity statements.',
    sensitivity: 'sensitive',
  },
};

export function getSharingCategoryLabel(category: string): string {
  if (category in SHARING_CATEGORY_META) {
    return SHARING_CATEGORY_META[category as SharingCategory].label;
  }
  return category;
}
