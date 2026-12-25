import { Suspense, lazy, useCallback, useEffect, useMemo } from 'react';
import {
  ArrowRight,
  BadgeIndianRupee,
  Bot,
  Building2,
  Landmark,
  Receipt,
  RefreshCw,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { CollectionPriorityBadge } from '../../components/financial/CollectionPriorityBadge';
import { DemoDataNotice } from '../../components/financial/DemoDataNotice';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ChartContainer,
  CurrencyDisplay,
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  MetricCard,
  PageHeader,
  RestrictedDataCard,
} from '../../components/ui';

const CashInflowOutflowChart = lazy(() =>
  import('../../components/financial/CashInflowOutflowChart').then((m) => ({
    default: m.CashInflowOutflowChart,
  })),
);
const MonthlyRevenueLineChart = lazy(() =>
  import('../../components/financial/MonthlyRevenueLineChart').then((m) => ({
    default: m.MonthlyRevenueLineChart,
  })),
);
import { PORTAL_PROFILES, PROJECT_CONTEXT, ROUTES } from '../../config/routes';
import { useSectionQuery } from '../../hooks/useSectionQuery';
import {
  getCashFlow,
  getMonthlySales,
  getOverview,
  getReceivables,
} from '../../services/financialApi';
import type { CollectionPriority, ReceivableCustomer } from '../../types/financial';
import {
  formatIndianCurrency,
  formatReportingRange,
} from '../../utils/format';

