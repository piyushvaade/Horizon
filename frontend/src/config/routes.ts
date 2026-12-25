import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  BadgeIndianRupee,
  Bot,
  ClipboardCheck,
  FileText,
  Landmark,
  LayoutDashboard,
  MessageSquareMore,
  Receipt,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';

export type UserRole = 'owner' | 'lender';

export const ROUTES = {
  HOME: '/',
  LOGIN: '/login',
  OWNER: {
    ROOT: '/owner',
    DASHBOARD: '/owner/dashboard',
    RECEIVABLES: '/owner/receivables',
    REVENUE: '/owner/revenue',
    CASH_FLOW: '/owner/cash-flow',
    LOAN_AFFORDABILITY: '/owner/loan-affordability',
    SHARING: '/owner/sharing',
    REQUESTS: '/owner/requests',
    APPLICATIONS: '/owner/applications',
    MESSAGES: '/owner/messages',
    ASSISTANT: '/owner/assistant',
  },
  LENDER: {
    ROOT: '/lender',
    DASHBOARD: '/lender/dashboard',
    REVENUE: '/lender/revenue',
    CUSTOMERS: '/lender/customers',
    PAYMENT_RISK: '/lender/payment-risk',
    DEBT: '/lender/debt',
    CREDIT_ASSESSMENT: '/lender/credit-assessment',
    REQUESTS: '/lender/requests',
    APPLICATIONS: '/lender/applications',
    MESSAGES: '/lender/messages',
    ASSISTANT: '/lender/assistant',
  },
} as const;

export const PROJECT_CONTEXT = {
  platformName: 'Horizon',
  businessName: 'Shree Ganesh Polymers',
  ownerName: 'Mr. Kulkarni',
  lenderName: 'Ms. Iyer',
  proposedLoanLabel: 'INR 45,00,000 · New Moulding Machine',
  reportingPeriod: 'Dec 2025 – Nov 2026',
  dataSource: 'Tally XML Accounting Records',
} as const;

export interface PortalProfile {
  role: UserRole;
  label: string;
  userName: string;
  subtitle: string;
  defaultPath: string;
}

export const PORTAL_PROFILES: Record<UserRole, PortalProfile> = {
  owner: {
    role: 'owner',
    label: 'Owner Portal',
    userName: PROJECT_CONTEXT.ownerName,
    subtitle: `${PROJECT_CONTEXT.businessName} · Business Operations`,
    defaultPath: ROUTES.OWNER.DASHBOARD,
  },
  lender: {
    role: 'lender',
    label: 'Lender Portal',
    userName: PROJECT_CONTEXT.lenderName,
    subtitle: `${PROJECT_CONTEXT.businessName} · Credit Underwriting`,
    defaultPath: ROUTES.LENDER.DASHBOARD,
  },
};

export interface NavRouteConfig {
  id: string;
  path: string;
  role: UserRole;
  title: string;
  navLabel: string;
  mobileLabel?: string;
  primaryMobile?: boolean;
  section?: string;
  description: string;
  icon: LucideIcon;
}

export const OWNER_ROUTES: NavRouteConfig[] = [
  {
    id: 'owner-dashboard',
    path: ROUTES.OWNER.DASHBOARD,
    role: 'owner',
    title: 'Owner Overview',
    navLabel: 'Overview',
    mobileLabel: 'Overview',
    primaryMobile: true,
    description:
      'Consolidated operational view for Shree Ganesh Polymers across revenue, receivables, liquidity, and loan readiness.',
    icon: LayoutDashboard,
  },
  {
    id: 'owner-receivables',
    path: ROUTES.OWNER.RECEIVABLES,
    role: 'owner',
    title: 'Receivables & Ageing',
    navLabel: 'Receivables',
    description:
      'Customer invoice ageing buckets, overdue follow-ups, and collection cycle tracking.',
    icon: Receipt,
  },
  {
    id: 'owner-revenue',
    path: ROUTES.OWNER.REVENUE,
    role: 'owner',
    title: 'Revenue Performance',
    navLabel: 'Revenue',
    description:
      'Monthly sales trends, seasonality patterns, and top product/customer revenue drivers.',
    icon: TrendingUp,
  },
  {
    id: 'owner-cash-flow',
    path: ROUTES.OWNER.CASH_FLOW,
    role: 'owner',
    title: 'Cash Flow & Liquidity',
    navLabel: 'Cash Flow',
    mobileLabel: 'Cash Flow',
    primaryMobile: true,
    description:
      'Operating inflows, supplier outflows, working capital runway, and monthly net liquidity.',
    icon: Activity,
  },
  {
    id: 'owner-loan-affordability',
    path: ROUTES.OWNER.LOAN_AFFORDABILITY,
    role: 'owner',
    title: 'Loan Affordability',
    navLabel: 'Affordability',
    mobileLabel: 'Loan Fit',
    primaryMobile: true,
    description:
      'Serviceability readiness for the proposed INR 45,00,000 moulding machine term loan.',
    icon: BadgeIndianRupee,
  },
  {
    id: 'owner-sharing',
    path: ROUTES.OWNER.SHARING,
    role: 'owner',
    title: 'Data Sharing Controls',
    navLabel: 'Sharing',
    mobileLabel: 'Sharing',
    primaryMobile: true,
    description:
      'Granular consent controls determining which financial disclosures Ms. Iyer can access.',
    icon: ShieldCheck,
  },
  {
    id: 'owner-requests',
    path: ROUTES.OWNER.REQUESTS,
    role: 'owner',
    title: 'Lender Requests',
    navLabel: 'Requests',
    description:
      'Review and respond to underwriting document or clarification requests from Ms. Iyer.',
    icon: MessageSquareMore,
  },
  {
    id: 'owner-applications',
    path: ROUTES.OWNER.APPLICATIONS,
    role: 'owner',
    title: 'My Loan Applications',
    navLabel: 'Loan Applications',
    mobileLabel: 'Applications',
    description:
      'Track application status, upload requested documents, and view loan terms.',
    icon: FileText,
  },
  {
    id: 'owner-messages',
    path: ROUTES.OWNER.MESSAGES,
    role: 'owner',
    title: 'Messages',
    navLabel: 'Messages',
    mobileLabel: 'Messages',
    description:
      'Direct application-specific messaging with your assigned lender.',
    icon: MessageSquareMore,
  },
  {
    id: 'owner-assistant',
    path: ROUTES.OWNER.ASSISTANT,
    role: 'owner',
    title: 'Owner AI Assistant',
    navLabel: 'AI Assistant',
    description:
      'Conversational financial insights grounded in Shree Ganesh Polymers Tally records.',
    icon: Bot,
  },
];

