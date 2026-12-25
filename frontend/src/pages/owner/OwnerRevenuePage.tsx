import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  RefreshCw,
  TrendingDown,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DemoDataNotice } from '../../components/financial/DemoDataNotice';
import { MonthlyRevenueLineChart } from '../../components/financial/MonthlyRevenueLineChart';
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
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PageHeader,
  RestrictedDataCard,
  Select,
  type DataTableColumn,
} from '../../components/ui';
import { PORTAL_PROFILES, PROJECT_CONTEXT } from '../../config/routes';
import { useSectionQuery } from '../../hooks/useSectionQuery';
import { getMonthlySales, getSalesDecline } from '../../services/financialApi';
import { isApiError, isRestrictedAccessError, type ResponseMetadata } from '../../types/api';
import type {
  CustomerSalesContribution,
  MonthlyComparisonPoint,
  MonthlySalePoint,
  ProductSalesContribution,
  SalesDeclineData,
} from '../../types/financial';
import {
  formatMonthLabel,
  formatReportingRange,
  formatSignedPercent,
} from '../../utils/format';

type RevenueTab = 'trend' | 'decline';

const DEFAULT_FROM_MONTH = '2026-05';
const DEFAULT_TO_MONTH = '2026-07';

const FALLBACK_MONTH_OPTIONS = [
  '2025-12',
  '2026-01',
  '2026-02',
  '2026-03',
  '2026-04',
  '2026-05',
  '2026-06',
  '2026-07',
  '2026-08',
  '2026-09',
  '2026-10',
  '2026-11',
];

