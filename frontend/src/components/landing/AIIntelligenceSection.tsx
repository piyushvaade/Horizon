import { useState } from 'react';
import { Bot, FileText, Sparkles, User } from 'lucide-react';
import { Badge } from '../ui';

interface SampleDialogue {
  question: string;
  answer: string;
  highlights: Array<{ label: string; value: string }>;
  sourceLabel: string;
}

const SAMPLE_DIALOGUES: readonly SampleDialogue[] = [
  {
    question: 'Which customers should I contact first?',
    answer:
      'Review outstanding balances and the age of unpaid invoices to identify collection priorities.',
    highlights: [
      { label: 'Collection priority', value: 'High · 71 days' },
      { label: 'Outstanding invoices', value: '₹9.4 L across 3 accounts' },
    ],
    sourceLabel: 'Evidence: Receivables Ledger & Invoice Ageing Summary',
  },
  {
    question: 'Who owes my business money?',
    answer:
      'Open customer balances are grouped by total billed versus payments received, highlighting accounts awaiting settlement.',
    highlights: [
      { label: 'Open receivables', value: '₹9.4 L (Illustrative)' },
      { label: 'Settled share', value: '74.5% collected' },
    ],
    sourceLabel: 'Evidence: Customer Ledger Balances',
  },
  {
    question: 'Why did sales decline?',
    answer:
      'Period-over-period comparisons pinpoint which months, customer accounts, and product lines drove invoiced variance.',
    highlights: [
      { label: 'Variance focus', value: 'Month-over-month ledger delta' },
      { label: 'Evidence scope', value: 'Voucher totals only' },
    ],
    sourceLabel: 'Evidence: Monthly Sales Register Comparison',
  },
  {
    question: 'Can I afford a new machine loan?',
    answer:
      'Proposed EMI scenarios are compared alongside existing debt commitments and estimated monthly cash availability.',
    highlights: [
      { label: 'Coverage indicator', value: 'Backend DSCR calculation' },
      { label: 'Existing debt service', value: 'Included in combined burden' },
    ],
    sourceLabel: 'Evidence: Cash Flow Summary & Existing Loan Schedule',
  },
  {
    question: 'How stable is business revenue?',
    answer:
      'Monthly dispersion, peak-to-trough range, and consecutive dip patterns help lenders evaluate top-line consistency.',
    highlights: [
      { label: 'Revenue dispersion', value: 'Monthly volatility metric' },
      { label: 'Visibility boundary', value: 'Requires revenue sharing consent' },
    ],
    sourceLabel: 'Evidence: Authorized Revenue Stability Series',
  },
  {
    question: 'What are the major lending risks?',
    answer:
      'Customer concentration, aged receivables above 60 days, and unshared financial disclosures are surfaced transparently.',
    highlights: [
      { label: 'Risk indicators', value: 'Concentration & invoice age' },
      { label: 'Missing disclosures', value: 'Flagged for owner request' },
    ],
    sourceLabel: 'Evidence: Authorized Credit Underwriting Scope',
  },
];

export function AIIntelligenceSection() {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const active = SAMPLE_DIALOGUES[selectedIndex] ?? SAMPLE_DIALOGUES[0];

  return (
    <section
      aria-labelledby="ai-intelligence-heading"
      className="fluid-section bg-[var(--horizon-ivory)] border-b border-[var(--horizon-border)]"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 items-start gap-[var(--content-gap)]">
        {/* Left: Copy + Interactive Example Questions */}
        <div className="lg:col-span-5 space-y-5 min-w-0">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--horizon-emerald)]">
            AI Financial Assistant
          </p>
          <h2
            id="ai-intelligence-heading"
            className="section-heading font-semibold text-[var(--horizon-ink)]"
          >
            Ask better questions.
            <span className="block text-[var(--horizon-forest)]">
              Find clearer answers.
            </span>
          </h2>
          <p className="fluid-body text-[var(--horizon-muted)] max-w-[48ch]">
            Explore financial information using an AI assistant designed to
            explain the numbers and their sources.
          </p>

          <div className="space-y-2 pt-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--horizon-muted)]">
              Example questions (illustrative preview)
            </p>
            <div className="flex flex-wrap gap-2">
              {SAMPLE_DIALOGUES.slice(1).map((item, offsetIdx) => {
                const targetIndex = offsetIdx + 1;
                const isSelected = selectedIndex === targetIndex;
                return (
                  <button
                    key={item.question}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedIndex(targetIndex)}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[var(--horizon-forest)] bg-[var(--horizon-forest)] text-white'
                        : 'border-[var(--horizon-border)] bg-white text-[var(--horizon-ink)] hover:border-[var(--horizon-emerald)]'
                    }`}
                  >
                    {item.question}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Lightweight Static/Deterministic Preview Card */}
        <div className="lg:col-span-7 min-w-0">
          <div className="rounded-2xl border border-[var(--horizon-border)] bg-white p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--horizon-border)]">
              <div className="inline-flex items-center gap-2">
                <Sparkles
                  className="h-4 w-4 text-[var(--horizon-emerald)]"
                  aria-hidden="true"
                />
                <span className="text-sm font-semibold text-[var(--horizon-ink)]">
                  Grounded Q&amp;A Preview
                </span>
              </div>
              <div className="flex items-center gap-2">
                {selectedIndex !== 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedIndex(0)}
                    className="text-xs font-medium text-[var(--horizon-emerald)] hover:underline cursor-pointer"
                  >
                    Reset example
                  </button>
                )}
                <Badge tone="neutral">Illustrative Example</Badge>
              </div>
            </div>

            {/* Sample User Prompt */}
            <div className="flex items-start justify-end gap-2.5">
              <div className="rounded-xl rounded-tr-sm bg-[var(--horizon-forest)] px-4 py-2.5 text-sm text-white max-w-lg">
                {active.question}
              </div>
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--horizon-border)] bg-[var(--horizon-ivory)] text-[var(--horizon-ink)]"
                aria-hidden="true"
              >
                <User className="h-4 w-4" />
              </span>
            </div>

            {/* Sample Assistant Response */}
            <div className="flex items-start gap-3">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--horizon-mint)] text-[var(--horizon-forest)]"
                aria-hidden="true"
              >
                <Bot className="h-4 w-4" />
              </span>

              <div className="flex-1 min-w-0 rounded-xl border border-[var(--horizon-border)] bg-[var(--horizon-ivory)]/60 p-4 space-y-4">
                <p className="text-sm text-[var(--horizon-ink)] leading-relaxed">
                  {active.answer}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {active.highlights.map((metric) => (
                    <div
                      key={metric.label}
                      className="rounded-lg border border-[var(--horizon-border)] bg-white px-3.5 py-2.5"
                    >
                      <span className="block text-[11px] text-[var(--horizon-muted)]">
                        {metric.label}
                      </span>
                      <span className="mt-0.5 block text-sm font-semibold text-[var(--horizon-ink)] tabular-nums">
                        {metric.value}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-[var(--horizon-border)] text-xs text-[var(--horizon-muted)]">
                  <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{active.sourceLabel}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
