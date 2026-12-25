import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ReportingQueryParams } from '../../types/api';
import { Button, Card, Input } from '../ui';

export interface LenderReportingFilterBarProps {
  mode?: 'range' | 'as_of';
  appliedFilter: ReportingQueryParams;
  onApply: (next: ReportingQueryParams) => void;
  disabled?: boolean;
}

export function LenderReportingFilterBar({
  mode = 'range',
  appliedFilter,
  onApply,
  disabled = false,
}: LenderReportingFilterBarProps) {
  const { t } = useTranslation();
  const [fromDate, setFromDate] = useState(appliedFilter.from_date ?? '');
  const [toDate, setToDate] = useState(appliedFilter.to_date ?? '');
  const [asOfDate, setAsOfDate] = useState(appliedFilter.as_of ?? '');
  const [error, setError] = useState<string | null>(null);

  const hasApplied = Boolean(
    appliedFilter.from_date || appliedFilter.to_date || appliedFilter.as_of,
  );

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (mode === 'range') {
      if (fromDate && toDate && fromDate > toDate) {
        setError('From date must be earlier than or equal to To date.');
        return;
      }
      setError(null);
      onApply({
        from_date: fromDate || undefined,
        to_date: toDate || undefined,
      });
      return;
    }

    setError(null);
    onApply({ as_of: asOfDate || undefined });
  };

  const handleReset = () => {
    setFromDate('');
    setToDate('');
    setAsOfDate('');
    setError(null);
    onApply({});
  };

  return (
    <Card padding="sm">
      <form
        onSubmit={handleSubmit}
        className="flex flex-col sm:flex-row sm:items-end justify-between gap-3"
      >
        <div className="flex flex-wrap items-end gap-3">
          {mode === 'range' ? (
            <>
              <div className="w-40">
                <Input
                  type="date"
                  label={t('filters.fromDate')}
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value);
                    setError(null);
                  }}
                />
              </div>
              <div className="w-40">
                <Input
                  type="date"
                  label={t('filters.toDate')}
                  value={toDate}
                  onChange={(e) => {
                    setToDate(e.target.value);
                    setError(null);
                  }}
                />
              </div>
            </>
          ) : (
            <div className="w-44">
              <Input
                type="date"
                label={t('filters.asOfDate')}
                value={asOfDate}
                onChange={(e) => {
                  setAsOfDate(e.target.value);
                  setError(null);
                }}
              />
            </div>
          )}

          <Button type="submit" size="md" variant="secondary" disabled={disabled}>
            {t('filters.apply')}
          </Button>
          {hasApplied && (
            <Button
              type="button"
              size="md"
              variant="ghost"
              disabled={disabled}
              onClick={handleReset}
            >
              {t('filters.reset')}
            </Button>
          )}
        </div>

        <p className="text-[11px] text-slate-500">
          {hasApplied
            ? 'Custom reporting filter active'
            : 'Default period: 01 Dec 2025 – 29 Nov 2026'}
        </p>
      </form>
      {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
    </Card>
  );
}
