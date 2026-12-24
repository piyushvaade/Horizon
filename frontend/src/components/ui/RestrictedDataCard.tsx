import type { ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { cn } from '../../utils/cn';
import { Badge } from './Badge';

export interface RestrictedDataCardProps {
  title: string;
  description: string;
  badgeLabel?: string;
  action?: ReactNode;
  className?: string;
}

/**
 * Displays an explicit access boundary notice when data is not shared or
 * is restricted by owner consent policy (never hidden via CSS).
 */
export function RestrictedDataCard({
  title,
  description,
  badgeLabel = 'Access Restricted',
  action,
  className,
}: RestrictedDataCardProps) {
  return (
    <div
      className={cn(
        'rounded-xl border border-slate-200 bg-slate-50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4',
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600">
          <Lock className="h-4 w-4" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
            <Badge tone="neutral">{badgeLabel}</Badge>
          </div>
          <p className="mt-1 text-xs text-slate-600 leading-5">{description}</p>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
