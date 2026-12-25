import { Suspense, lazy, type ComponentType } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { RouteLoadingFallback } from './components/ui';
import { LENDER_ROUTES, OWNER_ROUTES, ROUTES } from './config/routes';
import { LenderLayout } from './layouts/LenderLayout';
import { OwnerLayout } from './layouts/OwnerLayout';
import { LandingPage } from './pages/LandingPage';

function lazyNamed<TModule extends Record<string, unknown>>(
  loader: () => Promise<TModule>,
  exportName: keyof TModule,
) {
  return lazy(async () => {
    const mod = await loader();
    return { default: mod[exportName] as ComponentType };
  });
}

const NotFoundPage = lazyNamed(
  () => import('./pages/NotFoundPage'),
  'NotFoundPage',
);
const LoginPage = lazyNamed(
  () => import('./pages/LoginPage'),
  'LoginPage',
);

const OwnerDashboardPage = lazyNamed(
  () => import('./pages/owner/OwnerDashboardPage'),
  'OwnerDashboardPage',
);
const OwnerReceivablesPage = lazyNamed(
  () => import('./pages/owner/OwnerReceivablesPage'),
  'OwnerReceivablesPage',
);
const OwnerRevenuePage = lazyNamed(
  () => import('./pages/owner/OwnerRevenuePage'),
  'OwnerRevenuePage',
);
const OwnerCashFlowPage = lazyNamed(
  () => import('./pages/owner/OwnerCashFlowPage'),
  'OwnerCashFlowPage',
);
const OwnerLoanAffordabilityPage = lazyNamed(
  () => import('./pages/owner/OwnerLoanAffordabilityPage'),
  'OwnerLoanAffordabilityPage',
);
const OwnerSharingPage = lazyNamed(
  () => import('./pages/owner/OwnerSharingPage'),
  'OwnerSharingPage',
);
const OwnerRequestsPage = lazyNamed(
  () => import('./pages/owner/OwnerRequestsPage'),
  'OwnerRequestsPage',
);
const OwnerApplicationsPage = lazyNamed(
  () => import('./pages/owner/OwnerApplicationsPage'),
  'OwnerApplicationsPage',
);
const OwnerMessagesPage = lazyNamed(
  () => import('./pages/owner/OwnerMessagesPage'),
  'OwnerMessagesPage',
);
const OwnerAssistantPage = lazyNamed(
  () => import('./pages/owner/OwnerAssistantPage'),
  'OwnerAssistantPage',
);

