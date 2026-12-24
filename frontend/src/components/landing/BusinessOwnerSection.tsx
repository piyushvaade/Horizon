import { ArrowRight, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../config/routes';
import { Badge } from '../ui';

const OWNER_CAPABILITIES = [
  'Track monthly revenue.',
  'Find pending customer payments.',
  'Understand changes in sales.',
  'Analyze cash flow.',
  'Evaluate loan affordability.',
  'Control lender access.',
] as const;

export function BusinessOwnerSection() {
  return (
    <section
      id="businesses"
      aria-labelledby="businesses-heading"
      className="fluid-section bg-[var(--horizon-mint)]/40 border-b border-[var(--horizon-border)]"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-[var(--content-gap)]">
        {/* Text Content: First on Mobile, Right on Desktop */}
        <div className="order-1 lg:order-2 lg:col-span-5 space-y-5 min-w-0">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--horizon-emerald)]">
            For Business Owners
          </p>
          <h2
            id="businesses-heading"
            className="section-heading font-semibold text-[var(--horizon-ink)]"
          >
            Understand your business.
            <span className="block text-[var(--horizon-forest)]">
              Plan your next move.
            </span>
          </h2>
          <p className="fluid-body text-[var(--horizon-muted)] max-w-[48ch]">
            Get a clearer view of business performance, customer payments and
            funding opportunities without navigating complex accounting records.
          </p>

          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2.5 pt-1">
            {OWNER_CAPABILITIES.map((item) => (
              <li
                key={item}
                className="flex items-center gap-2.5 text-sm font-medium text-[var(--horizon-ink)]"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--horizon-forest)] text-white">
                  <Check className="h-3 w-3" aria-hidden="true" />
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="pt-2">
            <Link
              to={ROUTES.LOGIN}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[var(--horizon-forest)] px-5 text-sm font-medium text-white hover:bg-[var(--horizon-deep)] transition-colors"
            >
              <span>Explore business workspace</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Large Synthetic Owner Preview: Second on Mobile, Left on Desktop */}
        <div className="order-2 lg:order-1 lg:col-span-7 min-w-0">
          <div className="rounded-2xl border border-[var(--horizon-border)] bg-white p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--horizon-border)]">
              <div>
                <p className="text-sm font-semibold text-[var(--horizon-ink)]">
                  Business Workspace Snapshot
                </p>
                <p className="text-xs text-[var(--horizon-muted)]">
                  Synthetic operational metrics · Illustrative only
                </p>
              </div>
              <Badge tone="owner">Owner Portal</Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-[var(--horizon-border)] bg-[var(--horizon-ivory)] p-3.5">
                <span className="text-[11px] text-[var(--horizon-muted)]">
                  Monthly Sales Avg
                </span>
                <p className="mt-1 text-lg font-semibold text-[var(--horizon-ink)] tabular-nums">
                  ₹31.4 L
                </p>
              </div>
              <div className="rounded-xl border border-[var(--horizon-border)] bg-[var(--horizon-ivory)] p-3.5">
                <span className="text-[11px] text-[var(--horizon-muted)]">
                  Collections Due
                </span>
                <p className="mt-1 text-lg font-semibold text-[var(--horizon-ink)] tabular-nums">
                  ₹9.4 L
                </p>
              </div>
              <div className="rounded-xl border border-[var(--horizon-border)] bg-[var(--horizon-ivory)] p-3.5">
                <span className="text-[11px] text-[var(--horizon-muted)]">
                  Loan Readiness
                </span>
                <p className="mt-1 text-lg font-semibold text-[var(--horizon-emerald)] tabular-nums">
                  1.74x DSCR
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-[var(--horizon-border)] p-4 space-y-2.5">
                <p className="text-xs font-semibold text-[var(--horizon-ink)]">
                  Priority Follow-ups
                </p>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--horizon-ink)]">Account Alpha</span>
                    <span className="font-medium text-[var(--horizon-danger)] tabular-nums">
                      71d · ₹2.1 L
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--horizon-ink)]">Account Beta</span>
                    <span className="font-medium text-[var(--horizon-warning)] tabular-nums">
                      46d · ₹3.2 L
                    </span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--horizon-border)] p-4 space-y-2.5">
                <p className="text-xs font-semibold text-[var(--horizon-ink)]">
                  Sharing Consent Summary
                </p>
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--horizon-muted)]">Revenue summary</span>
                    <Badge tone="success">Shared</Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--horizon-muted)]">Buyer identities</span>
                    <Badge tone="neutral">Private</Badge>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
