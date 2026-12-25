import { Suspense, useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  OWNER_ROUTES,
  PORTAL_PROFILES,
  PROJECT_CONTEXT,
  ROUTES,
  getRouteMeta,
} from '../config/routes';
import { usePortalSession } from '../hooks/usePortalSession';
import { trapFocusOnTab } from '../utils/a11y';
import { cn } from '../utils/cn';
import { BrandMark } from '../components/navigation/BrandMark';
import { useTranslation } from 'react-i18next';
import { LanguageThemeControls } from '../components/common/LanguageThemeControls';
import { NotificationBell } from '../components/lending/NotificationBell';
import { RoleSwitcher } from '../components/navigation/RoleSwitcher';
import { Badge, ErrorBoundary, ErrorState, RouteLoadingFallback } from '../components/ui';

export function OwnerLayout() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const portalSession = usePortalSession('owner');
  const [drawerOpenPath, setDrawerOpenPath] = useState<string | null>(null);
  const mobileMenuOpen = drawerOpenPath === pathname;
  const closeMenuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerTriggerRef = useRef<HTMLButtonElement>(null);
  const drawerPanelRef = useRef<HTMLDivElement>(null);
  const openPathRef = useRef<string | null>(null);

  const currentMeta = getRouteMeta(pathname);
  const profile = PORTAL_PROFILES.owner;
  const primaryMobileRoutes = OWNER_ROUTES.filter((route) => route.primaryMobile);

  useEffect(() => {
    const titlePrefix = currentMeta ? `${currentMeta.title} · ` : '';
    document.title = `${titlePrefix}Owner Portal | ${PROJECT_CONTEXT.platformName}`;
  }, [currentMeta]);

  useEffect(() => {
    if (!mobileMenuOpen) {
      if (openPathRef.current === pathname) {
        drawerTriggerRef.current?.focus();
      }
      openPathRef.current = null;
      return;
    }

    openPathRef.current = pathname;
    closeMenuButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDrawerOpenPath(null);
        return;
      }
      trapFocusOnTab(drawerPanelRef.current, event);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen, pathname]);

  return (
    <div
      data-portal="owner"
      className="min-h-screen flex flex-col bg-slate-50 text-slate-900"
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-teal-700 focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-sm shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:border-slate-800 dark:bg-slate-900">
        <div className="fluid-gutter flex h-14 items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to={ROUTES.OWNER.DASHBOARD}
              className="rounded-lg focus-visible:outline-offset-4"
            >
              <BrandMark subtitle={PROJECT_CONTEXT.businessName} />
            </Link>
            <Badge tone="owner" className="hidden sm:inline-flex">
              {t('common.ownerPortal')} · {profile.userName}
            </Badge>
          </div>

          <div className="flex items-center gap-2">
            <LanguageThemeControls />
            <NotificationBell
              role="owner"
              applicationsRoute={ROUTES.OWNER.APPLICATIONS}
              messagesRoute={ROUTES.OWNER.MESSAGES}
            />
            <RoleSwitcher currentRole="owner" />
          </div>
        </div>

        {/* Tablet / Desktop Mobile-First Horizontal Sub-Navigation */}
        <nav
          aria-label="Owner portal navigation"
          className="hidden md:block border-t border-slate-100 bg-white"
        >
          <div className="fluid-gutter">
            <ul className="flex items-center gap-1 overflow-x-auto py-1.5">
              {OWNER_ROUTES.map((route) => {
                const Icon = route.icon;
                return (
                  <li key={route.id} className="shrink-0">
                    <NavLink
                      to={route.path}
                      className={({ isActive }) =>
                        cn(
                          'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap',
                          isActive
                            ? 'bg-teal-50 text-teal-800 border border-teal-200'
                            : 'text-slate-600 border border-transparent hover:bg-slate-100 hover:text-slate-900',
                        )
                      }
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{t(`nav.${route.id}`, route.navLabel)}</span>
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        </nav>
      </header>

      {/* Main Content */}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 portal-main pb-24 md:pb-10 focus:outline-none"
      >
        {portalSession.errorMessage ? (
          <ErrorState
            title="Unable to initialize Owner Portal session"
            message={portalSession.errorMessage}
            onRetry={portalSession.retry}
            retryLabel="Retry Session"
          />
        ) : !portalSession.isReady ? (
          <RouteLoadingFallback />
        ) : (
          <ErrorBoundary resetKey={pathname}>
            <Suspense fallback={<RouteLoadingFallback />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Owner mobile primary navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 bg-white"
      >
        <ul className="grid grid-cols-5 h-16">
          {primaryMobileRoutes.map((route) => {
            const Icon = route.icon;
            return (
              <li key={route.id} className="min-w-0">
                <NavLink
                  to={route.path}
                  className={({ isActive }) =>
                    cn(
                      'flex h-full flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium transition-colors',
                      isActive
                        ? 'text-teal-700 bg-teal-50/70'
                        : 'text-slate-600 hover:text-slate-900',
                    )
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate max-w-full">
                    {t(`nav.${route.id}`, route.mobileLabel ?? route.navLabel)}
                  </span>
                </NavLink>
              </li>
            );
          })}

          <li className="min-w-0">
            <button
              ref={drawerTriggerRef}
              type="button"
              onClick={() => setDrawerOpenPath(pathname)}
              aria-expanded={mobileMenuOpen}
              aria-controls="owner-mobile-drawer"
              className={cn(
                'flex h-full w-full flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium cursor-pointer transition-colors',
                mobileMenuOpen
                  ? 'text-teal-700 bg-teal-50/70'
                  : 'text-slate-600 hover:text-slate-900',
              )}
            >
              <Menu className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>All</span>
            </button>
          </li>
        </ul>
      </nav>

      {/* Mobile Full Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          id="owner-mobile-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Owner portal menu"
          className="md:hidden fixed inset-0 z-50 flex flex-col justify-end"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            aria-hidden="true"
            onClick={() => setDrawerOpenPath(null)}
          />
          <div
            ref={drawerPanelRef}
            className="relative z-10 rounded-t-2xl border-t border-slate-200 bg-white px-4 pt-4 pb-6 max-h-[80vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {profile.label} · {profile.userName}
                </p>
                <p className="text-xs text-slate-500">
                  {PROJECT_CONTEXT.businessName}
                </p>
              </div>
              <button
                ref={closeMenuButtonRef}
                type="button"
                onClick={() => setDrawerOpenPath(null)}
                aria-label="Close navigation menu"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <nav aria-label="All owner portal sections" className="mt-3">
              <ul className="grid grid-cols-1 gap-1">
                {OWNER_ROUTES.map((route) => {
                  const Icon = route.icon;
                  return (
                    <li key={route.id}>
                      <NavLink
                        to={route.path}
                        className={({ isActive }) =>
                          cn(
                            'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                            isActive
                              ? 'bg-teal-50 text-teal-800 border border-teal-200'
                              : 'text-slate-700 hover:bg-slate-50',
                          )
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{route.title}</span>
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </nav>
          </div>
        </div>
      )}
    </div>
  );
}