const PRIORITY_ORDER: Record<CollectionPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export function OwnerDashboardPage() {
  const { t } = useTranslation();
  const fetchOverview = useCallback(
    (signal: AbortSignal) => getOverview(undefined, signal),
    [],
  );
  const fetchMonthlySales = useCallback(
    (signal: AbortSignal) => getMonthlySales(undefined, signal),
    [],
  );
  const fetchCashFlow = useCallback(
    (signal: AbortSignal) => getCashFlow(undefined, signal),
    [],
  );
  const fetchReceivables = useCallback(
    (signal: AbortSignal) => getReceivables(undefined, signal),
    [],
  );

  const overview = useSectionQuery(fetchOverview);
  const monthlySales = useSectionQuery(fetchMonthlySales);
  const cashFlow = useSectionQuery(fetchCashFlow);
  const receivables = useSectionQuery(fetchReceivables);

  const activeMetadata =
    overview.metadata ??
    monthlySales.metadata ??
    cashFlow.metadata ??
    receivables.metadata;

  const businessName =
    overview.data?.business_name ?? PROJECT_CONTEXT.businessName;

  const reportingRange = activeMetadata
    ? formatReportingRange(activeMetadata.period_start, activeMetadata.period_end)
    : PROJECT_CONTEXT.reportingPeriod;

  useEffect(() => {
    document.title = `${businessName} · Owner Overview | ${PROJECT_CONTEXT.platformName}`;
  }, [businessName]);

  const handleRefreshAll = () => {
    overview.refresh();
    monthlySales.refresh();
    cashFlow.refresh();
    receivables.refresh();
  };

  const anyLoading =
    overview.isLoading ||
    monthlySales.isLoading ||
    cashFlow.isLoading ||
    receivables.isLoading;

  const prioritizedCustomers = useMemo<ReceivableCustomer[]>(() => {
    if (!receivables.data?.customers) return [];
    return [...receivables.data.customers].sort(
      (a, b) =>
        PRIORITY_ORDER[a.collection_priority] -
          PRIORITY_ORDER[b.collection_priority] ||
        (b.outstanding ?? 0) - (a.outstanding ?? 0),
    );
  }, [receivables.data]);

  const highPriorityCount = useMemo(
    () =>
      prioritizedCustomers.filter((c) => c.collection_priority === 'high')
        .length,
    [prioritizedCustomers],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${businessName} — ${t('ownerDash.titleSuffix')}`}
        description={t('ownerDash.description')}
        contextLabel={`${t('common.ownerPortal')} · ${PORTAL_PROFILES.owner.userName}`}
        contextTone="owner"
        reportingPeriod={reportingRange}
        actions={
          <>
            <DemoDataNotice metadata={activeMetadata} />
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefreshAll}
              disabled={anyLoading}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              {t('common.refresh')}
            </Button>
          </>
        }
      />

      {/* Section 1: Headline KPIs (GET /api/overview) */}
      <section aria-label="Headline financial metrics">
        {overview.isError ? (
          <ErrorState
            title="Unable to load business overview"
            message={
              overview.errorMessage ?? 'Overview metrics could not be loaded.'
            }
            onRetry={overview.refresh}
          />
        ) : overview.isRestricted ? (
          <RestrictedDataCard
            title="Overview Metrics Restricted"
            description={
              overview.errorMessage ??
              'This overview section is restricted under active access settings.'
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <MetricCard
              label={t('ownerDash.totalSales')}
              value={overview.data?.total_revenue}
              isCurrency
              compactCurrency
              isLoading={overview.isLoading}
              icon={<TrendingUp className="h-4 w-4" />}
              tooltipText="Total invoiced revenue recorded for the period; tax basis follows backend Tally ledger classification and differs from cash collected."
              helperText={
                overview.data
                  ? formatIndianCurrency(overview.data.total_revenue)
                  : undefined
              }
              reportingDate={reportingRange}
            />

            <MetricCard
              label={t('ownerDash.opex')}
              value={overview.data?.operating_expenses}
              isCurrency
              compactCurrency
              isLoading={overview.isLoading}
              icon={<Receipt className="h-4 w-4" />}
              helperText={
                overview.data
                  ? formatIndianCurrency(overview.data.operating_expenses)
                  : undefined
              }
              reportingDate={reportingRange}
            />

            <MetricCard
              label={t('ownerDash.receivables')}
              value={overview.data?.total_receivables}
              isCurrency
              compactCurrency
              isLoading={overview.isLoading}
              icon={<BadgeIndianRupee className="h-4 w-4" />}
              statusLabel={
                highPriorityCount > 0
                  ? `${highPriorityCount} High Priority`
                  : undefined
              }
              statusTone={highPriorityCount > 0 ? 'danger' : 'neutral'}
              helperText={
                overview.data
                  ? formatIndianCurrency(overview.data.total_receivables)
                  : undefined
              }
            />

            <MetricCard
              label={t('ownerDash.payables')}
              value={overview.data?.total_payables}
              isCurrency
              compactCurrency
              isLoading={overview.isLoading}
              icon={<Building2 className="h-4 w-4" />}
              helperText={
                overview.data
                  ? formatIndianCurrency(overview.data.total_payables)
                  : undefined
              }
              reportingDate="Outstanding payables"
            />

            <MetricCard
              label={t('ownerDash.cash')}
              value={overview.data?.cash_balance}
              isCurrency
              compactCurrency
              isLoading={overview.isLoading}
              icon={<Wallet className="h-4 w-4" />}
              tooltipText="Closing cash & bank balance per accounting records (distinct from invoiced sales)."
              helperText={
                overview.data
                  ? formatIndianCurrency(overview.data.cash_balance)
                  : undefined
              }
              reportingDate="Closing balance"
            />

            <MetricCard
              label={t('ownerDash.loanBalance')}
              value={overview.data?.existing_debt}
              isCurrency
              compactCurrency
              isLoading={overview.isLoading}
              icon={<Landmark className="h-4 w-4" />}
              helperText={
                overview.data
                  ? formatIndianCurrency(overview.data.existing_debt)
                  : undefined
              }
              reportingDate="Prior to proposed loan"
            />
          </div>
        )}
      </section>

      {/* Section 2: Charts (Monthly Revenue + Cash Inflow vs Outflow) */}
      <section
        aria-label="Revenue and cash flow trends"
        className="grid grid-cols-1 lg:grid-cols-2 gap-5"
      >
        <Suspense
          fallback={
            <ChartContainer title="Monthly Invoiced Revenue" isLoading />
          }
        >
          <MonthlyRevenueLineChart
            data={monthlySales.data?.monthly_sales ?? []}
            metadata={monthlySales.metadata}
            isLoading={monthlySales.isLoading}
            isError={monthlySales.isError}
            errorMessage={monthlySales.errorMessage}
            isRestricted={monthlySales.isRestricted}
            restrictedDescription={monthlySales.errorMessage}
            onRetry={monthlySales.refresh}
          />
        </Suspense>

        <Suspense
          fallback={
            <ChartContainer title="Monthly Cash Inflow vs. Outflow" isLoading />
          }
        >
          <CashInflowOutflowChart
            data={cashFlow.data}
            metadata={cashFlow.metadata}
            isLoading={cashFlow.isLoading}
            isError={cashFlow.isError}
            errorMessage={cashFlow.errorMessage}
            isRestricted={cashFlow.isRestricted}
            restrictedDescription={cashFlow.errorMessage}
            onRetry={cashFlow.refresh}
          />
        </Suspense>
      </section>

      {/* Section 3: Collection Priority Summary + Quick Actions */}
      <section
        aria-label="Collection priority summary and quick actions"
        className="grid grid-cols-1 lg:grid-cols-3 gap-5"
      >
        <Card className="lg:col-span-2">
          <CardHeader
            action={
              <Link
                to={ROUTES.OWNER.RECEIVABLES}
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap"
              >
                <span>View all receivables</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            }
          >
            <CardTitle>Collection Priority Summary</CardTitle>
            <CardDescription>
              Backend-ranked customer follow-ups showing outstanding balances and oldest unpaid invoice age
            </CardDescription>
          </CardHeader>

          <CardContent>
            {receivables.isLoading ? (
              <LoadingSkeleton variant="table" lines={4} />
            ) : receivables.isRestricted ? (
              <RestrictedDataCard
                title="Receivables Data Restricted"
                description={
                  receivables.errorMessage ??
                  'Receivables summary is currently restricted.'
                }
              />
            ) : receivables.isError ? (
              <ErrorState
                title="Unable to load collection priorities"
                message={
                  receivables.errorMessage ??
                  'Customer receivables could not be loaded.'
                }
                onRetry={receivables.refresh}
              />
            ) : prioritizedCustomers.length === 0 ? (
              <EmptyState
                title="No outstanding customer receivables"
                description="No unpaid customer balances were returned for this period."
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {prioritizedCustomers.slice(0, 4).map((customer) => (
                  <li
                    key={customer.customer_id}
                    className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-slate-900">
                          {customer.customer_name}
                        </span>
                        <CollectionPriorityBadge
                          priority={customer.collection_priority}
                        />
                      </div>
                      <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                        {customer.priority_reason}
                      </p>
                    </div>
                    <div className="shrink-0 sm:text-right">
                      <div className="text-sm font-semibold text-slate-900">
                        <CurrencyDisplay value={customer.outstanding} />
                      </div>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        Oldest unpaid age:{' '}
                        {customer.oldest_unpaid_days !== null &&
                        customer.oldest_unpaid_days !== undefined
                          ? `${customer.oldest_unpaid_days} days`
                          : 'Unavailable'}{' '}
                        ·{' '}
                        {customer.unpaid_invoice_count !== null &&
                        customer.unpaid_invoice_count !== undefined
                          ? `${customer.unpaid_invoice_count} invoice${customer.unpaid_invoice_count === 1 ? '' : 's'}`
                          : 'Invoice count unavailable'}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>
              Next steps for collections &amp; proposed INR 45,00,000 machine loan
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <Link
              to={ROUTES.OWNER.RECEIVABLES}
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 hover:border-teal-300 hover:bg-teal-50/50 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 border border-teal-200">
                  <Receipt className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">
                    Review Receivables
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    Search customers &amp; inspect unpaid invoices
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
            </Link>

            <Link
              to={ROUTES.OWNER.LOAN_AFFORDABILITY}
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 hover:border-teal-300 hover:bg-teal-50/50 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 border border-teal-200">
                  <BadgeIndianRupee className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">
                    Loan Affordability
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    Check INR 45,00,000 EMI &amp; DSCR readiness
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
            </Link>

            <Link
              to={ROUTES.OWNER.ASSISTANT}
              className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3 hover:border-teal-300 hover:bg-teal-50/50 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 border border-teal-200">
                  <Bot className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">
                    Ask AI Assistant
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    Query cash flow, sales &amp; collections
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
            </Link>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
