import type { ReactNode } from 'react';
import { Calendar } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { cn } from '../../utils/cn';
import { Badge, type BadgeTone } from './Badge';

const ROUTE_PAGE_KEY: Record<string, string> = {
  '/owner/dashboard': 'ownerDashboard',
  '/owner/receivables': 'ownerReceivables',
  '/owner/revenue': 'ownerRevenue',
  '/owner/cash-flow': 'ownerCashFlow',
  '/owner/loan-affordability': 'ownerLoanAffordability',
  '/owner/sharing': 'ownerSharing',
  '/owner/requests': 'ownerRequests',
  '/owner/assistant': 'ownerAssistant',
  '/lender/dashboard': 'lenderDashboard',
  '/lender/revenue': 'lenderRevenue',
  '/lender/customers': 'lenderCustomers',
  '/lender/payment-risk': 'lenderPaymentRisk',
  '/lender/debt': 'lenderDebt',
  '/lender/credit-assessment': 'lenderCreditAssessment',
  '/lender/requests': 'lenderRequests',
  '/lender/assistant': 'lenderAssistant',
};

export interface PageHeaderProps {
  title: string;
  description?: string;
  contextLabel?: string;
  contextTone?: BadgeTone;
  reportingPeriod?: string;
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  description,
  contextLabel,
  contextTone = 'neutral',
  reportingPeriod,
  actions,
  className,
}: PageHeaderProps) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const pageKey = ROUTE_PAGE_KEY[pathname];
  const resolvedTitle = pageKey ? t(`pages.${pageKey}.title`, title) : title;
  const resolvedDescription =
    pageKey && description
      ? t(`pages.${pageKey}.subtitle`, description)
      : description;

  return (
    <div
      className={cn(
        'flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between pb-5 border-b border-slate-200',
        className,
      )}
    >
      <div className="min-w-0">
        {(contextLabel || reportingPeriod) && (
          <div className="flex flex-wrap items-center gap-2 mb-2">
            {contextLabel && <Badge tone={contextTone}>{contextLabel}</Badge>}
            {reportingPeriod && (
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>{t('common.period', 'Period')}: {reportingPeriod}</span>
              </span>
            )}
          </div>
        )}
        <h1 className="text-2xl sm:text-[1.75rem] font-semibold tracking-tight text-slate-900">
          {resolvedTitle}
        </h1>
        {resolvedDescription && (
          <p className="mt-1 text-sm text-slate-600 max-w-2xl leading-relaxed">
            {resolvedDescription}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}
