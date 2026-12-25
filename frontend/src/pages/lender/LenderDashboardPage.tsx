import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Landmark,
  Lock,
  RefreshCw,
  ShieldAlert,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { DemoDataNotice } from '../../components/financial/DemoDataNotice';
import { LenderReportingFilterBar } from '../../components/financial/LenderReportingFilterBar';
import { RequestAccessLink } from '../../components/financial/RequestAccessLink';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CurrencyDisplay,
  ErrorState,
  MetricCard,
  PageHeader,
  RestrictedDataCard,
} from '../../components/ui';
import { PORTAL_PROFILES, PROJECT_CONTEXT, ROUTES } from '../../config/routes';
import { useSectionQuery } from '../../hooks/useSectionQuery';
import { getLenderCreditOverview } from '../../services/financialApi';
import type { ReportingQueryParams } from '../../types/api';
import { formatIndianCurrency, formatReportingRange } from '../../utils/format';

const FIELD_LABEL_MAP: Record<string, { label: string; category: string }> = {
  annual_revenue: { label: 'Annual Revenue', category: 'revenue_summary' },
  total_receivables: {
    label: 'Outstanding Receivables',
    category: 'receivables_summary',
  },
  existing_debt: { label: 'Existing Debt', category: 'existing_debt' },
  estimated_dscr: {
    label: 'Estimated Repayment Coverage (DSCR)',
    category: 'cash_flow_summary',
  },
  cash_flow_summary: {
    label: '12-Month Cash Flow Schedule',
    category: 'cash_flow_summary',
  },
};

