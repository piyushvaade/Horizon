import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../config/routes';
import { BrandMark } from '../navigation/BrandMark';

const FOOTER_LINKS = [
  { key: 'landing.navPlatform', href: '#platform', isRoute: false },
  { key: 'landing.navBusinesses', href: '#businesses', isRoute: false },
  { key: 'landing.navLenders', href: '#lenders', isRoute: false },
  { key: 'landing.navHowItWorks', href: '#how-it-works', isRoute: false },
  { key: 'common.login', href: ROUTES.LOGIN, isRoute: true },
] as const;

export function LandingFooter() {
  const { t } = useTranslation();
  const currentYear = new Date().getFullYear();

  return (
    <footer className="bg-[var(--horizon-ivory)] border-t border-[var(--horizon-border)]">
      <div className="fluid-gutter py-10 sm:py-12 space-y-8">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="space-y-2.5 max-w-sm">
            <Link to={ROUTES.HOME} className="inline-flex rounded-lg">
              <BrandMark
                tone="forest"
                subtitle={t('landing.tagline')}
              />
            </Link>
            <p className="text-xs sm:text-sm text-[var(--horizon-muted)] leading-relaxed">
              {t('landing.footerDesc')}
            </p>
          </div>

          <nav aria-label="Footer navigation">
            <ul className="flex flex-wrap items-center gap-x-6 gap-y-2">
              {FOOTER_LINKS.map((item) => (
                <li key={item.key}>
                  {item.isRoute ? (
                    <Link
                      to={item.href}
                      className="text-sm font-medium text-[var(--horizon-forest)] hover:text-[var(--horizon-deep)] transition-colors"
                    >
                      {t(item.key)}
                    </Link>
                  ) : (
                    <a
                      href={item.href}
                      className="text-sm font-medium text-[var(--horizon-muted)] hover:text-[var(--horizon-ink)] transition-colors"
                    >
                      {t(item.key)}
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <div className="pt-6 border-t border-[var(--horizon-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[var(--horizon-muted)]">
          <p>&copy; {currentYear} Horizon. All rights reserved.</p>
          <p>
            Public previews display synthetic illustrative figures only.
          </p>
        </div>
      </div>
    </footer>
  );
}
