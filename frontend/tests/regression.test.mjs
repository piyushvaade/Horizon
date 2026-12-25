import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_ROOT = path.resolve(__dirname, '..');

let viteServer;
let mods;

before(async () => {
  viteServer = await createServer({
    root: FRONTEND_ROOT,
    logLevel: 'silent',
    server: { middlewareMode: true, watch: null },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true },
  });

  const [
    format,
    env,
    api,
    authApi,
    sessionApi,
    financialApi,
    sharingApi,
    chatApi,
    mockStore,
    permissionsConfig,
    routesConfig,
    typesApi,
    react,
    reactDomServer,
    reactRouterDom,
    metricCardMod,
    loanResultMod,
    assistantCardMod,
    statusBadgeMod,
    protectedRouteMod,
    loginPageMod,
  ] = await Promise.all([
    viteServer.ssrLoadModule('/src/utils/format.ts'),
    viteServer.ssrLoadModule('/src/config/env.ts'),
    viteServer.ssrLoadModule('/src/services/api.ts'),
    viteServer.ssrLoadModule('/src/services/authApi.ts'),
    viteServer.ssrLoadModule('/src/services/sessionApi.ts'),
    viteServer.ssrLoadModule('/src/services/financialApi.ts'),
    viteServer.ssrLoadModule('/src/services/sharingApi.ts'),
    viteServer.ssrLoadModule('/src/services/chatApi.ts'),
    viteServer.ssrLoadModule('/src/mocks/mockStore.ts'),
    viteServer.ssrLoadModule('/src/config/permissions.ts'),
    viteServer.ssrLoadModule('/src/config/routes.ts'),
    viteServer.ssrLoadModule('/src/types/api.ts'),
    import('react'),
    import('react-dom/server'),
    import('react-router-dom'),
    viteServer.ssrLoadModule('/src/components/ui/MetricCard.tsx'),
    viteServer.ssrLoadModule('/src/components/financial/LoanAssessmentResultCard.tsx'),
    viteServer.ssrLoadModule('/src/components/chat/AssistantMessageCard.tsx'),
    viteServer.ssrLoadModule('/src/components/financial/DataRequestStatusBadge.tsx'),
    viteServer.ssrLoadModule('/src/components/auth/ProtectedRoute.tsx'),
    viteServer.ssrLoadModule('/src/pages/LoginPage.tsx'),
  ]);

  mods = {
    format,
    env,
    api,
    authApi,
    sessionApi,
    financialApi,
    sharingApi,
    chatApi,
    mockStore,
    permissionsConfig,
    routesConfig,
    typesApi,
    react: react.default ?? react,
    renderToStaticMarkup: reactDomServer.renderToStaticMarkup,
    MemoryRouter: reactRouterDom.MemoryRouter,
    MetricCard: metricCardMod.MetricCard,
    LoanAssessmentResultCard: loanResultMod.LoanAssessmentResultCard,
    AssistantMessageCard: assistantCardMod.AssistantMessageCard,
    DataRequestStatusBadge: statusBadgeMod.DataRequestStatusBadge,
    ProtectedRoute: protectedRouteMod.ProtectedRoute,
    LoginPage: loginPageMod.LoginPage,
  };
});

after(async () => {
  await viteServer?.close();
});

beforeEach(() => {
  mods.mockStore.resetMockStoreForTesting();
  mods.authApi.clearAuthState();
  mods.sessionApi.sessionContext.clearSessionContext();
  mods.env.ENV.useMockApi = true;
});

