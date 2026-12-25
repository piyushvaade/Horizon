import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { ROUTES } from '../../config/routes';
import { trapFocusOnTab } from '../../utils/a11y';
import { LanguageThemeControls } from '../common/LanguageThemeControls';
import { BrandMark } from '../navigation/BrandMark';

const NAV_LINKS = [
  { key: 'landing.navPlatform', href: '#platform' },
  { key: 'landing.navBusinesses', href: '#businesses' },
  { key: 'landing.navLenders', href: '#lenders' },
  { key: 'landing.navHowItWorks', href: '#how-it-works' },
] as const;

export function LandingNavbar() {
  const { t } = useTranslation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!mobileOpen) {
      if (wasOpenRef.current) {
        triggerRef.current?.focus();
      }
      wasOpenRef.current = false;
      return;
    }

    wasOpenRef.current = true;
    closeRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        return;
      }
      trapFocusOnTab(drawerRef.current, event);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--horizon-border)] bg-[var(--horizon-ivory)]/95 backdrop-blur-sm">
      <div className="fluid-gutter flex min-h-[68px] items-center justify-between gap-4">
        <Link
          to={ROUTES.HOME}
          className="rounded-lg focus-visible:outline-offset-4"
          aria-label="Horizon home"
        >
          <BrandMark tone="forest" />
        </Link>

        <nav
          aria-label="Primary landing navigation"
          className="hidden md:flex items-center gap-7"
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="text-sm font-medium text-[var(--horizon-muted)] hover:text-[var(--horizon-ink)] transition-colors whitespace-nowrap"
            >
              {t(item.key)}
            </a>
          ))}
        </nav>

        <div className="hidden md:flex items-center gap-3">
          <LanguageThemeControls />
          <Link
            to={ROUTES.LOGIN}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[var(--horizon-forest)] px-5 text-sm font-medium text-white hover:bg-[var(--horizon-deep)] transition-colors whitespace-nowrap"
          >
            <span>{t('common.login')}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <button
          ref={triggerRef}
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-expanded={mobileOpen}
          aria-controls="landing-mobile-menu"
          aria-label="Open navigation menu"
          className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--horizon-border)] bg-white text-[var(--horizon-ink)] hover:bg-[var(--horizon-mint)]/40 cursor-pointer"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      {mobileOpen && (
        <div
          id="landing-mobile-menu"
          role="dialog"
          aria-modal="true"
          aria-label="Horizon navigation menu"
          className="md:hidden fixed inset-0 z-50 flex justify-end"
        >
          <div
            className="fixed inset-0 bg-[var(--horizon-deep)]/40"
            aria-hidden="true"
            onClick={() => setMobileOpen(false)}
          />
          <div
            ref={drawerRef}
            className="relative z-10 flex w-80 max-w-[85vw] flex-col justify-between bg-[var(--horizon-white)] border-l border-[var(--horizon-border)] p-5 h-full"
          >
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-[var(--horizon-border)]">
                <BrandMark tone="forest" />
                <button
                  ref={closeRef}
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-lg p-2 text-[var(--horizon-muted)] hover:bg-[var(--horizon-ivory)] hover:text-[var(--horizon-ink)] cursor-pointer"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <nav aria-label="Mobile sections" className="mt-5">
                <ul className="space-y-1">
                  {NAV_LINKS.map((item) => (
                    <li key={item.href}>
                      <a
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className="block rounded-lg px-3 py-2.5 text-base font-medium text-[var(--horizon-ink)] hover:bg-[var(--horizon-ivory)] transition-colors"
                      >
                        {t(item.key)}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            </div>

            <div className="pt-4 border-t border-[var(--horizon-border)] space-y-3">
              <div className="flex justify-end">
                <LanguageThemeControls />
              </div>
              <Link
                to={ROUTES.LOGIN}
                onClick={() => setMobileOpen(false)}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--horizon-forest)] px-5 text-sm font-medium text-white hover:bg-[var(--horizon-deep)] transition-colors"
              >
                <span>{t('common.login')}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
