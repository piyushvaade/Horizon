import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../config/routes';

export function FinalCTASection() {
  const { t } = useTranslation();
  return (
    <section
      aria-labelledby="final-cta-heading"
      className="fluid-section bg-[var(--horizon-forest)] text-white"
    >
      <div className="rounded-2xl border border-[#235447] bg-[var(--horizon-deep)] px-6 py-10 sm:px-12 sm:py-14 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <h2
            id="final-cta-heading"
            className="section-heading font-semibold text-white"
          >
            {t('landing.ctaTitle')}
          </h2>
          <p className="fluid-body text-[var(--horizon-mint)]/85 max-w-[50ch]">
            {t('landing.ctaSubtitle')}
          </p>
        </div>

        <div className="shrink-0">
          <Link
            to={ROUTES.LOGIN}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-white px-6 text-sm font-semibold text-[var(--horizon-deep)] hover:bg-[var(--horizon-mint)] transition-colors"
          >
            <span>{t('landing.ctaButton')}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
