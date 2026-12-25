import { useCallback, useEffect, useState } from 'react';
import { Lock, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DemoDataNotice } from '../../components/financial/DemoDataNotice';
import { LenderReportingFilterBar } from '../../components/financial/LenderReportingFilterBar';
import { RequestAccessLink } from '../../components/financial/RequestAccessLink';
import {
  Badge,
  Button,
  Card,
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
import { getCustomerConcentration } from '../../services/financialApi';
import type { ReportingQueryParams } from '../../types/api';
import type { ConcentratedCustomerItem } from '../../types/financial';
import { formatIndianCurrency, formatReportingRange } from '../../utils/format';

interface RankedCustomerRow extends ConcentratedCustomerItem {
  rank: number;
}

function ConcentrationTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: RankedCustomerRow }>;
}) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm text-xs">
      <p className="font-semibold text-slate-900">{item.display_name}</p>
      <p className="mt-1 text-slate-700 tabular-nums">
        Revenue Contribution:{' '}
        <span className="font-semibold">
          {formatIndianCurrency(item.revenue)}
        </span>
      </p>
      <p className="mt-0.5 text-slate-600 tabular-nums">
        Share of Total Revenue:{' '}
        <span className="font-semibold">
          {item.revenue_share_percent.toFixed(2)}%
        </span>
      </p>
    </div>
  );
}

