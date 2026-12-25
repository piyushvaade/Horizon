import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DemoDataNotice } from '../../components/financial/DemoDataNotice';
import { LenderReportingFilterBar } from '../../components/financial/LenderReportingFilterBar';
import { MonthlyRevenueLineChart } from '../../components/financial/MonthlyRevenueLineChart';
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
  DataTable,
  ErrorState,
  MetricCard,
  PageHeader,
  RestrictedDataCard,
  type DataTableColumn,
} from '../../components/ui';
import { PORTAL_PROFILES, PROJECT_CONTEXT } from '../../config/routes';
import { useSectionQuery } from '../../hooks/useSectionQuery';
import { getRevenueStability } from '../../services/financialApi';
import type { ReportingQueryParams } from '../../types/api';
import type { MonthlySalePoint } from '../../types/financial';
import {
  formatIndianCurrency,
  formatMonthLabel,
  formatReportingRange,
  formatSignedPercent,
} from '../../utils/format';

export function LenderRevenuePage() {
  const { t } = useTranslation();
  const [appliedFilter, setAppliedFilter] = useState<ReportingQueryParams>({});

  useEffect(() => {
    document.title = `Revenue Stability · Lender Portal | ${PROJECT_CONTEXT.platformName}`;
  }, []);

  const fetchRevenue = useCallback(
    (signal: AbortSignal) => getRevenueStability(appliedFilter, signal),
    [appliedFilter],
  );
  const revenue = useSectionQuery(fetchRevenue, {
    refetchOnPermissionChange: true,
  });

  const data = revenue.data;
  const restrictedSet = new Set(data?.restricted_fields ?? []);
  const monthlySalesRestricted = restrictedSet.has('monthly_sales');
  const series = useMemo(() => data?.monthly_sales ?? [], [data]);

  const juneEntry = useMemo(
    () => series.find((m) => m.month === '2026-06') ?? null,
    [series],
  );
  const julyEntry = useMemo(
    () => series.find((m) => m.month === '2026-07') ?? null,
    [series],
  );

  const reportingRange = revenue.metadata
    ? formatReportingRange(
        revenue.metadata.period_start,
        revenue.metadata.period_end,
      )
    : PROJECT_CONTEXT.reportingPeriod;

  const monthlyColumns: DataTableColumn<MonthlySalePoint>[] = [
    {
      key: 'month',
      header: t('lenderRev.colMonth'),
      render: (row) => (
        <span className="font-medium text-slate-900 whitespace-nowrap">
          {formatMonthLabel(row.month)}
        </span>
      ),
    },
    {
      key: 'revenue',
      header: t('lenderRev.colRevenue'),
      align: 'right',
      render: (row) => (
        <CurrencyDisplay value={row.revenue} className="text-slate-900" />
      ),
    },
    {
      key: 'growth_percent',
      header: t('lenderRev.colGrowth'),
      align: 'right',
      render: (row) => {
        if (row.growth_percent === null || row.growth_percent === undefined) {
          return <span className="text-xs text-slate-500">Baseline</span>;
        }
        return (
          <span
            className={
              row.growth_percent < 0
                ? 'tabular-nums font-medium text-red-700'
                : 'tabular-nums font-medium text-emerald-700'
            }
          >
            {formatSignedPercent(row.growth_percent, 'Baseline')}
          </span>
        );
      },
    },
    {
      key: 'flag',
      header: t('lenderRev.colSignal'),
      render: (row) => {
        if (row.month === '2026-06' || row.month === '2026-07') {
          return <Badge tone="danger">Jun–Jul Decline</Badge>;
        }
        if (row.growth_percent !== null && row.growth_percent < 0) {
          return <Badge tone="warning">Contraction</Badge>;
        }
        return <Badge tone="neutral">Stable / Growth</Badge>;
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.lenderRevenue.title')}
        description={t('pages.lenderRevenue.subtitle')}
        contextLabel={`${t('common.lenderPortal')} · ${PORTAL_PROFILES.lender.userName}`}
        contextTone="lender"
        reportingPeriod={reportingRange}
        actions={
          <>
            <DemoDataNotice metadata={revenue.metadata} />
            <Button
              variant="outline"
              size="sm"
              onClick={revenue.refresh}
              disabled={revenue.isLoading}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
          </>
        }
      />

      <LenderReportingFilterBar
        mode="range"
        appliedFilter={appliedFilter}
        onApply={setAppliedFilter}
        disabled={revenue.isLoading}
      />

      {revenue.isRestricted ? (
        <RestrictedDataCard
          title="Revenue Stability Restricted"
          description={
            revenue.errorMessage ??
            'The owner has not shared revenue stability information.'
          }
          action={
            <RequestAccessLink
              category={revenue.requiredPermission ?? 'revenue_summary'}
            />
          }
        />
      ) : revenue.isError ? (
        <ErrorState
          title="Unable to load revenue stability"
          message={
            revenue.errorMessage ??
            'Revenue stability metrics could not be loaded.'
          }
          onRetry={revenue.refresh}
        />
      ) : (
        <>
          {/* Benchmark Metrics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label={t('lenderRev.avgMonthly')}
              value={data?.average_monthly_revenue}
              isCurrency
              compactCurrency
              isLoading={revenue.isLoading}
              icon={<Activity className="h-4 w-4" />}
              helperText={
                typeof data?.average_monthly_revenue === 'number'
                  ? formatIndianCurrency(data.average_monthly_revenue)
                  : undefined
              }
            />

            <MetricCard
              label={t('lenderRev.highestMonth')}
              value={data?.highest_revenue_month?.revenue}
              isCurrency
              compactCurrency
              isLoading={revenue.isLoading}
              icon={<TrendingUp className="h-4 w-4" />}
              helperText={
                data?.highest_revenue_month
                  ? `${formatMonthLabel(data.highest_revenue_month.month)} (${formatIndianCurrency(data.highest_revenue_month.revenue)})`
                  : undefined
              }
            />

            <MetricCard
              label={t('lenderRev.lowestMonth')}
              value={data?.lowest_revenue_month?.revenue}
              isCurrency
              compactCurrency
              isLoading={revenue.isLoading}
              icon={<TrendingDown className="h-4 w-4" />}
              helperText={
                data?.lowest_revenue_month
                  ? `${formatMonthLabel(data.lowest_revenue_month.month)} (${formatIndianCurrency(data.lowest_revenue_month.revenue)})`
                  : undefined
              }
            />

            <MetricCard
              label={t('lenderRev.volatility')}
              value={
                data?.revenue_volatility_percent !== null &&
                data?.revenue_volatility_percent !== undefined
                  ? `${data.revenue_volatility_percent.toFixed(2)}%`
                  : null
              }
              isLoading={revenue.isLoading}
              helperText="Monthly dispersion (CV)"
              statusLabel={
                typeof data?.revenue_volatility_percent === 'number'
                  ? data.revenue_volatility_percent <= 15
                    ? 'Moderate Dispersion'
                    : 'Elevated Volatility'
                  : undefined
              }
              statusTone={
                typeof data?.revenue_volatility_percent === 'number'
                  ? data.revenue_volatility_percent <= 15
                    ? 'lender'
                    : 'warning'
                  : 'neutral'
              }
            />
          </div>

          {/* Partial restriction check for monthly_sales */}
          {monthlySalesRestricted ? (
            <RestrictedDataCard
              title="Monthly Sales Granularity Restricted"
              description="Summary revenue benchmarks are shared, but month-by-month sales series is restricted by owner consent settings."
              action={<RequestAccessLink category="revenue_summary" />}
            />
          ) : (
            <>
              {(juneEntry || julyEntry) && (
                <Card padding="sm" className="border-red-200 bg-red-50/40">
                  <div className="flex items-start gap-2.5 text-xs">
                    <TrendingDown
                      className="h-4 w-4 shrink-0 mt-0.5 text-red-700"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-semibold text-red-950">
                        June &amp; July 2026 Sequential Decline Observed
                      </p>
                      <p className="mt-0.5 text-slate-700">
                        June 2026 ({formatSignedPercent(juneEntry?.growth_percent, 'Baseline')}) and
                        July 2026 ({formatSignedPercent(julyEntry?.growth_percent, 'Baseline')})
                        contracted consecutively, consistent with the owner
                        revenue ledger for the same period.
                      </p>
                    </div>
                  </div>
                </Card>
              )}

              <MonthlyRevenueLineChart
                title="Authorized Monthly Revenue Trajectory"
                subtitle="Consistent with owner-portal revenue totals; June and July 2026 decline highlighted"
                data={series}
                metadata={revenue.metadata}
                isLoading={revenue.isLoading}
                highlightRange={{ start: '2026-06', end: '2026-07' }}
                highlightMonths={['2026-06', '2026-07']}
                accentColor="#1e3a8a"
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div className="lg:col-span-8 space-y-2.5">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Monthly Revenue &amp; Growth Schedule
                  </h2>
                  <DataTable
                    caption="Monthly revenue and sequential growth percentages"
                    columns={monthlyColumns}
                    data={series}
                    getRowKey={(row) => row.month}
                    isLoading={revenue.isLoading}
                    emptyTitle="No monthly series returned"
                    emptyDescription="No monthly revenue records were returned for this filter."
                  />
                </div>

                <Card className="lg:col-span-4">
                  <CardHeader>
                    <CardTitle>{t('lenderRev.findingsTitle')}</CardTitle>
                    <CardDescription>
                      Backend stability observations for underwriting
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {!data?.findings || data.findings.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No supporting findings returned.
                      </p>
                    ) : (
                      <ul className="space-y-2 text-xs text-slate-700 leading-5">
                        {data.findings.map((finding) => (
                          <li key={finding} className="flex items-start gap-2">
                            <span
                              className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-900"
                              aria-hidden="true"
                            />
                            <span>{finding}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
