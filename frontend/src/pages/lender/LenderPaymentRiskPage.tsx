import { useCallback, useEffect, useState } from 'react';
import { Clock, Info, RefreshCw, ShieldAlert } from 'lucide-react';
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
import { getReceivablesAgeing } from '../../services/financialApi';
import type { ReportingQueryParams } from '../../types/api';
import type { AgeingBucketItem } from '../../types/financial';
import {
  formatAxisCurrency,
  formatIndianCurrency,
  formatReportingRange,
} from '../../utils/format';

function AgeingTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload?: AgeingBucketItem }>;
}) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm text-xs">
      <p className="font-semibold text-slate-900">Invoice Age: {item.bucket}</p>
      <p className="mt-1 text-slate-700 tabular-nums">
        Amount:{' '}
        <span className="font-semibold">
          {formatIndianCurrency(item.amount)}
        </span>
      </p>
      <p className="mt-0.5 text-slate-600 tabular-nums">
        Share: {item.share_percent.toFixed(2)}% · {item.invoice_count} invoice
        {item.invoice_count === 1 ? '' : 's'}
      </p>
    </div>
  );
}

function getBucketNote(bucket: string): { label: string; tone: 'neutral' | 'warning' | 'danger' } {
  if (bucket.includes('90+')) {
    return { label: 'Long-Aged (>90d)', tone: 'danger' };
  }
  if (bucket.includes('61')) {
    return { label: 'Aged (61–90d)', tone: 'warning' };
  }
  return { label: 'Recent Age Bucket', tone: 'neutral' };
}

