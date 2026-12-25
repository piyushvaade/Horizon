import { Suspense, useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  LENDER_ROUTES,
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

export function LenderLayout() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const portalSession = usePortalSession('lender');
  const [drawerOpenPath, setDrawerOpenPath] = useState<string | null>(null);
  const drawerOpen = drawerOpenPath === pathname;
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const drawerTriggerRef = useRef<HTMLButtonElement>(null);
  const drawerPanelRef = useRef<HTMLDivElement>(null);
  const openPathRef = useRef<string | null>(null);

  const currentMeta = getRouteMeta(pathname);
  const profile = PORTAL_PROFILES.lender;

  const sections = Array.from(
    new Set(LENDER_ROUTES.map((route) => route.section ?? 'Workspace')),
  );

  useEffect(() => {
    const titlePrefix = currentMeta ? `${currentMeta.title} · ` : '';
    document.title = `${titlePrefix}Lender Portal | ${PROJECT_CONTEXT.platformName}`;
  }, [currentMeta]);

  useEffect(() => {
    if (!drawerOpen) {
      if (openPathRef.current === pathname) {
        drawerTriggerRef.current?.focus();
      }
      openPathRef.current = null;
      return;
    }

    openPathRef.current = pathname;
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDrawerOpenPath(null);
        return;
      }
      trapFocusOnTab(drawerPanelRef.current, event);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [drawerOpen, pathname]);

  const renderNavSections = () => (
    <div className="space-y-6">
      {sections.map((sectionName) => {
        const sectionRoutes = LENDER_ROUTES.filter(
          (route) => (route.section ?? 'Workspace') === sectionName,
        );
        return (
          <div key={sectionName}>
            <p className="px-3 mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {sectionName}
            </p>
            <ul className="space-y-1">
              {sectionRoutes.map((route) => {
                const Icon = route.icon;
                return (
                  <li key={route.id}>
                    <NavLink
                      to={route.path}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-2.5 rounded-lg border-l-2 px-3 py-2 text-sm font-medium transition-colors',
                          isActive
                            ? 'border-blue-800 bg-blue-50/90 text-blue-950 font-semibold shadow-xs'
                            : 'border-transparent text-slate-600 hover:bg-slate-100/80 hover:text-slate-900',
                        )
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{t(`nav.${route.id}`, route.navLabel)}</span>
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );

  return (
    <div
      data-portal="lender"
      className="portal-shell bg-slate-50 text-slate-900"
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-blue-900 focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-white"
      >
        Skip to main content
      </a>

      {/* Desktop-First Persistent Sidebar */}
      <aside className="hidden lg:flex lg:flex-col min-w-0 border-r border-slate-200 bg-white">
        <div className="flex h-14 items-center border-b border-slate-200 px-5">
          <Link
            to={ROUTES.LENDER.DASHBOARD}
            className="rounded-lg focus-visible:outline-offset-4"
          >
            <BrandMark subtitle="Credit Underwriting" />
          </Link>
        </div>

        <nav
          aria-label="Lender portal navigation"
          className="flex-1 overflow-y-auto px-3 py-5"
        >
          {renderNavSections()}
        </nav>

        <div className="border-t border-slate-200 p-4 bg-slate-50/70">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            Active Borrower File
          </p>
          <p className="mt-1 text-xs font-semibold text-slate-900">
            {PROJECT_CONTEXT.businessName}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600">
            {PROJECT_CONTEXT.proposedLoanLabel}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {PROJECT_CONTEXT.reportingPeriod}
          </p>
        </div>
      </aside>

      {/* Mobile / Tablet Slide-Over Sidebar */}
      {drawerOpen && (
        <div
          id="lender-mobile-sidebar"
          role="dialog"
          aria-modal="true"
          aria-label="Lender navigation drawer"
          className="lg:hidden fixed inset-0 z-50 flex"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            aria-hidden="true"
            onClick={() => setDrawerOpenPath(null)}
          />
          <div
            ref={drawerPanelRef}
            className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white border-r border-slate-200 h-full"
          >
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4">
              <BrandMark subtitle="Credit Underwriting" />
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => setDrawerOpenPath(null)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <nav
              aria-label="Lender mobile navigation"
              className="flex-1 overflow-y-auto px-3 py-5"
            >
              {renderNavSections()}
            </nav>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white px-[clamp(16px,2vw,40px)] dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              ref={drawerTriggerRef}
              type="button"
              onClick={() => setDrawerOpenPath(pathname)}
              aria-expanded={drawerOpen}
              aria-controls="lender-mobile-sidebar"
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>

            <Badge tone="lender" className="shrink-0">
              {profile.label} · {profile.userName}
            </Badge>

            {currentMeta && (
              <span className="hidden sm:inline-block text-xs text-slate-500 truncate">
                / {currentMeta.title}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <LanguageThemeControls />
            <NotificationBell
              role="lender"
              applicationsRoute={ROUTES.LENDER.APPLICATIONS}
              messagesRoute={ROUTES.LENDER.MESSAGES}
            />
            <RoleSwitcher currentRole="lender" />
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 portal-main focus:outline-none"
        >
          {portalSession.errorMessage ? (
            <ErrorState
              title="Unable to initialize Lender Portal session"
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
      </div>
    </div>
  );
}
