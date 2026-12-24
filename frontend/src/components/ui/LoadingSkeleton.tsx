import { cn } from '../../utils/cn';

export interface LoadingSkeletonProps {
  className?: string;
  lines?: number;
  variant?: 'block' | 'card' | 'table';
}

export function LoadingSkeleton({
  className,
  lines = 3,
  variant = 'block',
}: LoadingSkeletonProps) {
  if (variant === 'card') {
    return (
      <div
        role="status"
        aria-label="Loading content"
        className={cn(
          'rounded-xl border border-slate-200 bg-white p-5 space-y-3',
          className,
        )}
      >
        <div className="h-3.5 w-28 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
        <div className="h-7 w-40 rounded bg-slate-200 animate-pulse motion-reduce:animate-none" />
        <div className="h-3 w-24 rounded bg-slate-100 animate-pulse motion-reduce:animate-none" />
      </div>
    );
  }

  if (variant === 'table') {
    return (
      <div
        role="status"
        aria-label="Loading table"
        className={cn('space-y-2.5', className)}
      >
        <div className="h-9 w-full rounded-lg bg-slate-100 animate-pulse motion-reduce:animate-none" />
        {Array.from({ length: lines }).map((_, idx) => (
          <div
            key={idx}
            className="h-11 w-full rounded-lg bg-slate-100/70 animate-pulse motion-reduce:animate-none"
          />
        ))}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-label="Loading"
      className={cn('space-y-2.5', className)}
    >
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className={cn(
            'h-3.5 rounded bg-slate-200 animate-pulse motion-reduce:animate-none',
            idx === lines - 1 ? 'w-3/4' : 'w-full',
          )}
        />
      ))}
    </div>
  );
}

/** Shared Suspense fallback skeleton for lazy-loaded portal routes. */
export function RouteLoadingFallback() {
  return (
    <div className="space-y-4">
      <LoadingSkeleton variant="card" />
      <LoadingSkeleton variant="table" lines={5} />
    </div>
  );
}
