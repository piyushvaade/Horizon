import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../utils/cn';
import { Button } from './Button';

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorState({
  title = 'Unable to load data',
  message,
  onRetry,
  retryLabel,
  className,
}: ErrorStateProps) {
  const { t } = useTranslation();
  const effectiveRetry = retryLabel ?? t('common.retry');
  return (
    <div
      role="alert"
      className={cn(
        'rounded-xl border border-red-200 bg-red-50/60 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4',
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-700">
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-red-950">{title}</h3>
          <p className="mt-0.5 text-xs text-red-800 leading-5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          className="shrink-0 border-red-200 text-red-900 hover:bg-red-100/70"
        >
          {effectiveRetry}
        </Button>
      )}
    </div>
  );
}