export function LenderCustomersPage() {
  const { t } = useTranslation();
  const [appliedFilter, setAppliedFilter] = useState<ReportingQueryParams>({});

  useEffect(() => {
    document.title = `Customer Concentration · Lender Portal | ${PROJECT_CONTEXT.platformName}`;
  }, []);

  const fetchConcentration = useCallback(
    (signal: AbortSignal) =>
      getCustomerConcentration({ ...appliedFilter, top_n: 3 }, signal),
    [appliedFilter],
  );
  const concentration = useSectionQuery(fetchConcentration, {
    refetchOnPermissionChange: true,
  });

  const data = concentration.data;
  const rankedCustomers: RankedCustomerRow[] = (data?.customers ?? []).map(
    (cust, index) => ({
      ...cust,
      rank: index + 1,
    }),
  );
  const top3CombinedRevenue = rankedCustomers.reduce(
    (sum, c) => sum + c.revenue,
    0,
  );

  const reportingRange = concentration.metadata
    ? formatReportingRange(
        concentration.metadata.period_start,
        concentration.metadata.period_end,
      )
    : PROJECT_CONTEXT.reportingPeriod;

  const columns: DataTableColumn<RankedCustomerRow>[] = [
    {
      key: 'rank',
      header: t('lenderCust.colRank'),
      width: '64px',
      render: (row) => (
        <span className="tabular-nums font-medium text-slate-500">
          #{row.rank}
        </span>
      ),
    },
    {
      key: 'display_name',
      header: t('lenderCust.colCounterparty'),
      render: (row) => (
        <span className="font-medium text-slate-900">{row.display_name}</span>
      ),
    },
    {
      key: 'revenue',
      header: t('lenderCust.colContribution'),
      align: 'right',
      render: (row) => (
        <CurrencyDisplay value={row.revenue} className="text-slate-900" />
      ),
    },
    {
      key: 'revenue_share_percent',
      header: t('lenderCust.colShare'),
      align: 'right',
      render: (row) => (
        <span className="tabular-nums font-semibold text-blue-950">
          {row.revenue_share_percent.toFixed(2)}%
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.lenderCustomers.title')}
        description={t('pages.lenderCustomers.subtitle')}
        contextLabel={`${t('common.lenderPortal')} · ${PORTAL_PROFILES.lender.userName}`}
        contextTone="lender"
        reportingPeriod={reportingRange}
        actions={
          <>
            <DemoDataNotice metadata={concentration.metadata} />
            <Button
              variant="outline"
              size="sm"
              onClick={concentration.refresh}
              disabled={concentration.isLoading}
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
        disabled={concentration.isLoading}
      />

      {concentration.isRestricted ? (
        <RestrictedDataCard
          title="Customer Concentration Restricted"
          description={
            concentration.errorMessage ??
            'The owner has not shared customer concentration metrics.'
          }
          action={
            <RequestAccessLink
              category={
                concentration.requiredPermission ?? 'customer_concentration'
              }
            />
          }
        />
      ) : concentration.isError ? (
        <ErrorState
          title="Unable to load customer concentration"
          message={
            concentration.errorMessage ??
            'Customer concentration data could not be loaded.'
          }
          onRetry={concentration.refresh}
        />
      ) : (
        <>
          {/* Summary Cards + Identity Sharing Status */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <MetricCard
              label={t('lenderCust.top3Share')}
              value={
                data?.top_3_share_percent !== null &&
                data?.top_3_share_percent !== undefined
                  ? `${data.top_3_share_percent.toFixed(2)}%`
                  : null
              }
              isLoading={concentration.isLoading}
              icon={<Users className="h-4 w-4" />}
              statusLabel={
                typeof data?.top_3_share_percent === 'number'
                  ? data.top_3_share_percent >= 60
                    ? 'High Concentration'
                    : 'Diversified'
                  : undefined
              }
              statusTone={
                typeof data?.top_3_share_percent === 'number'
                  ? data.top_3_share_percent >= 60
                    ? 'warning'
                    : 'success'
                  : 'neutral'
              }
              helperText="Top 3 buyers of annual revenue"
            />

            <MetricCard
              label={t('lenderCust.top3Revenue')}
              value={data ? top3CombinedRevenue : null}
              isCurrency
              compactCurrency
              isLoading={concentration.isLoading}
              helperText={
                data ? formatIndianCurrency(top3CombinedRevenue) : undefined
              }
            />

            <Card padding="md" className="flex flex-col justify-between">
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">
                  Customer Identity Disclosure
                </span>
                {data?.identities_shared ? (
                  <ShieldCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                ) : (
                  <Lock className="h-4 w-4 text-slate-500" aria-hidden="true" />
                )}
              </div>

              <div className="mt-2">
                {data?.identities_shared ? (
                  <div className="space-y-1">
                    <Badge tone="success">Identities Shared</Badge>
                    <p className="text-xs text-slate-600">
                      Counterparty legal names are authorized for this review.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Badge tone="neutral">Anonymized Labels Only</Badge>
                    <p className="text-xs text-slate-600">
                      Counterparties appear as anonymized backend labels (e.g.
                      Customer A) until identity access is granted.
                    </p>
                  </div>
                )}
              </div>

              {!data?.identities_shared && !concentration.isLoading && (
                <div className="mt-3 pt-2.5 border-t border-slate-100">
                  <RequestAccessLink
                    category="customer_identities"
                    label={t('lenderCust.requestIdentities')}
                  />
                </div>
              )}
            </Card>
          </div>

          {/* Chart + Ranked Table */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <ChartContainer
              className="lg:col-span-6"
              title="Top 3 Revenue Share (%)"
              subtitle={
                data?.identities_shared
                  ? 'Authorized buyer revenue concentration'
                  : 'Anonymized counterparty share (identities withheld by owner)'
              }
              reportingPeriod={reportingRange}
              isLoading={concentration.isLoading}
              isEmpty={
                concentration.status === 'success' &&
                rankedCustomers.length === 0
              }
              emptyTitle="No customer concentration records"
              emptyDescription="No top customer records were returned for this period."
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={rankedCustomers}
                  margin={{ top: 10, right: 12, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="display_name"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    unit="%"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={false}
                    tickLine={false}
                    width={46}
                  />
                  <RechartsTooltip content={<ConcentrationTooltip />} />
                  <Bar
                    dataKey="revenue_share_percent"
                    name="Revenue Share %"
                    fill="#1e3a8a"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>

            <div className="lg:col-span-6 space-y-2.5">
              <h2 className="text-sm font-semibold text-slate-900">
                Top 3 Customers by Revenue
              </h2>
              <DataTable
                caption="Top 3 customer concentration ranking"
                columns={columns}
                data={rankedCustomers}
                getRowKey={(row) => `${row.rank}-${row.display_name}`}
                isLoading={concentration.isLoading}
                emptyTitle="No customer rankings available"
                emptyDescription="No customer concentration data was returned."
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