export const LENDER_ROUTES: NavRouteConfig[] = [
  {
    id: 'lender-dashboard',
    path: ROUTES.LENDER.DASHBOARD,
    role: 'lender',
    title: 'Underwriting Summary',
    navLabel: 'Overview',
    section: 'Financial Analysis',
    description:
      'Executive credit view for Shree Ganesh Polymers (Proposed INR 45,00,000 Moulding Machine Loan).',
    icon: LayoutDashboard,
  },
  {
    id: 'lender-revenue',
    path: ROUTES.LENDER.REVENUE,
    role: 'lender',
    title: 'Verified Revenue Analysis',
    navLabel: 'Revenue',
    section: 'Financial Analysis',
    description:
      'Top-line stability, month-over-month consistency, and seasonality assessment.',
    icon: TrendingUp,
  },
  {
    id: 'lender-customers',
    path: ROUTES.LENDER.CUSTOMERS,
    role: 'lender',
    title: 'Customer Concentration',
    navLabel: 'Customers',
    section: 'Financial Analysis',
    description:
      'Buyer diversification, top-5 customer reliance, and repeat business stability.',
    icon: Users,
  },
  {
    id: 'lender-payment-risk',
    path: ROUTES.LENDER.PAYMENT_RISK,
    role: 'lender',
    title: 'Payment & Collection Risk',
    navLabel: 'Payment Risk',
    section: 'Financial Analysis',
    description:
      'Debtor days, overdue exposure, and receivable realization reliability.',
    icon: ShieldAlert,
  },
  {
    id: 'lender-debt',
    path: ROUTES.LENDER.DEBT,
    role: 'lender',
    title: 'Debt & Obligations',
    navLabel: 'Debt',
    section: 'Financial Analysis',
    description:
      'Existing borrowings, interest burden, and leverage capacity prior to the INR 45,00,000 facility.',
    icon: Landmark,
  },
  {
    id: 'lender-credit-assessment',
    path: ROUTES.LENDER.CREDIT_ASSESSMENT,
    role: 'lender',
    title: 'Credit Assessment',
    navLabel: 'Credit Assessment',
    section: 'Underwriting & Workflow',
    description:
      'Structured credit evaluation, risk mitigants, and proposed machine loan recommendation.',
    icon: ClipboardCheck,
  },
  {
    id: 'lender-requests',
    path: ROUTES.LENDER.REQUESTS,
    role: 'lender',
    title: 'Information Requests',
    navLabel: 'Requests',
    section: 'Underwriting & Workflow',
    description:
      'Request additional financial disclosures or clarifications from Mr. Kulkarni.',
    icon: FileText,
  },
  {
    id: 'lender-applications',
    path: ROUTES.LENDER.APPLICATIONS,
    role: 'lender',
    title: 'Loan Applications',
    navLabel: 'Loan Applications',
    mobileLabel: 'Applications',
    section: 'Underwriting & Workflow',
    description:
      'Review submitted applications, verify documents, and record decisions.',
    icon: ClipboardCheck,
  },
  {
    id: 'lender-messages',
    path: ROUTES.LENDER.MESSAGES,
    role: 'lender',
    title: 'Messages',
    navLabel: 'Messages',
    mobileLabel: 'Messages',
    section: 'Underwriting & Workflow',
    description:
      'Direct application-specific messaging with the business owner.',
    icon: MessageSquareMore,
  },
  {
    id: 'lender-assistant',
    path: ROUTES.LENDER.ASSISTANT,
    role: 'lender',
    title: 'Underwriting AI Assistant',
    navLabel: 'AI Assistant',
    section: 'Underwriting & Workflow',
    description:
      'Lender-scoped AI underwriting assistant respecting active owner sharing boundaries.',
    icon: Bot,
  },
];

export const ALL_PORTAL_ROUTES: NavRouteConfig[] = [...OWNER_ROUTES, ...LENDER_ROUTES];

export function getRouteMeta(pathname: string): NavRouteConfig | undefined {
  return ALL_PORTAL_ROUTES.find((route) => route.path === pathname);
}