describe('Part A & B: Formatting, null safety, and route configuration', () => {
  it('formats INR amounts in lakhs/crores and never converts null/undefined to zero', () => {
    const { formatIndianCurrency, formatAxisCurrency, formatSignedPercent } =
      mods.format;

    assert.equal(formatIndianCurrency(4_500_000), '₹45,00,000');
    assert.equal(formatIndianCurrency(4_500_000, { compact: true }), '₹45.00 L');
    assert.equal(formatIndianCurrency(37_800_000, { compact: true }), '₹3.78 Cr');
    assert.equal(formatIndianCurrency(0), '₹0');
    assert.equal(formatIndianCurrency(null), '—');
    assert.equal(formatIndianCurrency(undefined), '—');
    assert.equal(formatIndianCurrency(Number.NaN), '—');
    assert.equal(formatIndianCurrency(Number.POSITIVE_INFINITY), '—');

    assert.equal(formatAxisCurrency(3_560_000), '₹35.6 L');
    assert.equal(formatAxisCurrency('bad'), '');

    assert.equal(formatSignedPercent(5.4), '+5.40%');
    assert.equal(formatSignedPercent(-7.58), '-7.58%');
    assert.equal(formatSignedPercent(null), 'Unavailable');
    assert.equal(formatSignedPercent(null, 'Baseline'), 'Baseline');
  });

  it('defines all 10 owner routes and 10 lender routes with distinct role scopes', () => {
    const { OWNER_ROUTES, LENDER_ROUTES, getRouteMeta } = mods.routesConfig;
    assert.equal(OWNER_ROUTES.length, 10);
    assert.equal(LENDER_ROUTES.length, 10);
    assert.equal(getRouteMeta('/owner/dashboard')?.role, 'owner');
    assert.equal(getRouteMeta('/lender/credit-assessment')?.role, 'lender');
    assert.equal(getRouteMeta('/does-not-exist'), undefined);
  });
});

