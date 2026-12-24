import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../config/routes';
import { HeroDashboardPreview } from './HeroDashboardPreview';

export function HeroSection() {
  return (
    <section
      aria-label="Horizon overview"
      className="relative bg-[var(--horizon-ivory)] border-b border-[var(--horizon-border)]"
      style={{
        backgroundImage:
          'radial-gradient(circle at 82% 20%, rgba(221, 237, 227, 0.72), transparent 52%)',
      }}
    >
      <div className="fluid-section">
        <div className="hero-grid">
          <div className="min-w-0 space-y-6 horizon-reveal">
            <h1 className="hero-heading font-semibold text-[var(--horizon-ink)] max-w-[16ch]">
              Better financial insights.
              <span className="block text-[var(--horizon-forest)]">
                Smarter lending decisions.
              </span>
            </h1>

            <p className="fluid-body text-[var(--horizon-muted)] max-w-[54ch]">
              Horizon transforms accounting records into actionable financial
              intelligence, helping businesses understand their finances and
              lenders make evidence-based decisions.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-1 horizon-reveal-delay-1">
              <Link
                to={ROUTES.LOGIN}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-[var(--horizon-forest)] px-6 text-sm font-medium text-white hover:bg-[var(--horizon-deep)] transition-colors"
              >
                <span>Get started</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>

              <a
                href="#platform"
                className="inline-flex h-12 items-center justify-center rounded-lg border border-[var(--horizon-border)] bg-white/85 px-6 text-sm font-medium text-[var(--horizon-ink)] hover:bg-white transition-colors"
              >
                Explore Horizon
              </a>
            </div>

            <p className="text-xs sm:text-sm font-medium text-[var(--horizon-muted)] pt-1 border-t border-[var(--horizon-border)] max-w-[46ch]">
              Business intelligence and lending, connected through
              owner-controlled data sharing.
            </p>
          </div>

          <div className="min-w-0 horizon-reveal-delay-2 lg:pb-6">
            <HeroDashboardPreview />
          </div>
        </div>
      </div>
    </section>
  );
}
