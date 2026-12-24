import { ArrowRight, CheckCircle2, Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../config/routes';

const LENDER_CAPABILITIES = [
  'Revenue stability.',
  'Customer concentration.',
  'Receivables risk.',
  'Existing debt obligations.',
  'Repayment capacity.',
  'Credit assessment.',
  'Requests for additional information.',
] as const;

export function LenderSection() {
  return (
    <section
      id="lenders"
      aria-labelledby="lenders-heading"
      className="fluid-section bg-[var(--horizon-deep)] text-white border-b border-[#1f493e]"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 items-center gap-[var(--content-gap)]">
        {/* Left: Text & Capabilities */}
        <div className="lg:col-span-5 space-y-5 min-w-0">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--horizon-mint)]">
            For Lenders &amp; Underwriters
          </p>
          <h2
            id="lenders-heading"
            className="section-heading font-semibold text-white"
          >
            Evaluate businesses with greater clarity.
          </h2>
          <p className="fluid-body text-[var(--horizon-mint)]/85 max-w-[48ch]">
            Review financial performance, customer exposure and repayment
            capacity using evidence-based business analysis.
          </p>

          <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2.5 pt-1">
            {LENDER_CAPABILITIES.map((item) => (
              <li
                key={item}
                className="flex items-center gap-2.5 text-sm text-[var(--horizon-mint)]"
              >
                <CheckCircle2
                  className="h-4 w-4 shrink-0 text-[var(--horizon-emerald)]"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="pt-2">
            <Link
              to={ROUTES.LOGIN}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-[var(--horizon-mint)] px-5 text-sm font-semibold text-[var(--horizon-deep)] hover:bg-white transition-colors"
            >
              <span>Explore lending workspace</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Right: Analytical Underwriting Preview */}
        <div className="lg:col-span-7 min-w-0">
          <div className="rounded-2xl border border-[#235447] bg-[#0e352b] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#235447]">
              <div>
                <p className="text-sm font-semibold text-white">
                  Credit Underwriting Preview
                </p>
                <p className="text-xs text-[var(--horizon-mint)]/75">
                  Synthetic sample · Decision support only, not automated approval
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-[#2f6b5b] bg-[#123c32] px-2.5 py-1 text-xs font-medium text-[var(--horizon-mint)]">
                Review With Conditions
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-[#235447] bg-[#123c32]/80 p-3.5">
                <span className="text-[11px] text-[var(--horizon-mint)]/75">
                  Revenue Volatility
                </span>
                <p className="mt-1 text-lg font-semibold text-white tabular-nums">
                  8.4% CV
                </p>
              </div>
              <div className="rounded-xl border border-[#235447] bg-[#123c32]/80 p-3.5">
                <span className="text-[11px] text-[var(--horizon-mint)]/75">
                  Top-3 Concentration
                </span>
                <p className="mt-1 text-lg font-semibold text-white tabular-nums">
                  58.2%
                </p>
              </div>
              <div className="rounded-xl border border-[#235447] bg-[#123c32]/80 p-3.5">
                <span className="text-[11px] text-[var(--horizon-mint)]/75">
                  Existing Obligations
                </span>
                <p className="mt-1 text-lg font-semibold text-white tabular-nums">
                  ₹12.5 L
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#235447] bg-[#123c32]/60 p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">
                    Anonymized Buyer Concentration
                  </span>
                  <Lock
                    className="h-3.5 w-3.5 text-[var(--horizon-mint)]/70"
                    aria-hidden="true"
                  />
                </div>
                <div className="space-y-2 text-xs text-[var(--horizon-mint)]">
                  <div>
                    <div className="flex justify-between mb-1">
                      <span>Customer A</span>
                      <span className="tabular-nums">24.1%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#082c24]">
                      <div className="h-full w-[58%] rounded-full bg-[var(--horizon-emerald)]" />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between mb-1">
                      <span>Customer B</span>
                      <span className="tabular-nums">19.4%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#082c24]">
                      <div className="h-full w-[46%] rounded-full bg-[var(--horizon-mint)]/75" />
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#235447] bg-[#123c32]/60 p-4 space-y-2.5">
                <p className="text-xs font-semibold text-white">
                  Receivables Ageing Profile
                </p>
                <div className="grid grid-cols-2 gap-2 text-xs text-[var(--horizon-mint)]">
                  <div className="rounded-lg bg-[#082c24]/70 px-2.5 py-2">
                    <span className="block text-[10px] opacity-75">0–30 days</span>
                    <span className="font-semibold text-white tabular-nums">54%</span>
                  </div>
                  <div className="rounded-lg bg-[#082c24]/70 px-2.5 py-2">
                    <span className="block text-[10px] opacity-75">31–60 days</span>
                    <span className="font-semibold text-white tabular-nums">27%</span>
                  </div>
                  <div className="rounded-lg bg-[#082c24]/70 px-2.5 py-2">
                    <span className="block text-[10px] opacity-75">61–90 days</span>
                    <span className="font-semibold text-white tabular-nums">12%</span>
                  </div>
                  <div className="rounded-lg bg-[#082c24]/70 px-2.5 py-2">
                    <span className="block text-[10px] opacity-75">90+ days</span>
                    <span className="font-semibold text-white tabular-nums">7%</span>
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
