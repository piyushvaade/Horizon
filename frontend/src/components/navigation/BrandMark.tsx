import { cn } from '../../utils/cn';

export interface BrandMarkProps {
  subtitle?: string;
  tone?: 'portal' | 'forest' | 'inverse';
  className?: string;
}

export function BrandMark({
  subtitle,
  tone = 'portal',
  className,
}: BrandMarkProps) {
  const badgeClass =
    tone === 'inverse'
      ? 'bg-white text-[var(--horizon-forest)] ring-1 ring-inset ring-black/10 shadow-xs'
      : tone === 'forest'
        ? 'bg-[var(--horizon-forest)] text-white ring-1 ring-inset ring-white/15 shadow-xs'
        : 'bg-[var(--portal-accent)] text-white ring-1 ring-inset ring-white/15 shadow-xs';

  const titleClass =
    tone === 'inverse' ? 'text-white' : 'text-[var(--horizon-ink)]';
  const subClass =
    tone === 'inverse' ? 'text-[var(--horizon-mint)]/80' : 'text-[var(--horizon-muted)]';

  return (
    <div className={cn('inline-flex items-center gap-2.5 min-w-0', className)}>
      <span
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-200',
          badgeClass,
        )}
        aria-hidden="true"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M4 17.5H20"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M6.5 14.5C7.6 10.6 9.8 8.5 12 8.5C14.2 8.5 16.4 10.6 17.5 14.5"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M9.5 17.5V13.5M12 17.5V11M14.5 17.5V13.5"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <circle cx="12" cy="5.5" r="1.25" fill="currentColor" />
        </svg>
      </span>
      <div className="min-w-0 leading-tight">
        <span className={cn('block text-[15px] font-semibold tracking-tight', titleClass)}>
          Horizon
        </span>
        {subtitle && (
          <span className={cn('block text-[11px] truncate', subClass)}>
            {subtitle}
          </span>
        )}
      </div>
    </div>
  );
}
