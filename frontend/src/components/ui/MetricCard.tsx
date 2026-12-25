import type { ReactNode } from 'react';
import { Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../utils/cn';
import { Badge, type BadgeTone } from './Badge';
import { Card } from './Card';
import { CurrencyDisplay } from './CurrencyDisplay';
import { LoadingSkeleton } from './LoadingSkeleton';
import { Tooltip } from './Tooltip';

export interface MetricCardProps {
  label: string;
  value?: string | number | null;
  isCurrency?: boolean;
  compactCurrency?: boolean;
  reportingDate?: string;
  statusLabel?: string;
  statusTone?: BadgeTone;
  helperText?: string;
  tooltipText?: string;
  icon?: ReactNode;
  isLoading?: boolean;
  isRestricted?: boolean;
  restrictedMessage?: string;
  className?: string;
}

export function MetricCard({
  label,
  value,
  isCurrency = false,
  compactCurrency = false,
  reportingDate,
  statusLabel,
  statusTone = 'neutral',
  helperText,
  tooltipText,
  icon,
  isLoading = false,
  isRestricted = false,
  restrictedMessage,
  className,
}: MetricCardProps) {
  const { t } = useTranslation();
  const effectiveRestricted = restrictedMessage ?? t('common.restricted');
  if (isLoading) {
    return <LoadingSkeleton variant="card" className={className} />;
  }

  return (
    <Card
      padding="md"
      className={cn(
        'flex flex-col justify-between transition-all duration-200 hover:border-slate-300/90 hover:shadow-[0_4px_12px_rgba(15,23,42,0.05)]',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-xs font-medium text-slate-600 truncate">
            {label}
          </span>
          {tooltipText && (
            <Tooltip content={tooltipText}>
              <button
                type="button"
                aria-label={`More information about ${label}`}
                className="text-slate-400 hover:text-slate-600 rounded-full p-0.5 cursor-help"
              >
                <Info className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </Tooltip>
          )}
        </div>
        {icon && (
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--portal-accent-soft)] text-[var(--portal-accent-ink)]"
            aria-hidden="true"
          >
            {icon}
          </span>
        )}
      </div>

      <div className="mt-2.5">
        {isRestricted ? (
          <p className="text-sm font-medium text-slate-500">
            {effectiveRestricted}
          </p>
        ) : value === null || value === undefined ? (
          <p className="text-sm font-medium text-slate-500">{t('common.unavailable')}</p>
        ) : isCurrency && typeof value === 'number' ? (
          <div className="text-2xl font-semibold tracking-tight text-slate-900">
            <CurrencyDisplay value={value} compact={compactCurrency} />
          </div>
        ) : (
          <div className="text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">
            {value}
          </div>
        )}
      </div>

      {(helperText || statusLabel || reportingDate) && (
        <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {statusLabel && <Badge tone={statusTone}>{statusLabel}</Badge>}
            {helperText && (
              <span className="text-xs text-slate-500 truncate">
                {helperText}
              </span>
            )}
          </div>
          {reportingDate && (
            <span className="text-[11px] text-slate-500 whitespace-nowrap">
              {reportingDate}
            </span>
          )}
        </div>
      )}
    </Card>
  );
}
