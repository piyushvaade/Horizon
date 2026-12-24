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
      ? 'bg-white text-[var(--horizon-forest)]'
      : tone === 'forest'
        ? 'bg-[var(--horizon-forest)] text-white'
        : 'bg-[var(--portal-accent)] text-white';

  const titleClass =
    tone === 'inverse' ? 'text-white' : 'text-[var(--horizon-ink)]';
  const subClass =
    tone === 'inverse' ? 'text-[var(--horizon-mint)]/80' : 'text-[var(--horizon-muted)]';

  return (
    <div className={cn('inline-flex items-center gap-2.5 min-w-0', className)}>
      <span
        className={cn(
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
          badgeClass,
        )}
        aria-hidden="true"
      >
        <svg
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M3 16.5H21"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M6.5 16.5C6.5 13.4624 8.96243 11 12 11C15.0376 11 17.5 13.4624 17.5 16.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M12 5V7.5"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <div className="min-w-0 leading-tight">
        <span className={cn('block text-sm font-semibold tracking-tight', titleClass)}>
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
