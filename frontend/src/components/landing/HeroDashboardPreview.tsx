import { ShieldCheck, Sparkles } from 'lucide-react';
import { Badge } from '../ui';

const SAMPLE_MONTHS = [
  { label: 'Q1', height: 54 },
  { label: 'Q2', height: 68 },
  { label: 'Q3', height: 62 },
  { label: 'Q4', height: 78 },
  { label: 'Q5', height: 84 },
  { label: 'Q6', height: 74 },
  { label: 'Q7', height: 90 },
  { label: 'Q8', height: 96 },
];

const SAMPLE_RECEIVABLES = [
  { account: 'Meridian Components', age: '18 days', balance: '₹4.1 L', priority: 'Low' },
  { account: 'Vanguard Industrial', age: '46 days', balance: '₹3.2 L', priority: 'Medium' },
  { account: 'Zenith Packaging', age: '71 days', balance: '₹2.1 L', priority: 'High' },
];

export function HeroDashboardPreview() {
  return (
    <div className="relative w-full">
      {/* Main Product Workspace Frame */}
      <div className="rounded-2xl border border-[var(--horizon-border)] bg-[var(--horizon-white)] shadow-sm overflow-hidden">
        {/* Browser Chrome Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--horizon-border)] bg-[var(--horizon-ivory)] px-4 py-2.5">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--horizon-border)]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--horizon-border)]" />
            <span className="h-2.5 w-2.5 rounded-full bg-[var(--horizon-border)]" />
          </div>
          <span className="text-[11px] font-medium text-[var(--horizon-muted)]">
            Horizon Workspace · Illustrative Preview
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--horizon-border)] bg-white px-2 py-0.5 text-[11px] font-medium text-[var(--horizon-forest)]">
            <ShieldCheck className="h-3 w-3 text-[var(--horizon-emerald)]" aria-hidden="true" />
            <span>Owner Consent Active</span>
          </span>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* Financial Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-[var(--horizon-border)] bg-[var(--horizon-ivory)]/60 p-3.5">
              <p className="text-[11px] font-medium text-[var(--horizon-muted)]">
                Invoiced Revenue
              </p>
              <p className="mt-1 text-xl font-semibold text-[var(--horizon-ink)] tabular-nums">
                ₹36.8 L
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--horizon-emerald)] font-medium">
                Illustrative period
              </p>
            </div>

            <div className="rounded-xl border border-[var(--horizon-border)] bg-[var(--horizon-ivory)]/60 p-3.5">
              <p className="text-[11px] font-medium text-[var(--horizon-muted)]">
                Open Receivables
              </p>
              <p className="mt-1 text-xl font-semibold text-[var(--horizon-ink)] tabular-nums">
                ₹9.4 L
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--horizon-muted)]">
                3 prioritized accounts
              </p>
            </div>

            <div className="rounded-xl border border-[var(--horizon-border)] bg-[var(--horizon-ivory)]/60 p-3.5">
              <p className="text-[11px] font-medium text-[var(--horizon-muted)]">
                Net Cash Movement
              </p>
              <p className="mt-1 text-xl font-semibold text-[var(--horizon-ink)] tabular-nums">
                ₹5.6 L
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--horizon-emerald)] font-medium">
                Positive liquidity
              </p>
            </div>
          </div>

          {/* Revenue Trend Preview */}
          <div className="rounded-xl border border-[var(--horizon-border)] bg-white p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <p className="text-xs font-semibold text-[var(--horizon-ink)]">
                  Revenue Trajectory
                </p>
                <p className="text-[11px] text-[var(--horizon-muted)]">
                  Structured ledger summary (synthetic preview)
                </p>
              </div>
              <Badge tone="owner">Tally-Aligned</Badge>
            </div>

            <div
              className="grid grid-cols-8 items-end gap-2 h-28 pt-2 px-1 border-b border-[var(--horizon-border)]"
              aria-hidden="true"
            >
              {SAMPLE_MONTHS.map((bar, idx) => (
                <div
                  key={bar.label}
                  className="flex flex-col items-center justify-end h-full gap-1"
                >
                  <div
                    className={
                      idx === 5
                        ? 'w-full rounded-t bg-[var(--horizon-mint)] border border-[var(--horizon-emerald)]/30'
                        : 'w-full rounded-t bg-[var(--horizon-forest)]'
                    }
                    style={{ height: `${bar.height}%` }}
                  />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-8 gap-2 pt-1.5 text-center text-[10px] text-[var(--horizon-muted)] tabular-nums">
              {SAMPLE_MONTHS.map((bar) => (
                <span key={bar.label}>{bar.label}</span>
              ))}
            </div>
          </div>

          {/* Mini Receivables Table */}
          <div className="rounded-xl border border-[var(--horizon-border)] overflow-hidden">
            <div className="flex items-center justify-between bg-[var(--horizon-ivory)] px-3.5 py-2 border-b border-[var(--horizon-border)]">
              <span className="text-xs font-semibold text-[var(--horizon-ink)]">
                Receivables Collection Priority
              </span>
              <span className="text-[11px] text-[var(--horizon-muted)]">
                Sample view
              </span>
            </div>
            <div className="table-container">
              <table className="w-full text-xs border-collapse">
                <tbody className="divide-y divide-[var(--horizon-border)]">
                  {SAMPLE_RECEIVABLES.map((row) => (
                    <tr key={row.account}>
                      <td className="px-3.5 py-2 font-medium text-[var(--horizon-ink)]">
                        {row.account}
                      </td>
                      <td className="px-3.5 py-2 text-[var(--horizon-muted)] tabular-nums whitespace-nowrap">
                        {row.age}
                      </td>
                      <td className="px-3.5 py-2 text-right font-semibold text-[var(--horizon-ink)] tabular-nums whitespace-nowrap">
                        {row.balance}
                      </td>
                      <td className="px-3.5 py-2 text-right whitespace-nowrap">
                        <Badge
                          tone={
                            row.priority === 'High'
                              ? 'danger'
                              : row.priority === 'Medium'
                                ? 'warning'
                                : 'neutral'
                          }
                        >
                          {row.priority}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Floating AI Insight Card on Desktop; Cleanly Stacked Below on Mobile */}
      <div className="mt-4 lg:mt-0 lg:absolute lg:-bottom-6 lg:-left-6 lg:max-w-xs rounded-xl border border-[var(--horizon-border)] bg-[var(--horizon-white)] p-3.5 shadow-sm horizon-float-subtle">
        <div className="flex items-start gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--horizon-mint)] text-[var(--horizon-forest)]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[var(--horizon-forest)]">
              AI Assistant Insight · Illustrative
            </p>
            <p className="mt-0.5 text-xs text-[var(--horizon-ink)] leading-relaxed">
              &ldquo;Prioritize follow-up on 60+ day receivables before assessing additional debt service.&rdquo;
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
