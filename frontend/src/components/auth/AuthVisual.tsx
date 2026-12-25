import { Lock, ShieldCheck, TrendingUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BrandMark } from '../navigation/BrandMark';

export function AuthVisual() {
  const { t } = useTranslation();
  return (
    <div className="w-full max-w-xl space-y-8 text-white">
      <BrandMark tone="inverse" subtitle="SME Financial Intelligence" />

      <div className="space-y-3">
        <h2 className="section-heading font-semibold text-white">
          {t('login.visualHeadline')}
        </h2>
        <p className="fluid-body text-[var(--horizon-mint)]/85 max-w-[44ch]">
          {t('login.visualSubtitle')}
        </p>
      </div>

      {/* Refined Product Preview Card */}
      <div className="rounded-2xl border border-[#235447] bg-[#082c24] p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#235447]">
          <span className="text-xs font-medium text-[var(--horizon-mint)]">
            Illustrative Workspace Preview
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#2f6b5b] bg-[#123c32] px-2.5 py-0.5 text-[11px] text-[var(--horizon-mint)]">
            <ShieldCheck className="h-3 w-3 text-[var(--horizon-emerald)]" aria-hidden="true" />
            <span>Role-Isolated Access</span>
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-[#235447] bg-[#123c32]/70 p-3.5">
            <div className="flex items-center justify-between text-[11px] text-[var(--horizon-mint)]/75">
              <span>Operating Insight</span>
              <TrendingUp className="h-3.5 w-3.5 text-[var(--horizon-emerald)]" aria-hidden="true" />
            </div>
            <p className="mt-1.5 text-base font-semibold text-white">
              Structured Ledgers
            </p>
          </div>

          <div className="rounded-xl border border-[#235447] bg-[#123c32]/70 p-3.5">
            <div className="flex items-center justify-between text-[11px] text-[var(--horizon-mint)]/75">
              <span>Disclosure Scope</span>
              <Lock className="h-3.5 w-3.5 text-[var(--horizon-mint)]" aria-hidden="true" />
            </div>
            <p className="mt-1.5 text-base font-semibold text-white">
              Owner-Controlled
            </p>
          </div>
        </div>

        <p className="text-xs text-[var(--horizon-mint)]/80 leading-relaxed">
          Business owners track collections, cash movements, and loan readiness,
          while lenders review only explicitly authorized financial metrics.
        </p>
      </div>
    </div>
  );
}