describe('Part C: Centralized API service, real-API parsing, and session lifecycle', () => {
  it('deduplicates concurrent ensureRoleSession calls and isolates owner vs lender context', async () => {
    const [ownerIdA, ownerIdB] = await Promise.all([
      mods.sessionApi.ensureRoleSession('owner'),
      mods.sessionApi.ensureRoleSession('owner'),
    ]);

    assert.equal(ownerIdA, 'demo-owner-session-2026');
    assert.equal(ownerIdB, ownerIdA);
    assert.equal(mods.sessionApi.sessionContext.getActiveRoleContext(), 'owner');

    const lenderId = await mods.sessionApi.ensureRoleSession('lender');
    assert.equal(lenderId, 'demo-lender-session-2026');
    assert.equal(mods.sessionApi.sessionContext.getActiveRoleContext(), 'lender');
  });

  it('maps real HTTP 401, 403, 404, 422 Pydantic arrays, 500, and rejects non-JSON 200 without mock fallback', async () => {
    const originalFetch = globalThis.fetch;
    mods.env.ENV.useMockApi = false;

    try {
      // 401 Unauthorized
      globalThis.fetch = async () =>
        new Response(JSON.stringify({ detail: 'Session expired' }), {
          status: 401,
          headers: { 'content-type': 'application/json' },
        });
      await assert.rejects(
        () => mods.api.apiRequest('/api/overview'),
        (err) => err instanceof mods.typesApi.UnauthorizedError && err.message === 'Session expired',
      );

      // 403 Restricted nested FastAPI detail shape
      globalThis.fetch = async () =>
        new Response(
          JSON.stringify({
            detail: {
              message: 'Not shared by owner',
              required_permission: 'customer_identities',
            },
          }),
          {
            status: 403,
            headers: { 'content-type': 'application/json' },
          },
        );
      await assert.rejects(
        () => mods.api.apiRequest('/api/customer-concentration'),
        (err) =>
          mods.typesApi.isRestrictedAccessError(err) &&
          err.requiredPermission === 'customer_identities' &&
          err.message === 'Not shared by owner',
      );

      // 404 Not Found
      globalThis.fetch = async () =>
        new Response(JSON.stringify({ message: 'Missing resource' }), {
          status: 404,
          headers: { 'content-type': 'application/json' },
        });
      await assert.rejects(
        () => mods.api.apiRequest('/api/data-requests/missing/respond', { method: 'POST' }),
        (err) => err instanceof mods.typesApi.NotFoundError,
      );

      // 422 Pydantic array detail extraction
      globalThis.fetch = async () =>
        new Response(
          JSON.stringify({
            detail: [
              {
                loc: ['body', 'loan_amount'],
                msg: 'Input should be greater than 0',
                type: 'greater_than',
              },
            ],
          }),
          {
            status: 422,
            headers: { 'content-type': 'application/json' },
          },
        );
      await assert.rejects(
        () => mods.api.apiRequest('/api/loan-assessment', { method: 'POST', body: {} }),
        (err) =>
          err instanceof mods.typesApi.ValidationError &&
          err.message === 'Input should be greater than 0' &&
          err.issues.length === 1,
      );

      // 500 Server Error
      globalThis.fetch = async () =>
        new Response(JSON.stringify({ message: 'Internal failure' }), {
          status: 500,
          headers: { 'content-type': 'application/json' },
        });
      await assert.rejects(
        () => mods.api.apiRequest('/api/health'),
        (err) => err instanceof mods.typesApi.ServerError,
      );

      // HTTP 200 HTML / non-JSON response must throw ServerError instead of returning null
      globalThis.fetch = async () =>
        new Response('<html><body>Bad Gateway</body></html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        });
      await assert.rejects(
        () => mods.api.apiRequest('/api/overview'),
        (err) => err instanceof mods.typesApi.ServerError,
      );

      // Network failure must throw NetworkError (no silent mock fallback)
      globalThis.fetch = async () => {
        throw new TypeError('Failed to fetch');
      };
      await assert.rejects(
        () => mods.api.apiRequest('/api/overview'),
        (err) => err instanceof mods.typesApi.NetworkError,
      );
    } finally {
      globalThis.fetch = originalFetch;
      mods.env.ENV.useMockApi = true;
    }
  });

  it('respects AbortSignal cancellation cleanly', async () => {
    const controller = new AbortController();
    controller.abort();
    await assert.rejects(
      () => mods.financialApi.getOverview(undefined, controller.signal),
      (err) => err instanceof DOMException && err.name === 'AbortError',
    );
  });
});

describe('Part D & E: 23-operation mock coverage, sharing boundaries, and AI chat isolation', () => {
  it('completes owner sharing -> lender restriction -> request -> approve -> revoke workflow', async () => {
    const {
      getHealth,
      sessionContext,
    } = mods.sessionApi;
    const health = await getHealth();
    assert.equal(health.data.status, 'ok');

    // Verify all 10 agreed sharing categories exist
    assert.equal(mods.permissionsConfig.SHARING_CATEGORY_LIST.length, 10);

    // Owner previews enabling customer_identities without mutating saved state
    const beforeSaved = await mods.sharingApi.getSharingPermissions();
    assert.equal(beforeSaved.data.permissions.customer_identities, false);

    const preview = await mods.sharingApi.previewSharingPermissions({
      permissions: { ...beforeSaved.data.permissions, customer_identities: true },
    });
    assert.equal(preview.data.permissions.customer_identities, true);

    const stillSaved = await mods.sharingApi.getSharingPermissions();
    assert.equal(stillSaved.data.permissions.customer_identities, false);

    // Lender sees anonymized Customer A..C when customer_identities is false
    const concAnonymized = await mods.financialApi.getCustomerConcentration({ top_n: 3 });
    assert.equal(concAnonymized.data.identities_shared, false);
    assert.equal(concAnonymized.data.customers.length, 3);
    assert.equal(concAnonymized.data.customers[0].display_name, 'Customer A');

    // Lender requests customer_identities access; duplicate pending request is rejected
    const createdReq = await mods.sharingApi.createDataRequest({
      category: 'customer_identities',
      reason: 'Need counterparty legal names for exposure check.',
    });
    assert.equal(createdReq.data.status, 'pending');

    await assert.rejects(
      () =>
        mods.sharingApi.createDataRequest({
          category: 'customer_identities',
          reason: 'Duplicate request attempt',
        }),
      (err) => err instanceof mods.typesApi.ValidationError,
    );

    // Establish lender session first, then verify owner approval clears stale lender session
    await mods.sessionApi.ensureRoleSession('lender');
    assert.equal(sessionContext.getRoleSessionId('lender'), 'demo-lender-session-2026');

    const approved = await mods.sharingApi.respondToDataRequest(createdReq.data.id, {
      decision: 'approve',
      response_note: 'Approved for committee.',
    });
    assert.equal(approved.data.status, 'approved');
    assert.equal(sessionContext.getRoleSessionId('lender'), null);

    // Second transition on same already-resolved request must fail with 422
    await assert.rejects(
      () =>
        mods.sharingApi.respondToDataRequest(createdReq.data.id, {
          decision: 'decline',
        }),
      (err) => err instanceof mods.typesApi.ValidationError,
    );

    // Lender now sees legal counterparty names
    const concUnlocked = await mods.financialApi.getCustomerConcentration({ top_n: 3 });
    assert.equal(concUnlocked.data.identities_shared, true);
    assert.equal(
      concUnlocked.data.customers[0].display_name,
      'Apex Auto Components Pvt. Ltd.',
    );

    // Revoke cash_flow_summary & existing_debt -> lender gets 403 RestrictedAccessError & insufficient_information
    await mods.sharingApi.updateSharingPermissions({
      permissions: {
        ...stillSaved.data.permissions,
        cash_flow_summary: false,
        existing_debt: false,
        revenue_summary: false,
      },
    });

    await assert.rejects(
      () => mods.financialApi.getRevenueStability(),
      (err) =>
        mods.typesApi.isRestrictedAccessError(err) &&
        err.requiredPermission === 'revenue_summary',
    );
    await assert.rejects(
      () => mods.financialApi.getExistingLoans(undefined, undefined, 'lender'),
      (err) =>
        mods.typesApi.isRestrictedAccessError(err) &&
        err.requiredPermission === 'existing_debt',
    );
    await assert.rejects(
      () =>
        mods.financialApi.assessLoanAffordability(
          { loan_amount: 4_500_000, annual_interest_rate: 12, tenure_months: 60 },
          undefined,
          'lender',
        ),
      (err) =>
        mods.typesApi.isRestrictedAccessError(err) &&
        err.requiredPermission === 'cash_flow_summary',
    );

    const assessment = await mods.financialApi.getLenderCreditAssessment();
    assert.equal(assessment.data.recommendation, 'insufficient_information');

    // Lender AI assistant enforces same restrictions as dashboards
    await assert.rejects(
      () =>
        mods.chatApi.sendChatMessage(
          { session_id: 'demo-lender-session-2026', question: 'Is the business revenue stable?' },
          { role: 'lender' },
        ),
      (err) =>
        mods.typesApi.isRestrictedAccessError(err) &&
        err.requiredPermission === 'revenue_summary',
    );
  });

  it('covers remaining owner & lender endpoints and validates edge inputs', async () => {
    const overview = await mods.financialApi.getOverview();
    const monthly = await mods.financialApi.getMonthlySales();
    const decline = await mods.financialApi.getSalesDecline({
      from_month: '2026-05',
      to_month: '2026-07',
    });
    const expenses = await mods.financialApi.getExpenses();
    const receivables = await mods.financialApi.getReceivables();
    const payables = await mods.financialApi.getPayables();
    const cashFlow = await mods.financialApi.getCashFlow();
    const existingLoans = await mods.financialApi.getExistingLoans(undefined, undefined, 'owner');
    const loanAssessment = await mods.financialApi.assessLoanAffordability(
      { loan_amount: 4_500_000, annual_interest_rate: 12, tenure_months: 60 },
      undefined,
      'owner',
    );
    const lenderOverview = await mods.financialApi.getLenderCreditOverview();
    const ageing = await mods.financialApi.getReceivablesAgeing();
    const requests = await mods.sharingApi.getDataRequests();
    const ownerChat = await mods.chatApi.sendChatMessage(
      { session_id: 'demo-owner-session-2026', question: 'Who owes me money?' },
      { role: 'owner' },
    );

    assert.equal(overview.data.total_revenue, 37_800_000);
    assert.equal(monthly.data.monthly_sales.length, 12);
    assert.equal(decline.data.monthly_comparison.length, 3);
    assert.equal(expenses.data.categories.length > 0, true);
    assert.equal(receivables.data.total_receivables, 6_420_000);
    assert.equal(payables.data.total_payables, 3_840_000);
    assert.equal(cashFlow.data.monthly_cash_flow.length, 12);
    assert.equal(existingLoans.data.remaining_loan_balance, 1_920_000);
    assert.equal(typeof loanAssessment.data.new_monthly_emi, 'number');
    assert.equal(lenderOverview.data.annual_revenue, overview.data.total_revenue);
    assert.equal(ageing.data.ageing_buckets.length, 4);
    assert.equal(Array.isArray(requests.data.requests), true);
    assert.equal(ownerChat.data.metrics.total_receivables, 6_420_000);

    // Invalid empty chat question and invalid month ordering reject cleanly with 422
    await assert.rejects(
      () =>
        mods.chatApi.sendChatMessage(
          { session_id: 'demo-owner-session-2026', question: '   ' },
          { role: 'owner' },
        ),
      (err) => err instanceof mods.typesApi.ValidationError,
    );
    await assert.rejects(
      () =>
        mods.financialApi.getSalesDecline({
          from_month: '2026-08',
          to_month: '2026-05',
        }),
      (err) => err instanceof mods.typesApi.ValidationError,
    );
  });
});

describe('Part F & UI rendering safety: SSR checks on null, restricted, XSS, and badges', () => {
  it('renders null as Unavailable, zero as ₹0, and restricted states safely without raw HTML injection', () => {
    const h = mods.react.createElement;
    const htmlNull = mods.renderToStaticMarkup(
      h(mods.MetricCard, { label: 'Cash Available', value: null, isCurrency: true }),
    );
    assert.match(htmlNull, /Unavailable/);
    assert.doesNotMatch(htmlNull, /₹0/);

    const htmlZero = mods.renderToStaticMarkup(
      h(mods.MetricCard, { label: 'Overdue Debt', value: 0, isCurrency: true }),
    );
    assert.match(htmlZero, /₹0/);

    const htmlBadgeOwner = mods.renderToStaticMarkup(
      h(mods.DataRequestStatusBadge, { status: 'pending', perspective: 'owner' }),
    );
    assert.match(htmlBadgeOwner, /Pending Your Review/);

    const htmlBadgeLender = mods.renderToStaticMarkup(
      h(mods.DataRequestStatusBadge, { status: 'pending', perspective: 'lender' }),
    );
    assert.match(htmlBadgeLender, /Pending Owner Review/);

    const htmlChat = mods.renderToStaticMarkup(
      h(
        mods.MemoryRouter,
        null,
        h(mods.AssistantMessageCard, {
          turn: {
            id: 't1',
            question: 'Test question',
            status: 'success',
            data: {
              answer: '<script>alert(1)</script> Safe answer',
              metrics: { dscr: null },
              sources: ['Tally XML'],
              suggested_questions: [],
              missing_permissions: [],
              assumptions: [],
            },
          },
          role: 'owner',
          isSending: false,
          onRetry: () => {},
          onSelectSuggestedQuestion: () => {},
        }),
      ),
    );
    assert.doesNotMatch(htmlChat, /<script>alert\(1\)<\/script>/);
    assert.match(htmlChat, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.match(htmlChat, /Unavailable/);

    const htmlLoanStale = mods.renderToStaticMarkup(
      h(mods.LoanAssessmentResultCard, {
        role: 'lender',
        isStale: true,
        result: {
          new_monthly_emi: 0,
          existing_monthly_debt_service: null,
          combined_monthly_debt_service: null,
          estimated_monthly_cash_available: null,
          estimated_cash_after_debt_service: null,
          estimated_dscr: null,
          assessment: 'manageable_with_tight_liquidity',
          reasons: [],
          assumptions: [],
          sources: [],
        },
      }),
    );
    assert.match(htmlLoanStale, /Scenario inputs changed/);
    assert.match(htmlLoanStale, /₹0/);
    assert.match(htmlLoanStale, /Unavailable/);
  });
});

describe('Stage 2: Authentication, ProtectedRoute isolation, and Logout', () => {
  it('validates demo owner & lender login, rejects invalid credentials, and clears session on logout', async () => {
    // Rejects invalid credentials without creating a session
    await assert.rejects(
      () =>
        mods.authApi.loginWithCredentials({
          email: 'owner@horizon.example',
          password: 'WrongPassword!',
        }),
      (err) => err instanceof mods.typesApi.ApiError && err.statusCode === 401,
    );
    assert.equal(mods.authApi.getAuthState().status, 'unauthenticated');
    assert.equal(mods.sessionApi.sessionContext.getActiveRoleContext(), null);

    // Owner login succeeds and establishes owner session
    const ownerUser = await mods.authApi.loginWithCredentials({
      email: 'owner@horizon.example',
      password: 'HorizonOwnerDemo!',
    });
    assert.equal(ownerUser.role, 'owner');
    assert.equal(mods.authApi.getAuthState().status, 'authenticated');
    assert.equal(mods.sessionApi.sessionContext.getActiveRoleContext(), 'owner');

    // Logout wipes auth state and role session
    await mods.authApi.logout();
    assert.equal(mods.authApi.getAuthState().status, 'unauthenticated');
    assert.equal(mods.sessionApi.sessionContext.getActiveRoleContext(), null);
    assert.equal(mods.sessionApi.sessionContext.getRoleSessionId('owner'), null);

    // Lender login succeeds and establishes lender session
    const lenderUser = await mods.authApi.loginWithCredentials({
      email: 'lender@horizon.example',
      password: 'HorizonLenderDemo!',
    });
    assert.equal(lenderUser.role, 'lender');
    assert.equal(mods.sessionApi.sessionContext.getActiveRoleContext(), 'lender');
  });

  it('prevents unauthenticated and cross-role access in ProtectedRoute and hides demo hints in real mode', async () => {
    const h = mods.react.createElement;
    const renderProtected = (requiredRole) =>
      mods.renderToStaticMarkup(
        h(
          mods.MemoryRouter,
          { initialEntries: [`/${requiredRole}/dashboard`] },
          h(
            mods.ProtectedRoute,
            { requiredRole },
            h('div', null, `SECRET_${requiredRole.toUpperCase()}_PORTAL`),
          ),
        ),
      );

    // Unauthenticated direct access must NOT render protected content or create session
    assert.doesNotMatch(renderProtected('owner'), /SECRET_OWNER_PORTAL/);
    assert.doesNotMatch(renderProtected('lender'), /SECRET_LENDER_PORTAL/);
    assert.equal(mods.sessionApi.sessionContext.getActiveRoleContext(), null);

    // Owner authenticated: owner route renders, lender route is blocked
    await mods.authApi.loginWithCredentials({
      email: 'owner@horizon.example',
      password: 'HorizonOwnerDemo!',
    });
    assert.match(renderProtected('owner'), /SECRET_OWNER_PORTAL/);
    assert.doesNotMatch(renderProtected('lender'), /SECRET_LENDER_PORTAL/);

    // Logout blocks previously accessible owner route (e.g. browser back)
    await mods.authApi.logout();
    assert.doesNotMatch(renderProtected('owner'), /SECRET_OWNER_PORTAL/);

    // Real-mode disables mock credential login & demo credential UI
    mods.env.ENV.useMockApi = false;
    assert.equal(mods.authApi.isMockAuthEnabled(), false);
    assert.equal((await mods.authApi.loadDemoAccountsForDisplay()).length, 0);
    const loginRealHtml = mods.renderToStaticMarkup(
      h(mods.MemoryRouter, { initialEntries: ['/login'] }, h(mods.LoginPage)),
    );
    assert.doesNotMatch(loginRealHtml, /owner@horizon\.example/);
    assert.match(loginRealHtml, /Live authentication mode is enabled/);
  });
});