const LenderDashboardPage = lazyNamed(
  () => import('./pages/lender/LenderDashboardPage'),
  'LenderDashboardPage',
);
const LenderRevenuePage = lazyNamed(
  () => import('./pages/lender/LenderRevenuePage'),
  'LenderRevenuePage',
);
const LenderCustomersPage = lazyNamed(
  () => import('./pages/lender/LenderCustomersPage'),
  'LenderCustomersPage',
);
const LenderPaymentRiskPage = lazyNamed(
  () => import('./pages/lender/LenderPaymentRiskPage'),
  'LenderPaymentRiskPage',
);
const LenderDebtPage = lazyNamed(
  () => import('./pages/lender/LenderDebtPage'),
  'LenderDebtPage',
);
const LenderCreditAssessmentPage = lazyNamed(
  () => import('./pages/lender/LenderCreditAssessmentPage'),
  'LenderCreditAssessmentPage',
);
const LenderRequestsPage = lazyNamed(
  () => import('./pages/lender/LenderRequestsPage'),
  'LenderRequestsPage',
);
const LenderApplicationsPage = lazyNamed(
  () => import('./pages/lender/LenderApplicationsPage'),
  'LenderApplicationsPage',
);
const LenderMessagesPage = lazyNamed(
  () => import('./pages/lender/LenderMessagesPage'),
  'LenderMessagesPage',
);
const LenderAssistantPage = lazyNamed(
  () => import('./pages/lender/LenderAssistantPage'),
  'LenderAssistantPage',
);

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path={ROUTES.HOME} element={<LandingPage />} />
        <Route
          path={ROUTES.LOGIN}
          element={
            <Suspense
              fallback={
                <div className="min-h-screen bg-[var(--horizon-ivory)] px-6 py-10">
                  <RouteLoadingFallback />
                </div>
              }
            >
              <LoginPage />
            </Suspense>
          }
        />

        <Route
          path={ROUTES.OWNER.ROOT}
          element={
            <ProtectedRoute requiredRole="owner">
              <OwnerLayout />
            </ProtectedRoute>
          }
        >
          <Route
            index
            element={<Navigate to={ROUTES.OWNER.DASHBOARD} replace />}
          />
          {OWNER_ROUTES.map((route) => {
            const subPath = route.path.replace(/^\/owner\//, '');
            const element =
              route.path === ROUTES.OWNER.DASHBOARD ? (
                <OwnerDashboardPage />
              ) : route.path === ROUTES.OWNER.RECEIVABLES ? (
                <OwnerReceivablesPage />
              ) : route.path === ROUTES.OWNER.REVENUE ? (
                <OwnerRevenuePage />
              ) : route.path === ROUTES.OWNER.CASH_FLOW ? (
                <OwnerCashFlowPage />
              ) : route.path === ROUTES.OWNER.LOAN_AFFORDABILITY ? (
                <OwnerLoanAffordabilityPage />
              ) : route.path === ROUTES.OWNER.SHARING ? (
                <OwnerSharingPage />
              ) : route.path === ROUTES.OWNER.REQUESTS ? (
                <OwnerRequestsPage />
              ) : route.path === ROUTES.OWNER.APPLICATIONS ? (
                <OwnerApplicationsPage />
              ) : route.path === ROUTES.OWNER.MESSAGES ? (
                <OwnerMessagesPage />
              ) : (
                <OwnerAssistantPage />
              );

            return <Route key={route.id} path={subPath} element={element} />;
          })}
        </Route>

        <Route
          path={ROUTES.LENDER.ROOT}
          element={
            <ProtectedRoute requiredRole="lender">
              <LenderLayout />
            </ProtectedRoute>
          }
        >
          <Route
            index
            element={<Navigate to={ROUTES.LENDER.DASHBOARD} replace />}
          />
          {LENDER_ROUTES.map((route) => {
            const subPath = route.path.replace(/^\/lender\//, '');
            const element =
              route.path === ROUTES.LENDER.DASHBOARD ? (
                <LenderDashboardPage />
              ) : route.path === ROUTES.LENDER.REVENUE ? (
                <LenderRevenuePage />
              ) : route.path === ROUTES.LENDER.CUSTOMERS ? (
                <LenderCustomersPage />
              ) : route.path === ROUTES.LENDER.PAYMENT_RISK ? (
                <LenderPaymentRiskPage />
              ) : route.path === ROUTES.LENDER.DEBT ? (
                <LenderDebtPage />
              ) : route.path === ROUTES.LENDER.CREDIT_ASSESSMENT ? (
                <LenderCreditAssessmentPage />
              ) : route.path === ROUTES.LENDER.REQUESTS ? (
                <LenderRequestsPage />
              ) : route.path === ROUTES.LENDER.APPLICATIONS ? (
                <LenderApplicationsPage />
              ) : route.path === ROUTES.LENDER.MESSAGES ? (
                <LenderMessagesPage />
              ) : (
                <LenderAssistantPage />
              );

            return <Route key={route.id} path={subPath} element={element} />;
          })}
        </Route>

        <Route
          path="*"
          element={
            <Suspense
              fallback={
                <div className="min-h-screen bg-slate-50 px-4 py-10 mx-auto max-w-md">
                  <RouteLoadingFallback />
                </div>
              }
            >
              <NotFoundPage />
            </Suspense>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
