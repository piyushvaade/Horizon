import type { ReactNode } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './Card';
import { EmptyState } from './EmptyState';
import { ErrorBoundary } from './ErrorBoundary';
import { ErrorState } from './ErrorState';
import { LoadingSkeleton } from './LoadingSkeleton';
import { RestrictedDataCard } from './RestrictedDataCard';

export interface ChartContainerProps {
  title: string;
  subtitle?: string;
  reportingPeriod?: string;
  headerAction?: ReactNode;
  heightClassName?: string;
  isLoading?: boolean;
  isEmpty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  errorMessage?: string;
  onRetry?: () => void;
  isRestricted?: boolean;
  restrictedDescription?: string;
  children?: ReactNode;
  className?: string;
}

export function ChartContainer({
  title,
  subtitle,
  reportingPeriod,
  headerAction,
  heightClassName = 'chart-container',
  isLoading = false,
  isEmpty = false,
  emptyTitle = 'No chart data loaded',
  emptyDescription = 'Connect backend accounting endpoints in a subsequent phase to render this chart.',
  errorMessage,
  onRetry,
  isRestricted = false,
  restrictedDescription = 'This visualization is restricted under the active disclosure settings.',
  children,
  className,
}: ChartContainerProps) {
  return (
    <Card className={className}>
      <CardHeader
        action={
          <div className="flex items-center gap-2">
            {reportingPeriod && (
              <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
                {reportingPeriod}
              </span>
            )}
            {headerAction}
          </div>
        }
      >
        <CardTitle>{title}</CardTitle>
        {subtitle && <CardDescription>{subtitle}</CardDescription>}
      </CardHeader>
      <CardContent>
        {isRestricted ? (
          <RestrictedDataCard
            title="Restricted Chart Scope"
            description={restrictedDescription}
          />
        ) : errorMessage ? (
          <ErrorState message={errorMessage} onRetry={onRetry} />
        ) : isLoading ? (
          <div className={heightClassName}>
            <LoadingSkeleton lines={5} className="pt-4" />
          </div>
        ) : isEmpty ? (
          <EmptyState title={emptyTitle} description={emptyDescription} />
        ) : (
          <ErrorBoundary title="Unable to render chart">
            <div className={`w-full min-w-0 ${heightClassName}`}>{children}</div>
          </ErrorBoundary>
        )}
      </CardContent>
    </Card>
  );
}
