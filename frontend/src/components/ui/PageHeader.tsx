import type { ReactNode } from 'react';
import { Calendar } from 'lucide-react';
import { cn } from '../../utils/cn';
import { Badge, type BadgeTone } from './Badge';

export interface PageHeaderProps {
  title: string;
  description?: string;
  contextLabel?: string;
  contextTone?: BadgeTone;
  reportingPeriod?: string;
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  description,
  contextLabel,
  contextTone = 'neutral',
  reportingPeriod,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between pb-5 border-b border-slate-200',
        className,
      )}
    >
      <div className="min-w-0">
        {(contextLabel || reportingPeriod) && (
          <div className="flex flex-wrap items-center gap-2 mb-2">
            {contextLabel && <Badge tone={contextTone}>{contextLabel}</Badge>}
            {reportingPeriod && (
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>Period: {reportingPeriod}</span>
              </span>
            )}
          </div>
        )}
        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm text-slate-600 max-w-2xl leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}
