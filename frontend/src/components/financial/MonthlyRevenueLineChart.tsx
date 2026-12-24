import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ResponseMetadata } from '../../types/api';
import type { MonthlySalePoint } from '../../types/financial';
import {
  formatAxisCurrency,
  formatIndianCurrency,
  formatMonthLabel,
  formatReportingRange,
} from '../../utils/format';
import { ChartContainer } from '../ui';

interface RevenueTooltipEntry {
  payload?: MonthlySalePoint;
}

function RevenueTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: RevenueTooltipEntry[];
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
        Invoiced Sales:{' '}
        <span className="font-semibold text-slate-900">
          {formatIndianCurrency(item.revenue)}
        </span>
      </p>
      <p className="mt-0.5 text-slate-500 tabular-nums">
        MoM Change:{' '}
        {item.growth_percent === null || item.growth_percent === undefined
          ? 'Baseline month'
          : `${item.growth_percent > 0 ? '+' : ''}${item.growth_percent.toFixed(2)}%`}
      </p>
    </div>
  );
}

export interface MonthlyRevenueLineChartProps {
  title?: string;
  subtitle?: string;
  data: MonthlySalePoint[];
  metadata?: ResponseMetadata | null;
  isLoading?: boolean;
  isError?: boolean;
  errorMessage?: string | null;
  isRestricted?: boolean;
  restrictedDescription?: string | null;
  onRetry?: () => void;
  highlightRange?: { start: string; end: string };
  highlightMonths?: string[];
  accentColor?: string;
}

export function MonthlyRevenueLineChart({
  title = 'Monthly Invoiced Revenue',
  subtitle = 'Invoiced sales trajectory by month (accrual basis, distinct from cash collected)',
  data,
  metadata,
  isLoading = false,
  isError = false,
  errorMessage,
  isRestricted = false,
  restrictedDescription,
  onRetry,
  highlightRange,
  highlightMonths = [],
  accentColor = '#0d9488',
}: MonthlyRevenueLineChartProps) {
  const highlightSet = new Set(highlightMonths);

  return (
    <ChartContainer
      title={title}
      subtitle={subtitle}
      reportingPeriod={
        metadata
          ? formatReportingRange(metadata.period_start, metadata.period_end)
          : undefined
      }
      isLoading={isLoading}
      isRestricted={isRestricted}
      restrictedDescription={restrictedDescription ?? undefined}
      errorMessage={isError ? (errorMessage ?? 'Unable to load monthly sales.') : undefined}
      onRetry={onRetry}
      isEmpty={!isLoading && !isError && !isRestricted && data.length === 0}
      emptyTitle="No monthly revenue records"
      emptyDescription="No monthly sales figures were returned for this reporting window."
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart
          data={data}
          margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
          {highlightRange && (
            <ReferenceArea
              x1={highlightRange.start}
              x2={highlightRange.end}
              fill="#fef2f2"
              fillOpacity={0.8}
              stroke="#fecaca"
              strokeDasharray="3 3"
            />
          )}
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
          <RechartsTooltip content={<RevenueTooltip />} />
          <Line
            type="monotone"
            dataKey="revenue"
            name="Invoiced Revenue"
            stroke={accentColor}
            strokeWidth={2.5}
            dot={(dotProps) => {
              const { cx, cy, payload } = dotProps;
              if (typeof cx !== 'number' || typeof cy !== 'number') {
                return <g key={dotProps.index} />;
              }
              const isHighlighted = Boolean(payload?.month && highlightSet.has(payload.month));
              return (
                <circle
                  key={payload?.month ?? dotProps.index}
                  cx={cx}
                  cy={cy}
                  r={isHighlighted ? 5 : 3}
                  fill={isHighlighted ? '#dc2626' : accentColor}
                  stroke={isHighlighted ? '#ffffff' : 'none'}
                  strokeWidth={isHighlighted ? 1.5 : 0}
                />
              );
            }}
            activeDot={{ r: 5, fill: '#0f766e' }}
          />
        </LineChart>
      </ResponsiveContainer>
    </ChartContainer>
  );
}
