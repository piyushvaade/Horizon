import { useCallback, useEffect } from 'react';
import { RefreshCw, Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CashInflowOutflowChart } from '../../components/financial/CashInflowOutflowChart';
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
  DataTable,
  ErrorState,
  MetricCard,
  PageHeader,
  RestrictedDataCard,
  type DataTableColumn,
} from '../../components/ui';
import { PORTAL_PROFILES, PROJECT_CONTEXT } from '../../config/routes';
import { useSectionQuery } from '../../hooks/useSectionQuery';
import {
  getCashFlow,
  getExpenses,
  getPayables,
} from '../../services/financialApi';
import type {
  ExpenseCategoryItem,
  MonthlyCashFlowPoint,
  PayableSupplier,
} from '../../types/financial';
import {
  formatAxisCurrency,
  formatIndianCurrency,
  formatMonthLabel,
  formatReportingRange,
} from '../../utils/format';

function NetCashTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: MonthlyCashFlowPoint }>;
}) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm text-xs">
      <p className="font-semibold text-slate-900">
        {formatMonthLabel(item.month)}
      </p>
      <p className="mt-1 text-slate-700 tabular-nums">
        Net Cash Flow:{' '}
        <span
          className={
            item.net_cash_flow < 0
              ? 'font-semibold text-red-700'
              : 'font-semibold text-teal-700'
          }
        >
          {formatIndianCurrency(item.net_cash_flow)}
        </span>
      </p>
    </div>
  );
}

