import {
  BadgeIndianRupee,
  BarChart3,
  Bot,
  Lock,
  Receipt,
  ShieldCheck,
} from 'lucide-react';

export function PlatformCapabilities() {
  return (
    <section
      id="platform"
      aria-labelledby="platform-heading"
      className="fluid-section bg-[var(--horizon-white)] border-b border-[var(--horizon-border)]"
    >
      <div className="max-w-3xl space-y-3 mb-10 sm:mb-12">
        <p className="text-xs font-semibold uppercase tracking-widest text-[var(--horizon-emerald)]">
          Platform Capabilities
        </p>
        <h2
          id="platform-heading"
          className="section-heading font-semibold text-[var(--horizon-ink)]"
        >
          Financial intelligence built for real businesses.
        </h2>
        <p className="fluid-body text-[var(--horizon-muted)] max-w-[58ch]">
          Understand performance, uncover opportunities and make financial
          decisions using structured accounting data.
        </p>
      </div>

      {/* Asymmetric Feature Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-[var(--content-gap)]">
        {/* Large Spotlight Feature */}
        <article className="xl:col-span-6 rounded-2xl border border-[var(--horizon-border)] bg-[var(--horizon-ivory)] p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--horizon-forest)] text-white">
              <BarChart3 className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3 className="text-xl font-semibold text-[var(--horizon-ink)]">
              Financial intelligence
            </h3>
            <p className="text-sm sm:text-base text-[var(--horizon-muted)] leading-relaxed max-w-[46ch]">
              Understand revenue, expenses and cash movements from structured
              accounting ledgers without spreadsheet reconciliation.
            </p>
          </div>

          {/* Lightweight Visual Strip */}
          <div className="rounded-xl border border-[var(--horizon-border)] bg-white p-4 grid grid-cols-3 gap-3">
            <div>
              <span className="block text-[11px] text-[var(--horizon-muted)]">
                Revenue View
              </span>
              <span className="mt-1 block text-sm font-semibold text-[var(--horizon-ink)] tabular-nums">
                12-Month Trend
              </span>
            </div>
            <div>
              <span className="block text-[11px] text-[var(--horizon-muted)]">
                Cost Tracking
              </span>
              <span className="mt-1 block text-sm font-semibold text-[var(--horizon-ink)] tabular-nums">
                Category Split
              </span>
            </div>
            <div>
              <span className="block text-[11px] text-[var(--horizon-muted)]">
                Cash Basis
              </span>
              <span className="mt-1 block text-sm font-semibold text-[var(--horizon-emerald)] tabular-nums">
                Inflow vs Outflow
              </span>
            </div>
          </div>
        </article>

        {/* Right Asymmetric Cluster */}
        <div className="xl:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-[var(--content-gap)]">
          <article className="rounded-2xl border border-[var(--horizon-border)] bg-white p-6 space-y-3">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--horizon-mint)] text-[var(--horizon-forest)]">
              <Receipt className="h-4 w-4" aria-hidden="true" />
            </span>
            <h3 className="text-base font-semibold text-[var(--horizon-ink)]">
              Receivables analysis
            </h3>
            <p className="text-sm text-[var(--horizon-muted)] leading-relaxed">
              Identify unpaid invoices and collection priorities across open
              customer balances.
            </p>
          </article>

          <article className="rounded-2xl border border-[var(--horizon-border)] bg-white p-6 space-y-3">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--horizon-mint)] text-[var(--horizon-forest)]">
              <BadgeIndianRupee className="h-4 w-4" aria-hidden="true" />
            </span>
            <h3 className="text-base font-semibold text-[var(--horizon-ink)]">
              Funding assessment
            </h3>
            <p className="text-sm text-[var(--horizon-muted)] leading-relaxed">
              Explore loan repayment scenarios alongside existing debt
              obligations and cash availability.
            </p>
          </article>

          <article className="rounded-2xl border border-[var(--horizon-border)] bg-white p-6 space-y-3">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--horizon-navy)]/10 text-[var(--horizon-navy)]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <h3 className="text-base font-semibold text-[var(--horizon-ink)]">
              Credit decision support
            </h3>
            <p className="text-sm text-[var(--horizon-muted)] leading-relaxed">
              Evaluate financial performance and lending risks through
              structured evidence.
            </p>
          </article>

          <article className="rounded-2xl border border-[var(--horizon-border)] bg-white p-6 space-y-3">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--horizon-mint)] text-[var(--horizon-forest)]">
              <Bot className="h-4 w-4" aria-hidden="true" />
            </span>
            <h3 className="text-base font-semibold text-[var(--horizon-ink)]">
              AI financial assistant
            </h3>
            <p className="text-sm text-[var(--horizon-muted)] leading-relaxed">
              Ask financial questions and review supporting evidence tied to
              accounting sources.
            </p>
          </article>
        </div>

        {/* Full-Width Horizontal Governance Strip */}
        <article className="md:col-span-2 xl:col-span-12 rounded-2xl border border-[var(--horizon-border)] bg-[var(--horizon-mint)]/45 p-6 sm:px-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--horizon-forest)] text-white">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-base font-semibold text-[var(--horizon-ink)]">
                Information control
              </h3>
              <p className="mt-1 text-sm text-[var(--horizon-muted)] max-w-[68ch]">
                Decide what financial information lenders can access, preview
                restrictions before saving, and respond to additional
                disclosure requests transparently.
              </p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center rounded-lg border border-[var(--horizon-border)] bg-white px-3 py-1.5 text-xs font-medium text-[var(--horizon-forest)]">
            Owner-Governed Access
          </span>
        </article>
      </div>
    </section>
  );
}