export function LenderDashboardPage() {
  const { t } = useTranslation();
  const [appliedFilter, setAppliedFilter] = useState<ReportingQueryParams>({});

  useEffect(() => {
    document.title = `Underwriting Summary · Lender Portal | ${PROJECT_CONTEXT.platformName}`;
  }, []);

  const fetchOverview = useCallback(
    (signal: AbortSignal) => getLenderCreditOverview(appliedFilter, signal),
    [appliedFilter],
  );
  const overview = useSectionQuery(fetchOverview, {
    refetchOnPermissionChange: true,
  });

  const data = overview.data;
  const restrictedSet = new Set(data?.restricted_fields ?? []);
  const reportingRange = overview.metadata
    ? formatReportingRange(
        overview.metadata.period_start,
        overview.metadata.period_end,
      )
    : PROJECT_CONTEXT.reportingPeriod;

  const isFieldRestricted = (field: string, fallbackCategory?: string) =>
    restrictedSet.has(field) ||
    (fallbackCategory ? restrictedSet.has(fallbackCategory) : false);

  const authorizedItems = [
    !isFieldRestricted('annual_revenue', 'revenue_summary') &&
    data?.annual_revenue !== undefined &&
    data?.annual_revenue !== null
      ? 'Annual Revenue Summary'
      : null,
    !isFieldRestricted('total_receivables', 'receivables_summary') &&
    data?.total_receivables !== undefined &&
    data?.total_receivables !== null
      ? 'Receivables Total'
      : null,
    !isFieldRestricted('existing_debt', 'existing_debt') &&
    data?.existing_debt !== undefined &&
    data?.existing_debt !== null
      ? 'Existing Debt Obligations'
      : null,
    !isFieldRestricted('estimated_dscr', 'cash_flow_summary') &&
    data?.estimated_dscr !== undefined &&
    data?.estimated_dscr !== null
      ? 'Pro-Forma Repayment Coverage (DSCR)'
      : null,
  ].filter(Boolean) as string[];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('lenderDash.title')}
        description={t('lenderDash.description')}
        contextLabel={`${t('common.lenderPortal')} · ${PORTAL_PROFILES.lender.userName}`}
        contextTone="lender"
        reportingPeriod={reportingRange}
        actions={
          <>
            <DemoDataNotice metadata={overview.metadata} />
            <Button
              variant="outline"
              size="sm"
              onClick={overview.refresh}
              disabled={overview.isLoading}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              {t('common.refresh')}
            </Button>
          </>
        }
      />

      <LenderReportingFilterBar
        mode="range"
        appliedFilter={appliedFilter}
        onApply={setAppliedFilter}
        disabled={overview.isLoading}
      />

      {overview.isRestricted ? (
        <RestrictedDataCard
          title="Credit Overview Restricted"
          description={
            overview.errorMessage ??
            'The borrower has not shared overview disclosures yet.'
          }
          action={
            <RequestAccessLink
              category={overview.requiredPermission ?? undefined}
            />
          }
        />
      ) : overview.isError ? (
        <ErrorState
          title="Unable to load underwriting overview"
          message={
            overview.errorMessage ??
            'Credit overview details could not be loaded.'
          }
          onRetry={overview.refresh}
        />
      ) : (
        <>
          {/* Borrower & Facility Header Card */}
          <Card>
            <CardContent className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="lender">Borrower Application</Badge>
                  <span className="text-xs text-slate-500">
                    Period: {reportingRange}
                  </span>
                </div>
                <h2 className="text-lg font-semibold text-slate-900">
                  {data?.business_name ?? PROJECT_CONTEXT.businessName}
                </h2>
                <p className="text-xs text-slate-600">
                  Loan Purpose:{' '}
                  <span className="font-medium text-slate-800">
                    {data?.loan_purpose ?? 'Unavailable'}
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 lg:text-right">
                <div className="rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-blue-900">
                    {t('lenderDash.requestedFacility')}
                  </p>
                  <p className="mt-0.5 text-lg font-semibold text-blue-950">
                    {data?.requested_loan_amount !== undefined &&
                    data?.requested_loan_amount !== null ? (
                      <CurrencyDisplay value={data.requested_loan_amount} />
                    ) : (
                      'Unavailable'
                    )}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Authorized Headline Financial Metrics */}
          <section aria-label="Authorized financial indicators">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <MetricCard
                label={t('lenderDash.annualRevenue')}
                value={data?.annual_revenue}
                isCurrency
                compactCurrency
                isLoading={overview.isLoading}
                isRestricted={isFieldRestricted('annual_revenue', 'revenue_summary')}
                restrictedMessage="Restricted by owner"
                icon={<TrendingUp className="h-4 w-4" />}
                helperText={
                  !isFieldRestricted('annual_revenue', 'revenue_summary') &&
                  typeof data?.annual_revenue === 'number'
                    ? formatIndianCurrency(data.annual_revenue)
                    : undefined
                }
                reportingDate={reportingRange}
              />

              <MetricCard
                label={t('lenderDash.outstandingReceivables')}
                value={data?.total_receivables}
                isCurrency
                compactCurrency
                isLoading={overview.isLoading}
                isRestricted={isFieldRestricted(
                  'total_receivables',
                  'receivables_summary',
                )}
                restrictedMessage="Restricted by owner"
                helperText={
                  !isFieldRestricted(
                    'total_receivables',
                    'receivables_summary',
                  ) && typeof data?.total_receivables === 'number'
                    ? formatIndianCurrency(data.total_receivables)
                    : undefined
                }
                reportingDate="Open balances"
              />

              <MetricCard
                label={t('lenderDash.existingDebt')}
                value={data?.existing_debt}
                isCurrency
                compactCurrency
                isLoading={overview.isLoading}
                isRestricted={isFieldRestricted('existing_debt')}
                restrictedMessage="Restricted by owner"
                icon={<Landmark className="h-4 w-4" />}
                helperText={
                  !isFieldRestricted('existing_debt') &&
                  typeof data?.existing_debt === 'number'
                    ? formatIndianCurrency(data.existing_debt)
                    : undefined
                }
                reportingDate="Current obligation"
              />

              <MetricCard
                label={t('lenderDash.repaymentCoverage')}
                value={
                  isFieldRestricted('estimated_dscr', 'cash_flow_summary')
                    ? undefined
                    : data?.estimated_dscr !== null &&
                        data?.estimated_dscr !== undefined
                      ? `${data.estimated_dscr.toFixed(2)}x`
                      : null
                }
                isLoading={overview.isLoading}
                isRestricted={isFieldRestricted(
                  'estimated_dscr',
                  'cash_flow_summary',
                )}
                restrictedMessage="Restricted by owner"
                helperText={
                  !isFieldRestricted('estimated_dscr', 'cash_flow_summary')
                    ? 'Backend DSCR coverage'
                    : undefined
                }
                statusLabel={
                  !isFieldRestricted('estimated_dscr', 'cash_flow_summary') &&
                  typeof data?.estimated_dscr === 'number'
                    ? data.estimated_dscr >= 1.5
                      ? 'Adequate'
                      : 'Tight'
                    : undefined
                }
                statusTone={
                  !isFieldRestricted('estimated_dscr', 'cash_flow_summary') &&
                  typeof data?.estimated_dscr === 'number'
                    ? data.estimated_dscr >= 1.5
                      ? 'success'
                      : 'warning'
                    : 'neutral'
                }
              />
            </div>
          </section>

          {/* Desktop-first 2-column analyst section */}
          <section
            aria-label="Underwriting scope and risk analysis links"
            className="grid grid-cols-1 lg:grid-cols-12 gap-5"
          >
            {/* Left: Authorized Scope + Risk Modules */}
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle>Detailed Risk Analysis Modules</CardTitle>
                <CardDescription>
                  Navigate to authorized underwriting views for revenue, buyer
                  reliance, and receivables ageing
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Link
                    to={ROUTES.LENDER.REVENUE}
                    className="rounded-lg border border-slate-200 p-3.5 hover:border-blue-300 hover:bg-blue-50/40 transition-colors flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-center justify-between">
                      <TrendingUp className="h-4 w-4 text-blue-900" aria-hidden="true" />
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        Revenue Stability
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Volatility, highs/lows &amp; Jun–Jul dip
                      </p>
                    </div>
                  </Link>

                  <Link
                    to={ROUTES.LENDER.CUSTOMERS}
                    className="rounded-lg border border-slate-200 p-3.5 hover:border-blue-300 hover:bg-blue-50/40 transition-colors flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-center justify-between">
                      <Users className="h-4 w-4 text-blue-900" aria-hidden="true" />
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        Customer Concentration
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Top 3 buyer share &amp; identity scope
                      </p>
                    </div>
                  </Link>

                  <Link
                    to={ROUTES.LENDER.PAYMENT_RISK}
                    className="rounded-lg border border-slate-200 p-3.5 hover:border-blue-300 hover:bg-blue-50/40 transition-colors flex flex-col justify-between gap-2"
                  >
                    <div className="flex items-center justify-between">
                      <ShieldAlert className="h-4 w-4 text-blue-900" aria-hidden="true" />
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        Payment Risk
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Invoice ageing buckets &amp; duration
                      </p>
                    </div>
                  </Link>
                </div>

                <div className="pt-3 border-t border-slate-100">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 mb-2">
                    Authorized Financial Disclosures
                  </p>
                  {authorizedItems.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No headline financial metrics are currently shared.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {authorizedItems.map((item) => (
                        <Badge key={item} tone="lender">
                          {item}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Right: Restricted & Missing Information */}
            <Card className="lg:col-span-5">
              <CardHeader action={<RequestAccessLink />}>
                <CardTitle>Restricted &amp; Missing Information</CardTitle>
                <CardDescription>
                  Disclosures withheld by the owner or absent from current records
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 mb-2">
                    Restricted Fields
                  </p>
                  {!data?.restricted_fields ||
                  data.restricted_fields.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      All overview fields are currently authorized.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {data.restricted_fields.map((field) => {
                        const meta = FIELD_LABEL_MAP[field];
                        return (
                          <li
                            key={field}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                          >
                            <span className="inline-flex items-center gap-2 font-medium text-slate-800">
                              <Lock
                                className="h-3.5 w-3.5 text-slate-500"
                                aria-hidden="true"
                              />
                              {meta?.label ?? field}
                            </span>
                            <RequestAccessLink
                              category={meta?.category ?? field}
                              label="Request"
                            />
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-600 mb-2">
                    Missing Information Notices
                  </p>
                  {!data?.missing_information ||
                  data.missing_information.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No missing information gaps reported.
                    </p>
                  ) : (
                    <ul className="space-y-1.5 text-xs text-amber-900">
                      {data.missing_information.map((note) => (
                        <li
                          key={note}
                          className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2"
                        >
                          <AlertCircle
                            className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-700"
                            aria-hidden="true"
                          />
                          <span>{note}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </CardContent>
            </Card>
          </section>
        </>
      )}
    </div>
  );
}
