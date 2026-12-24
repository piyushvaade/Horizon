export interface CurrencyFormatOptions {
  compact?: boolean;
  prefix?: 'symbol' | 'code' | 'none';
  maximumFractionDigits?: number;
}

/**
 * Formats numeric monetary values using Indian numbering conventions (en-IN).
 * Returns "—" when no numeric value is available.
 */
export function formatIndianCurrency(
  value: number | null | undefined,
  options: CurrencyFormatOptions = {},
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '—';
  }

  const { compact = false, prefix = 'symbol', maximumFractionDigits } = options;
  const isNegative = value < 0;
  const absValue = Math.abs(value);

  const prefixText =
    prefix === 'symbol' ? '₹' : prefix === 'code' ? 'INR ' : '';

  if (compact) {
    const maxDigits = Math.max(0, Math.min(20, maximumFractionDigits ?? 2));
    const minDigits = Math.min(2, maxDigits);

    if (absValue >= 1_00_00_000) {
      const crores = absValue / 1_00_00_000;
      const formatted = crores.toLocaleString('en-IN', {
        minimumFractionDigits: minDigits,
        maximumFractionDigits: maxDigits,
      });
      return `${isNegative ? '-' : ''}${prefixText}${formatted} Cr`;
    }
    if (absValue >= 1_00_000) {
      const lakhs = absValue / 1_00_000;
      const formatted = lakhs.toLocaleString('en-IN', {
        minimumFractionDigits: minDigits,
        maximumFractionDigits: maxDigits,
      });
      return `${isNegative ? '-' : ''}${prefixText}${formatted} L`;
    }
  }

  const maxNonCompact = Math.max(0, Math.min(20, maximumFractionDigits ?? 0));
  const formattedNumber = absValue.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxNonCompact,
  });

  return `${isNegative ? '-' : ''}${prefixText}${formattedNumber}`;
}

const MONTH_NAMES_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** Formats YYYY-MM (e.g. "2025-12") into "Dec 2025" or compact "Dec '25". */
export function formatMonthLabel(
  monthIso: string | null | undefined,
  compact = false,
): string {
  if (!monthIso) return 'Unavailable';
  const match = monthIso.match(/^(\d{4})-(\d{2})$/);
  if (!match) return monthIso;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const monthName = MONTH_NAMES_SHORT[monthIdx];
  if (!monthName) return monthIso;
  return compact ? `${monthName} '${year.slice(2)}` : `${monthName} ${year}`;
}

/** Formats YYYY-MM-DD (e.g. "2026-11-29") into "29 Nov 2026". */
export function formatDisplayDate(dateIso: string | null | undefined): string {
  if (!dateIso) return 'Unavailable';
  const match = dateIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return dateIso;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const day = match[3];
  const monthName = MONTH_NAMES_SHORT[monthIdx];
  if (!monthName) return dateIso;
  return `${day} ${monthName} ${year}`;
}

/** Formats reporting period bounds cleanly for headers. */
export function formatReportingRange(
  startIso?: string | null,
  endIso?: string | null,
): string {
  if (!startIso && !endIso) return 'Reporting period unavailable';
  if (startIso && endIso) {
    return `${formatDisplayDate(startIso)} – ${formatDisplayDate(endIso)}`;
  }
  return startIso ? `From ${formatDisplayDate(startIso)}` : `As of ${formatDisplayDate(endIso)}`;
}

/** Compact INR axis tick formatter for Recharts Y-axes (e.g. ₹4.2L). */
export function formatAxisCurrency(value: number | string): string {
  const numeric = typeof value === 'number' ? value : Number(value);
  if (Number.isNaN(numeric)) return '';
  return formatIndianCurrency(numeric, { compact: true, maximumFractionDigits: 1 });
}

/** Formats signed percentage values consistently, using a caller-specified fallback when nullish. */
export function formatSignedPercent(
  value: number | null | undefined,
  fallback = 'Unavailable',
): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return fallback;
  }
  return `${value > 0 ? '+' : ''}${value.toFixed(2)}%`;
}
