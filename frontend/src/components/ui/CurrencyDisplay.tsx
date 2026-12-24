import { cn } from '../../utils/cn';
import { formatIndianCurrency } from '../../utils/format';

export interface CurrencyDisplayProps {
  value: number | null | undefined;
  compact?: boolean;
  prefix?: 'symbol' | 'code' | 'none';
  maximumFractionDigits?: number;
  className?: string;
}

export function CurrencyDisplay({
  value,
  compact = false,
  prefix = 'symbol',
  maximumFractionDigits,
  className,
}: CurrencyDisplayProps) {
  const formatted = formatIndianCurrency(value, {
    compact,
    prefix,
    maximumFractionDigits,
  });

  return (
    <span className={cn('tabular-nums font-medium', className)}>
      {formatted}
    </span>
  );
}
