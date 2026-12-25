import { ArrowLeftRight, CheckCircle2, Lock, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../ui';

const GOVERNANCE_POINTS = [
  'landing.trustBullet1',
  'landing.trustBullet2',
  'landing.trustBullet3',
  'landing.trustBullet4',
] as const;

const ILLUSTRATIVE_PERMISSIONS = [
  { label: 'Revenue summary', shared: true },
  { label: 'Debt summary', shared: true },
  { label: 'Customer identities', shared: false },
  { label: 'Individual transactions', shared: false },
] as const;

export function ConsentAndTrustSection() {
  const { t } = useTranslation();
  return (
    <section
      aria-labelledby="consent-heading"
      className="fluid-section bg-[var(--horizon-mint)] border-b border-[var(--horizon-border)]"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-[var(--content-gap)]">
        {/* Left: Governance Pillars */}
        <div className="lg:col-span-5 space-y-5 min-w-0">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--horizon-forest)]">
            {t('landing.trustEyebrow')}
          </p>
          <h2
            id="consent-heading"
            className="section-heading font-semibold text-[var(--horizon-ink)]"
          >
            {t('landing.trustTitleLine1')} {t('landing.trustTitleLine2')}
          </h2>

          <ul className="space-y-3 pt-1">
            {GOVERNANCE_POINTS.map((key) => (
              <li
                key={key}
                className="flex items-start gap-2.5 text-sm sm:text-base font-medium text-[var(--horizon-ink)]"
              >
                <ShieldCheck
                  className="h-5 w-5 shrink-0 mt-0.5 text-[var(--horizon-forest)]"
                  aria-hidden="true"
                />
                <span>{t(key)}</span>
              </li>
            ))}
          </ul>

          <p className="text-xs text-[var(--horizon-muted)] leading-relaxed">
            Illustrative governance preview shown on this public page; live
            consent enforcement is designed to run on the backend API.
          </p>
        </div>

        {/* Right: Split Owner / Control / Lender Diagram */}
        <div className="lg:col-span-7 min-w-0">
          <div className="rounded-2xl border border-[var(--horizon-border)] bg-white p-5 sm:p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[var(--horizon-border)]">
              <span className="text-sm font-semibold text-[var(--horizon-ink)]">
                Owner-to-Lender Disclosure Boundary
              </span>
              <Badge tone="neutral">Illustrative Example</Badge>
            </div>

            <div className="mt-4 grid grid-cols-1 md:grid-cols-11 gap-4 items-stretch">
              {/* Owner Policy Side */}
              <div className="md:col-span-5 rounded-xl border border-[var(--horizon-border)] bg-[var(--horizon-ivory)] p-4 space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--horizon-forest)]">
                  Owner Controls
                </p>
                <ul className="space-y-2">
                  {ILLUSTRATIVE_PERMISSIONS.map((item) => (
                    <li
                      key={item.label}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[var(--horizon-border)] bg-white px-3 py-2 text-xs"
                    >
                      <span className="font-medium text-[var(--horizon-ink)]">
                        {item.label}
                      </span>
                      {item.shared ? (
                        <Badge tone="success">Shared</Badge>
                      ) : (
                        <Badge tone="neutral">Restricted</Badge>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Bridge Indicator */}
              <div
                className="md:col-span-1 flex md:flex-col items-center justify-center gap-1 py-1 text-[var(--horizon-forest)]"
                aria-hidden="true"
              >
                <ArrowLeftRight className="h-5 w-5" />
              </div>

              {/* Lender Visible Scope */}
              <div className="md:col-span-5 rounded-xl border border-[var(--horizon-navy)]/20 bg-[#f3f6fa] p-4 space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--horizon-navy)]">
                  Lender Workspace View
                </p>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center gap-2 rounded-lg border border-[var(--horizon-border)] bg-white px-3 py-2 text-[var(--horizon-ink)]">
                    <CheckCircle2
                      className="h-3.5 w-3.5 shrink-0 text-[var(--horizon-emerald)]"
                      aria-hidden="true"
                    />
                    <span>Revenue &amp; debt summaries visible</span>
                  </div>
                  <div className="flex items-center gap-2 rounded-lg border border-[var(--horizon-border)] bg-white px-3 py-2 text-[var(--horizon-muted)]">
                    <Lock
                      className="h-3.5 w-3.5 shrink-0 text-[var(--horizon-muted)]"
                      aria-hidden="true"
                    />
                    <span>Identities &amp; ledgers withheld</span>
                  </div>
                  <p className="pt-1 text-[11px] text-[var(--horizon-muted)]">
                    Lenders can submit formal requests when additional clarity is
                    needed.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