export function OwnerCashFlowPage() {
  const { t } = useTranslation();
  useEffect(() => {
    document.title = `Cash Flow & Liquidity · Owner Portal | ${PROJECT_CONTEXT.platformName}`;
  }, []);

  const fetchCashFlow = useCallback(
    (signal: AbortSignal) => getCashFlow(undefined, signal),
    [],
  );
  const fetchExpenses = useCallback(
    (signal: AbortSignal) => getExpenses(undefined, signal),
    [],
  );
  const fetchPayables = useCallback(
    (signal: AbortSignal) => getPayables(undefined, signal),
    [],
  );

  const cashFlow = useSectionQuery(fetchCashFlow);
  const expenses = useSectionQuery(fetchExpenses);
  const payables = useSectionQuery(fetchPayables);

  const activeMetadata =
    cashFlow.metadata ?? expenses.metadata ?? payables.metadata;
  const reportingRange = activeMetadata
    ? formatReportingRange(activeMetadata.period_start, activeMetadata.period_end)
    : PROJECT_CONTEXT.reportingPeriod;

  const handleRefreshAll = () => {
    cashFlow.refresh();
    expenses.refresh();
    payables.refresh();
  };

  const expenseColumns: DataTableColumn<ExpenseCategoryItem>[] = [
    {
      key: 'category',
      header: t('cashFlow.expenseCategory'),
      render: (row) => (
        <span className="font-medium text-slate-900">{row.category}</span>
      ),
    },
    {
      key: 'amount',
      header: t('cashFlow.amountInr'),
      align: 'right',
      render: (row) => (
        <CurrencyDisplay value={row.amount} className="text-slate-900" />
      ),
    },
    {
      key: 'share_percent',
      header: t('cashFlow.sharePct'),
      align: 'right',
      render: (row) => (
        <span className="tabular-nums text-slate-600">
          {row.share_percent !== null && row.share_percent !== undefined
            ? `${row.share_percent.toFixed(2)}%`
            : 'Unavailable'}
        </span>
      ),
    },
  ];

  const supplierColumns: DataTableColumn<PayableSupplier>[] = [
    {
      key: 'supplier_name',
      header: t('cashFlow.colSupplier'),
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.supplier_name}</p>
          <p className="text-[11px] text-slate-500">{row.category}</p>
        </div>
      ),
    },
    {
      key: 'total_billed',
      header: t('cashFlow.colTotalBilled'),
      align: 'right',
      render: (row) => <CurrencyDisplay value={row.total_billed} />,
    },
    {
      key: 'total_paid',
      header: t('cashFlow.colPaid'),
      align: 'right',
      render: (row) => <CurrencyDisplay value={row.total_paid} />,
    },
    {
      key: 'outstanding',
      header: t('cashFlow.colOutstanding'),
      align: 'right',
      render: (row) => (
        <CurrencyDisplay
          value={row.outstanding}
          className="font-semibold text-slate-900"
        />
      ),
    },
    {
      key: 'oldest_unpaid_days',
      header: t('cashFlow.colOldestBill'),
      align: 'right',
      render: (row) => (
        <span className="tabular-nums text-slate-700 whitespace-nowrap">
          {row.oldest_unpaid_days !== null && row.oldest_unpaid_days !== undefined
            ? `${row.oldest_unpaid_days} days`
            : 'Unavailable'}
        </span>
      ),
    },
    {
      key: 'unpaid_bill_count',
      header: t('cashFlow.colUnpaidBills'),
      align: 'right',
      render: (row) => (
        <span className="tabular-nums text-slate-700">
          {row.unpaid_bill_count ?? 'Unavailable'}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.ownerCashFlow.title')}
        description={t('pages.ownerCashFlow.subtitle')}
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
              disabled={
                cashFlow.isLoading || expenses.isLoading || payables.isLoading
              }
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
          </>
        }
      />

      {/* Opening, Closing, Inflow, Outflow KPIs */}
      <section aria-label="Cash balance and movement totals">
        {cashFlow.isError ? (
          <ErrorState
            title="Unable to load cash flow summary"
            message={
              cashFlow.errorMessage ?? 'Cash flow figures could not be loaded.'
            }
            onRetry={cashFlow.refresh}
          />
        ) : cashFlow.isRestricted ? (
          <RestrictedDataCard
            title="Cash Flow Summary Restricted"
            description={
              cashFlow.errorMessage ?? 'Cash flow records are restricted.'
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <MetricCard
              label={t('cashFlow.openingBalance')}
              value={cashFlow.data?.opening_balance}
              isCurrency
              compactCurrency
              isLoading={cashFlow.isLoading}
              icon={<Wallet className="h-4 w-4" />}
              helperText={
                cashFlow.data
                  ? formatIndianCurrency(cashFlow.data.opening_balance)
                  : undefined
              }
              reportingDate={activeMetadata?.period_start}
            />
            <MetricCard
              label={t('cashFlow.closingBalance')}
              value={cashFlow.data?.closing_balance}
              isCurrency
              compactCurrency
              isLoading={cashFlow.isLoading}
              icon={<Wallet className="h-4 w-4" />}
              helperText={
                cashFlow.data
                  ? formatIndianCurrency(cashFlow.data.closing_balance)
                  : undefined
              }
              reportingDate={activeMetadata?.period_end}
            />
            <MetricCard
              label={t('cashFlow.totalInflow')}
              value={cashFlow.data?.total_inflow}
              isCurrency
              compactCurrency
              isLoading={cashFlow.isLoading}
              helperText={
                cashFlow.data
                  ? formatIndianCurrency(cashFlow.data.total_inflow)
                  : undefined
              }
            />
            <MetricCard
              label={t('cashFlow.totalOutflow')}
              value={cashFlow.data?.total_outflow}
              isCurrency
              compactCurrency
              isLoading={cashFlow.isLoading}
              helperText={
                cashFlow.data
                  ? formatIndianCurrency(cashFlow.data.total_outflow)
                  : undefined
              }
            />
          </div>
        )}
      </section>

      {/* Cash Flow Charts */}
      <section
        aria-label="Cash flow visualizations"
        className="grid grid-cols-1 lg:grid-cols-2 gap-5"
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

        <ChartContainer
          title="Monthly Net Cash Flow"
          subtitle="Net monthly cash movement (inflows minus outflows) relative to breakeven"
          reportingPeriod={
            cashFlow.metadata
              ? formatReportingRange(
                  cashFlow.metadata.period_start,
                  cashFlow.metadata.period_end,
                )
              : undefined
          }
          isLoading={cashFlow.isLoading}
          isRestricted={cashFlow.isRestricted}
          restrictedDescription={cashFlow.errorMessage ?? undefined}
          errorMessage={
            cashFlow.isError
              ? (cashFlow.errorMessage ?? 'Unable to load net cash flow chart.')
              : undefined
          }
          onRetry={cashFlow.refresh}
          isEmpty={
            cashFlow.status === 'success' &&
            (cashFlow.data?.monthly_cash_flow.length ?? 0) === 0
          }
          emptyTitle="No monthly net cash flow data"
          emptyDescription="No monthly net cash flow entries were returned."
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={cashFlow.data?.monthly_cash_flow ?? []}
              margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <ReferenceLine y={0} stroke="#94a3b8" strokeDasharray="4 4" />
              <XAxis
                dataKey="month"
                tickFormatter={(value: string) => formatMonthLabel(value, true)}
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={{ stroke: '#cbd5e1' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={formatAxisCurrency}
                tick={{ fontSize: 11, fill: '#475569' }}
                axisLine={false}
                tickLine={false}
                width={68}
              />
              <RechartsTooltip content={<NetCashTooltip />} />
              <Line
                type="monotone"
                dataKey="net_cash_flow"
                name="Net Cash Flow"
                stroke="#0d9488"
                strokeWidth={2.5}
                dot={(dotProps) => {
                  const { cx, cy, payload } = dotProps;
                  if (typeof cx !== 'number' || typeof cy !== 'number') {
                    return <g key={dotProps.index} />;
                  }
                  const isNeg =
                    typeof payload?.net_cash_flow === 'number' &&
                    payload.net_cash_flow < 0;
                  return (
                    <circle
                      key={payload?.month ?? dotProps.index}
                      cx={cx}
                      cy={cy}
                      r={3.5}
                      fill={isNeg ? '#dc2626' : '#0d9488'}
                    />
                  );
                }}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartContainer>
      </section>

      {/* Operating Expenses Breakdown */}
      <section aria-label="Operating expense breakdown" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {t('cashFlow.expenseTitle')}
            </h2>
            <p className="text-xs text-slate-500">
              Ledger-classified operating costs returned by the backend
            </p>
          </div>
          {expenses.data && (
            <div className="text-xs text-slate-700">
              Total Operating Expenses:{' '}
              <CurrencyDisplay
                value={expenses.data.total_operating_expenses}
                className="font-semibold text-slate-900"
              />
            </div>
          )}
        </div>

        {expenses.isRestricted ? (
          <RestrictedDataCard
            title="Expense Breakdown Restricted"
            description={
              expenses.errorMessage ?? 'Expense breakdown is restricted.'
            }
          />
        ) : expenses.isError ? (
          <ErrorState
            title="Unable to load operating expenses"
            message={
              expenses.errorMessage ?? 'Expense breakdown could not be loaded.'
            }
            onRetry={expenses.refresh}
          />
        ) : (
          <DataTable
            caption="Operating expenses by category"
            columns={expenseColumns}
            data={expenses.data?.categories ?? []}
            getRowKey={(row) => row.category}
            isLoading={expenses.isLoading}
            emptyTitle="No expense categories returned"
            emptyDescription="No operating expense categories were found for this period."
          />
        )}
      </section>

      {/* Supplier Payables Summary */}
      <section aria-label="Supplier outstanding summary" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {t('cashFlow.payablesTitle')}
            </h2>
            <p className="text-xs text-slate-500">
              Unpaid supplier bills and purchase obligations
            </p>
          </div>
          {payables.data && (
            <div className="text-xs text-slate-700">
              Total Payables:{' '}
              <CurrencyDisplay
                value={payables.data.total_payables}
                className="font-semibold text-slate-900"
              />
            </div>
          )}
        </div>

        {payables.isRestricted ? (
          <RestrictedDataCard
            title="Supplier Payables Restricted"
            description={
              payables.errorMessage ?? 'Supplier payables are restricted.'
            }
          />
        ) : payables.isError ? (
          <ErrorState
            title="Unable to load supplier payables"
            message={
              payables.errorMessage ?? 'Supplier payables could not be loaded.'
            }
            onRetry={payables.refresh}
          />
        ) : (
          <DataTable
            caption="Supplier outstanding payables"
            columns={supplierColumns}
            data={payables.data?.suppliers ?? []}
            getRowKey={(row) => row.supplier_id}
            isLoading={payables.isLoading}
            emptyTitle={
              (payables.data?.total_payables ?? 0) > 0
                ? 'Itemized supplier breakdown unavailable'
                : 'No open supplier payables'
            }
            emptyDescription={
              (payables.data?.total_payables ?? 0) > 0
                ? 'Aggregate ledger payables are shown above; individual supplier-level bills were not returned by this endpoint.'
                : 'No unpaid supplier balances were returned for this period.'
            }
          />
        )}
      </section>

      {/* Reporting Period & Financial Assumptions */}
      <Card>
        <CardHeader>
          <CardTitle>{t('cashFlow.basisTitle')}</CardTitle>
          <CardDescription>
            Accounting conventions applied to cash flow and expense displays
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-1.5 text-xs text-slate-600 leading-5">
            <li>
              • <strong>Reporting Window:</strong> {reportingRange} (
              {activeMetadata?.source ?? PROJECT_CONTEXT.dataSource}).
            </li>
            <li>
              • <strong>Cash vs. Accrual Separation:</strong> Monthly cash
              inflows and outflows reflect settled receipts and payments, whereas
              operating expenses and supplier payables reflect ledger-booked
              costs and open bills.
            </li>
            <li>
              • <strong>Authoritative Totals:</strong> Opening balance, closing
              balance, category sums, and payables totals are rendered directly
              from backend API responses without frontend recalculation.
            </li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