export function OwnerRevenuePage() {
  const { t } = useTranslation();
  const [activeTab, setActiveTab] = useState<RevenueTab>('trend');

  // Sales decline state: fetched lazily only when decline tab becomes active
  const [draftFromMonth, setDraftFromMonth] = useState(DEFAULT_FROM_MONTH);
  const [draftToMonth, setDraftToMonth] = useState(DEFAULT_TO_MONTH);
  const [appliedRange, setAppliedRange] = useState({
    from_month: DEFAULT_FROM_MONTH,
    to_month: DEFAULT_TO_MONTH,
  });
  const [rangeValidationError, setRangeValidationError] = useState<string | null>(
    null,
  );
  const [declineStatus, setDeclineStatus] = useState<
    'idle' | 'loading' | 'success' | 'error' | 'restricted'
  >('idle');
  const [declineData, setDeclineData] = useState<SalesDeclineData | null>(null);
  const [declineMetadata, setDeclineMetadata] = useState<ResponseMetadata | null>(
    null,
  );
  const [declineError, setDeclineError] = useState<string | null>(null);
  const [declineTick, setDeclineTick] = useState(0);
  const lastDeclineFetchKeyRef = useRef<string | null>(null);

  useEffect(() => {
    document.title = `Revenue Performance · Owner Portal | ${PROJECT_CONTEXT.platformName}`;
  }, []);

  const fetchMonthlySales = useCallback(
    (signal: AbortSignal) => getMonthlySales(undefined, signal),
    [],
  );
  const monthlySales = useSectionQuery(fetchMonthlySales);

  useEffect(() => {
    if (activeTab !== 'decline') return;
    const fetchKey = `${appliedRange.from_month}|${appliedRange.to_month}|${declineTick}`;
    if (lastDeclineFetchKeyRef.current === fetchKey) {
      return;
    }

    const controller = new AbortController();

    async function loadDecline() {
      setDeclineStatus('loading');
      setDeclineError(null);

      try {
        const res = await getSalesDecline(
          {
            from_month: appliedRange.from_month,
            to_month: appliedRange.to_month,
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        lastDeclineFetchKeyRef.current = fetchKey;
        setDeclineData(res.data);
        setDeclineMetadata(res.metadata);
        setDeclineStatus('success');
      } catch (err) {
        if (
          controller.signal.aborted ||
          (err instanceof DOMException && err.name === 'AbortError')
        ) {
          return;
        }
        lastDeclineFetchKeyRef.current = null;
        if (isRestrictedAccessError(err)) {
          setDeclineData(null);
          setDeclineError(err.message);
          setDeclineStatus('restricted');
          return;
        }
        setDeclineError(
          isApiError(err)
            ? err.message
            : 'Unable to load sales decline breakdown.',
        );
        setDeclineStatus('error');
      }
    }

    void loadDecline();
    return () => controller.abort();
  }, [activeTab, appliedRange, declineTick]);

  const series = useMemo(
    () => monthlySales.data?.monthly_sales ?? [],
    [monthlySales.data],
  );

  const juneEntry = useMemo(
    () => series.find((m) => m.month === '2026-06') ?? null,
    [series],
  );
  const julyEntry = useMemo(
    () => series.find((m) => m.month === '2026-07') ?? null,
    [series],
  );

  const monthOptions = useMemo(() => {
    const months =
      series.length > 0 ? series.map((item) => item.month) : FALLBACK_MONTH_OPTIONS;
    return months.map((m) => ({ value: m, label: formatMonthLabel(m) }));
  }, [series]);

  const activeMetadata = declineMetadata ?? monthlySales.metadata;
  const reportingRange = activeMetadata
    ? formatReportingRange(activeMetadata.period_start, activeMetadata.period_end)
    : PROJECT_CONTEXT.reportingPeriod;

  const handleApplyComparison = (event: React.FormEvent) => {
    event.preventDefault();
    if (draftFromMonth > draftToMonth) {
      setRangeValidationError(
        'Start month must be earlier than or equal to end month.',
      );
      return;
    }
    setRangeValidationError(null);
    setAppliedRange({ from_month: draftFromMonth, to_month: draftToMonth });
    setDeclineTick((t) => t + 1);
  };

  const monthlyColumns: DataTableColumn<MonthlySalePoint>[] = [
    {
      key: 'month',
      header: t('revenue.colMonth'),
      render: (row) => (
        <span className="font-medium text-slate-900 whitespace-nowrap">
          {formatMonthLabel(row.month)}
        </span>
      ),
    },
    {
      key: 'revenue',
      header: t('revenue.colRevenue'),
      align: 'right',
      render: (row) => (
        <CurrencyDisplay value={row.revenue} className="text-slate-900" />
      ),
    },
    {
      key: 'growth_percent',
      header: t('revenue.colMomGrowth'),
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
            {formatSignedPercent(row.growth_percent)}
          </span>
        );
      },
    },
    {
      key: 'highlight',
      header: t('revenue.colFlag'),
      render: (row) => {
        if (row.month === '2026-06' || row.month === '2026-07') {
          return <Badge tone="danger">Jun–Jul Contraction</Badge>;
        }
        if (row.growth_percent !== null && row.growth_percent < 0) {
          return <Badge tone="warning">MoM Dip</Badge>;
        }
        return <Badge tone="neutral">Standard</Badge>;
      },
    },
  ];

  const comparisonColumns: DataTableColumn<MonthlyComparisonPoint>[] = [
    {
      key: 'month',
      header: t('revenue.colMonth'),
      render: (row) => (
        <span className="font-medium text-slate-900 whitespace-nowrap">
          {formatMonthLabel(row.month)}
        </span>
      ),
    },
    {
      key: 'previous_month_revenue',
      header: t('revenue.colPriorMonth'),
      align: 'right',
      render: (row) =>
        row.previous_month_revenue !== null &&
        row.previous_month_revenue !== undefined ? (
          <CurrencyDisplay value={row.previous_month_revenue} />
        ) : (
          <span className="text-xs text-slate-500">Unavailable</span>
        ),
    },
    {
      key: 'revenue',
      header: t('revenue.colCurrentMonth'),
      align: 'right',
      render: (row) => <CurrencyDisplay value={row.revenue} />,
    },
    {
      key: 'change_amount',
      header: t('revenue.colVarianceInr'),
      align: 'right',
      render: (row) =>
        row.change_amount !== null && row.change_amount !== undefined ? (
          <CurrencyDisplay
            value={row.change_amount}
            className={
              row.change_amount < 0 ? 'text-red-700' : 'text-emerald-700'
            }
          />
        ) : (
          <span className="text-xs text-slate-500">Unavailable</span>
        ),
    },
    {
      key: 'change_percent',
      header: t('revenue.colVariancePct'),
      align: 'right',
      render: (row) => (
        <span
          className={
            row.change_percent !== null && row.change_percent < 0
              ? 'tabular-nums font-medium text-red-700'
              : 'tabular-nums text-slate-700'
          }
        >
          {formatSignedPercent(row.change_percent)}
        </span>
      ),
    },
  ];

  const customerContributionColumns: DataTableColumn<CustomerSalesContribution>[] =
    [
      {
        key: 'customer_name',
        header: 'Customer',
        render: (row) => (
          <div>
            <p className="font-medium text-slate-900">{row.customer_name}</p>
            <p className="text-[11px] text-slate-500">{row.customer_id}</p>
          </div>
        ),
      },
      {
        key: 'earlier',
        header: 'Earlier Period',
        align: 'right',
        render: (row) => <CurrencyDisplay value={row.earlier_period_revenue} />,
      },
      {
        key: 'recent',
        header: 'Recent Period',
        align: 'right',
        render: (row) => <CurrencyDisplay value={row.recent_period_revenue} />,
      },
      {
        key: 'variance',
        header: 'Change',
        align: 'right',
        render: (row) => (
          <div className="text-right">
            <CurrencyDisplay
              value={row.variance_amount}
              className={
                row.variance_amount < 0 ? 'text-red-700' : 'text-emerald-700'
              }
            />
            <p className="text-[11px] text-slate-500 tabular-nums">
              {formatSignedPercent(row.variance_percent)}
            </p>
          </div>
        ),
      },
    ];

  const productContributionColumns: DataTableColumn<ProductSalesContribution>[] =
    [
      {
        key: 'product_category',
        header: 'Product Category',
        render: (row) => (
          <span className="font-medium text-slate-900">
            {row.product_category}
          </span>
        ),
      },
      {
        key: 'earlier',
        header: 'Earlier Period',
        align: 'right',
        render: (row) => <CurrencyDisplay value={row.earlier_period_revenue} />,
      },
      {
        key: 'recent',
        header: 'Recent Period',
        align: 'right',
        render: (row) => <CurrencyDisplay value={row.recent_period_revenue} />,
      },
      {
        key: 'variance',
        header: 'Change',
        align: 'right',
        render: (row) => (
          <div className="text-right">
            <CurrencyDisplay
              value={row.variance_amount}
              className={
                row.variance_amount < 0 ? 'text-red-700' : 'text-emerald-700'
              }
            />
            <p className="text-[11px] text-slate-500 tabular-nums">
              {formatSignedPercent(row.variance_percent)}
            </p>
          </div>
        ),
      },
    ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.ownerRevenue.title')}
        description={t('pages.ownerRevenue.subtitle')}
        contextLabel={`${t('common.ownerPortal')} · ${PORTAL_PROFILES.owner.userName}`}
        contextTone="owner"
        reportingPeriod={reportingRange}
        actions={
          <>
            <DemoDataNotice metadata={activeMetadata} />
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                monthlySales.refresh();
                if (activeTab === 'decline') {
                  setDeclineTick((t) => t + 1);
                }
              }}
              disabled={monthlySales.isLoading || declineStatus === 'loading'}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
          </>
        }
      />

      {/* Section Switcher Tabs */}
      <div
        role="tablist"
        aria-label="Revenue analysis sections"
        className="inline-flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white p-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'trend'}
          onClick={() => setActiveTab('trend')}
          className={
            activeTab === 'trend'
              ? 'rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-medium text-white cursor-pointer'
              : 'rounded-lg px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer'
          }
        >
          12-Month Revenue Trend
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'decline'}
          onClick={() => setActiveTab('decline')}
          className={
            activeTab === 'decline'
              ? 'rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-medium text-white cursor-pointer'
              : 'rounded-lg px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 cursor-pointer'
          }
        >
          Sales Decline &amp; Comparison
        </button>
      </div>

      {activeTab === 'trend' ? (
        <div className="space-y-6">
          {(juneEntry || julyEntry) && (
            <Card padding="sm" className="border-red-200 bg-red-50/40">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <TrendingDown
                    className="h-4 w-4 shrink-0 mt-0.5 text-red-700"
                    aria-hidden="true"
                  />
                  <div className="text-xs text-slate-800 space-y-0.5">
                    <p className="font-semibold text-red-950">
                      June &amp; July 2026 Revenue Contraction Highlighted
                    </p>
                    <p className="text-slate-700">
                      Invoiced sales contracted in June 2026 (
                      {formatSignedPercent(juneEntry?.growth_percent)}) and July 2026 (
                      {formatSignedPercent(julyEntry?.growth_percent)}). Open Sales
                      Decline Analysis to inspect customer and product variance
                      without assuming unverified commercial causes.
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveTab('decline')}
                  rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                  className="shrink-0 border-red-200 text-red-900 hover:bg-red-100/70"
                >
                  Inspect May–Jul Decline
                </Button>
              </div>
            </Card>
          )}

          <MonthlyRevenueLineChart
            title="12-Month Invoiced Revenue Trend"
            subtitle="June and July 2026 contraction window highlighted in red"
            data={series}
            metadata={monthlySales.metadata}
            isLoading={monthlySales.isLoading}
            isError={monthlySales.isError}
            errorMessage={monthlySales.errorMessage}
            isRestricted={monthlySales.isRestricted}
            restrictedDescription={monthlySales.errorMessage}
            onRetry={monthlySales.refresh}
            highlightRange={{ start: '2026-06', end: '2026-07' }}
            highlightMonths={['2026-06', '2026-07']}
          />

          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Monthly Revenue &amp; Growth Breakdown
            </h2>
            {monthlySales.isRestricted ? (
              <RestrictedDataCard
                title="Monthly Sales Restricted"
                description={
                  monthlySales.errorMessage ??
                  'Monthly sales breakdown is restricted.'
                }
              />
            ) : monthlySales.isError ? (
              <ErrorState
                message={
                  monthlySales.errorMessage ??
                  'Unable to load monthly sales table.'
                }
                onRetry={monthlySales.refresh}
              />
            ) : (
              <DataTable
                caption="Monthly invoiced sales and month-over-month growth"
                columns={monthlyColumns}
                data={series}
                getRowKey={(row) => row.month}
                isLoading={monthlySales.isLoading}
                emptyTitle="No monthly sales data"
                emptyDescription="No monthly sales entries were returned for this period."
              />
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Month Comparison Controls */}
          <Card padding="sm">
            <form
              onSubmit={handleApplyComparison}
              className="flex flex-col sm:flex-row sm:items-end gap-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
                <Select
                  label={t('revenue.compareFrom')}
                  value={draftFromMonth}
                  onChange={(event) => {
                    setDraftFromMonth(event.target.value);
                    setRangeValidationError(null);
                  }}
                  options={monthOptions}
                />
                <Select
                  label={t('revenue.compareTo')}
                  value={draftToMonth}
                  onChange={(event) => {
                    setDraftToMonth(event.target.value);
                    setRangeValidationError(null);
                  }}
                  options={monthOptions}
                />
              </div>
              <Button
                type="submit"
                size="md"
                isLoading={declineStatus === 'loading'}
              >
                Compare Months
              </Button>
            </form>
            {rangeValidationError && (
              <p className="mt-2 text-xs text-red-600">{rangeValidationError}</p>
            )}
          </Card>

          {declineStatus === 'loading' ? (
            <div className="space-y-4">
              <LoadingSkeleton variant="table" lines={4} />
              <LoadingSkeleton variant="card" />
            </div>
          ) : declineStatus === 'restricted' ? (
            <RestrictedDataCard
              title="Sales Decline Analysis Restricted"
              description={
                declineError ?? 'Sales decline diagnostics are restricted.'
              }
            />
          ) : declineStatus === 'error' ? (
            <ErrorState
              title="Unable to load sales decline diagnostics"
              message={declineError ?? 'Failed to fetch decline breakdown.'}
              onRetry={() => setDeclineTick((t) => t + 1)}
            />
          ) : !declineData ? (
            <EmptyState
              title="No decline analysis loaded"
              description="Select a month range and click Compare Months."
            />
          ) : (
            <div className="space-y-6">
              <div className="space-y-2.5">
                <h2 className="text-sm font-semibold text-slate-900">
                  Selected Month Comparison (
                  {formatMonthLabel(appliedRange.from_month)} –{' '}
                  {formatMonthLabel(appliedRange.to_month)})
                </h2>
                <DataTable
                  caption="Month-by-month sales comparison"
                  columns={comparisonColumns}
                  data={declineData.monthly_comparison}
                  getRowKey={(row) => row.month}
                  emptyTitle="No months in selected range"
                  emptyDescription="Adjust the comparison month range to view monthly deltas."
                />
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="space-y-2.5">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Customer-Level Contributions
                  </h2>
                  <DataTable
                    caption="Customer contributions to sales variance"
                    columns={customerContributionColumns}
                    data={declineData.customer_contributions}
                    getRowKey={(row) => row.customer_id}
                    emptyTitle="No customer contribution records"
                    emptyDescription="Customer-level variance data was not returned."
                  />
                </div>

                <div className="space-y-2.5">
                  <h2 className="text-sm font-semibold text-slate-900">
                    Product-Level Contributions
                  </h2>
                  <DataTable
                    caption="Product category contributions to sales variance"
                    columns={productContributionColumns}
                    data={declineData.product_contributions}
                    getRowKey={(row) => row.product_category}
                    emptyTitle="No product contribution records"
                    emptyDescription="Product-level variance data was not returned."
                  />
                </div>
              </div>

              {/* Evidence-based Findings, Missing Evidence & Sources */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <Card>
                  <CardHeader>
                    <CardTitle>{t('revenue.findingsTitle')}</CardTitle>
                    <CardDescription>
                      Quantitative observations directly from backend accounting records
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {declineData.findings.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No backend findings returned for this range.
                      </p>
                    ) : (
                      <ul className="space-y-2 text-xs text-slate-700 leading-5">
                        {declineData.findings.map((finding) => (
                          <li key={finding} className="flex items-start gap-2">
                            <span
                              className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600"
                              aria-hidden="true"
                            />
                            <span>{finding}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 space-y-1.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-950">
                        <AlertCircle className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                        <span>Missing Evidence &amp; Scope Boundaries</span>
                      </div>
                      {declineData.missing_evidence &&
                      declineData.missing_evidence.length > 0 ? (
                        <ul className="space-y-1 text-xs text-amber-900">
                          {declineData.missing_evidence.map((item) => (
                            <li key={item}>• {item}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-amber-900">
                          Qualitative commercial causes are not recorded in Tally
                          XML vouchers and are intentionally omitted unless
                          verified by the backend.
                        </p>
                      )}
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>{t('revenue.sourcesTitle')}</CardTitle>
                    <CardDescription>
                      Accounting voucher sources cited by the backend
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {declineData.sources.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No source citations returned.
                      </p>
                    ) : (
                      <ul className="space-y-2 text-xs text-slate-700">
                        {declineData.sources.map((src) => (
                          <li
                            key={src}
                            className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                          >
                            {src}
                          </li>
                        ))}
                      </ul>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
