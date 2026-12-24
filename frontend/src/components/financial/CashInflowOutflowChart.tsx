import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ResponseMetadata } from '../../types/api';
import type { CashFlowData, MonthlyCashFlowPoint } from '../../types/financial';
import {
  formatAxisCurrency,
  formatIndianCurrency,
  formatMonthLabel,
  formatReportingRange,
} from '../../utils/format';
import { ChartContainer } from '../ui';

interface CashFlowTooltipEntry {
  payload?: MonthlyCashFlowPoint;
}

function CashFlowTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: CashFlowTooltipEntry[];
}) {
  if (!active || !payload?.length) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-sm text-xs space-y-1">
      <p className="font-semibold text-slate-900">
        {formatMonthLabel(item.month)}
      </p>
      <p className="text-teal-700 tabular-nums">
        Cash Inflow:{' '}
        <span className="font-semibold">
          {formatIndianCurrency(item.inflow)}
        </span>
      </p>
      <p className="text-slate-600 tabular-nums">
        Cash Outflow:{' '}
        <span className="font-semibold">
          {formatIndianCurrency(item.outflow)}
        </span>
      </p>
      <p className="pt-1 border-t border-slate-100 text-slate-800 tabular-nums">
        Net Cash Flow:{' '}
        <span className="font-semibold">
          {formatIndianCurrency(item.net_cash_flow)}
        </span>
      </p>
    </div>
  );
}

export interface CashInflowOutflowChartProps {
  data?: CashFlowData | null;
  metadata?: ResponseMetadata | null;
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string | null;
  isRestricted?: boolean;
  restrictedDescription?: string | null;
  onRetry?: () => void;
}

export function CashInflowOutflowChart({
  data,
  metadata,
  isLoading = false,
  isError = false,
  errorMessage,
  isRestricted = false,
  restrictedDescription,
  onRetry,
}: CashInflowOutflowChartProps) {
  const series = data?.monthly_cash_flow ?? [];

  return (
    <ChartContainer
      title="Monthly Cash Inflow vs. Outflow"
      subtitle={
        data
          ? `Opening ${formatIndianCurrency(data.opening_balance, { compact: true })} → Closing ${formatIndianCurrency(data.closing_balance, { compact: true })}`
          : 'Actual cash receipts versus cash disbursements by month'
      }
      reportingPeriod={
        metadata
          ? formatReportingRange(metadata.period_start, metadata.period_end)
          : undefined
      }
      isLoading={isLoading}
      isRestricted={isRestricted}
      restrictedDescription={restrictedDescription ?? undefined}
      errorMessage={isError ? (errorMessage ?? 'Unable to load cash flow series.') : undefined}
      onRetry={onRetry}
      isEmpty={!isLoading && !isError && !isRestricted && series.length === 0}
      emptyTitle="No monthly cash flow records"
      emptyDescription="No cash inflow or outflow entries were returned for this reporting window."
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={series}
          margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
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
          <RechartsTooltip content={<CashFlowTooltip />} />
          <Legend wrapperStyle={{ fontSize: '12px' }} />
          <Bar
            dataKey="inflow"
            name="Cash Inflow"
            fill="#0d9488"
            radius={[4, 4, 0, 0]}
          />
          <Bar
            dataKey="outflow"
            name="Cash Outflow"
            fill="#64748b"
            radius={[4, 4, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}