export function LenderPaymentRiskPage() {
  const { t } = useTranslation();
  const [appliedFilter, setAppliedFilter] = useState<ReportingQueryParams>({});

  useEffect(() => {
    document.title = `Payment & Collection Risk · Lender Portal | ${PROJECT_CONTEXT.platformName}`;
  }, []);

  const fetchAgeing = useCallback(
    (signal: AbortSignal) => getReceivablesAgeing(appliedFilter, signal),
    [appliedFilter],
  );
  const ageing = useSectionQuery(fetchAgeing, {
    refetchOnPermissionChange: true,
  });

  const data = ageing.data;
  const buckets = data?.ageing_buckets ?? [];
  const reportingRange = ageing.metadata
    ? formatReportingRange(
        ageing.metadata.period_start,
        ageing.metadata.period_end,
      )
    : PROJECT_CONTEXT.reportingPeriod;

  const bucketColumns: DataTableColumn<AgeingBucketItem>[] = [
    {
      key: 'bucket',
      header: t('lenderRisk.colBucket'),
      render: (row) => (
        <span className="font-medium text-slate-900 whitespace-nowrap">
          {row.bucket}
        </span>
      ),
    },
    {
      key: 'amount',
      header: t('lenderRisk.colAmount'),
      align: 'right',
      render: (row) => (
        <CurrencyDisplay
          value={row.amount}
          className="font-semibold text-slate-900"
        />
      ),
    },
    {
      key: 'share_percent',
      header: t('lenderRisk.colShare'),
      align: 'right',
      render: (row) => (
        <span className="tabular-nums text-slate-700">
          {row.share_percent.toFixed(2)}%
        </span>
      ),
    },
    {
      key: 'invoice_count',
      header: t('lenderRisk.colOpenInvoices'),
      align: 'right',
      render: (row) => (
        <span className="tabular-nums text-slate-700">
          {row.invoice_count}
        </span>
      ),
    },
    {
      key: 'classification',
      header: t('lenderRisk.colSignal'),
      render: (row) => {
        const note = getBucketNote(row.bucket);
        return <Badge tone={note.tone}>{note.label}</Badge>;
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('pages.lenderPaymentRisk.title')}
        description={t('pages.lenderPaymentRisk.subtitle')}
        contextLabel={`${t('common.lenderPortal')} · ${PORTAL_PROFILES.lender.userName}`}
        contextTone="lender"
        reportingPeriod={reportingRange}
        actions={
          <>
            <DemoDataNotice metadata={ageing.metadata} />
            <Button
              variant="outline"
              size="sm"
              onClick={ageing.refresh}
              disabled={ageing.isLoading}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>
          </>
        }
      />

      <LenderReportingFilterBar
        mode="as_of"
        appliedFilter={appliedFilter}
        onApply={setAppliedFilter}
        disabled={ageing.isLoading}
      />

      {ageing.isRestricted ? (
        <RestrictedDataCard
          title="Payment & Ageing Data Restricted"
          description={
            ageing.errorMessage ??
            'The owner has not shared receivables ageing information.'
          }
          action={
            <RequestAccessLink
              category={ageing.requiredPermission ?? 'receivables_summary'}
            />
          }
        />
      ) : ageing.isError ? (
        <ErrorState
          title="Unable to load receivables ageing"
          message={
            ageing.errorMessage ??
            'Payment risk and ageing buckets could not be loaded.'
          }
          onRetry={ageing.refresh}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <MetricCard
              label={t('lenderRisk.totalReceivables')}
              value={data?.total_receivables}
              isCurrency
              compactCurrency
              isLoading={ageing.isLoading}
              icon={<ShieldAlert className="h-4 w-4" />}
              helperText={
                typeof data?.total_receivables === 'number'
                  ? formatIndianCurrency(data.total_receivables)
                  : undefined
              }
            />

            <MetricCard
              label={t('lenderRisk.avgDuration')}
              value={
                data?.average_payment_days !== null &&
                data?.average_payment_days !== undefined
                  ? `${data.average_payment_days} days`
                  : null
              }
              isLoading={ageing.isLoading}
              icon={<Clock className="h-4 w-4" />}
              helperText="Weighted collection cycle"
            />

            <MetricCard
              label={t('lenderRisk.trackedBuckets')}
              value={data ? buckets.length : null}
              isLoading={ageing.isLoading}
              helperText="0–30, 31–60, 61–90, and 90+ days"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <ChartContainer
              className="lg:col-span-6"
              title="Receivables by Invoice Age Bucket"
              subtitle="Grouped by days since invoice date (not assumed past-due without verified buyer credit terms)"
              reportingPeriod={reportingRange}
              isLoading={ageing.isLoading}
              isEmpty={ageing.status === 'success' && buckets.length === 0}
              emptyTitle="No ageing buckets available"
              emptyDescription="No receivables ageing buckets were returned."
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={buckets}
                  margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="bucket"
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
                  <RechartsTooltip content={<AgeingTooltip />} />
                  <Bar
                    dataKey="amount"
                    name="Receivable Balance"
                    fill="#1e3a8a"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </ChartContainer>

            <div className="lg:col-span-6 space-y-2.5">
              <h2 className="text-sm font-semibold text-slate-900">
                Invoice Age &amp; Payment Behaviour Table
              </h2>
              <DataTable
                caption="Receivables ageing buckets by invoice age"
                columns={bucketColumns}
                data={buckets}
                getRowKey={(row) => row.bucket}
                isLoading={ageing.isLoading}
                emptyTitle="No ageing bucket rows"
                emptyDescription="No ageing breakdown was returned."
              />
            </div>
          </div>

          {/* Payment Behaviour Notes + Assumptions & Limitations */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card>
              <CardHeader>
                <CardTitle>{t('lenderRisk.observedBehaviour')}</CardTitle>
                <CardDescription>
                  Backend realization findings across invoice age buckets
                </CardDescription>
              </CardHeader>
              <CardContent>
                {!data?.payment_behaviour ||
                data.payment_behaviour.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No payment behaviour notes returned.
                  </p>
                ) : (
                  <ul className="space-y-2 text-xs text-slate-700 leading-5">
                    {data.payment_behaviour.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <span
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-blue-900"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t('lenderRisk.assumptionsLimits')}</CardTitle>
                <CardDescription>
                  Boundaries on invoice age vs. buyer-specific credit terms
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {!data?.assumptions || data.assumptions.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No explicit ageing assumptions returned.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs text-slate-700 leading-5">
                    {data.assumptions.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <Info
                          className="h-3.5 w-3.5 shrink-0 mt-0.5 text-slate-400"
                          aria-hidden="true"
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                  Where customer-specific credit terms are unavailable in Tally
                  XML, buckets reflect <strong>invoice age</strong> rather than
                  definitive contractual default status.
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
