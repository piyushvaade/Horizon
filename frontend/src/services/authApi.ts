import { ENV } from '../config/env';
import type { DemoAccountDescriptor } from '../mocks/mockAuth';
import { ApiError } from '../types/api';
import type {
  AuthSessionUser,
  AuthState,
  FutureAuthLoginResponseData,
  FutureAuthLogoutResponseData,
  FutureAuthMeResponseData,
  LoginCredentials,
} from '../types/auth';
import { apiRequest } from './api';
import { createDemoSession, sessionContext } from './sessionApi';

export type { DemoAccountDescriptor };

let currentAuthState: AuthState = {
  status: 'unauthenticated',
  user: null,
};

const authListeners = new Set<(state: AuthState) => void>();
const sessionClearListeners = new Set<() => void>();

function notifyAuthState(): void {
  const snapshot: AuthState = {
    status: currentAuthState.status,
    user: currentAuthState.user ? { ...currentAuthState.user } : null,
  };
  for (const listener of authListeners) {
    listener(snapshot);
  }
}

export function isMockAuthEnabled(): boolean {
  return import.meta.env.VITE_USE_MOCK_API !== 'false' && ENV.useMockApi;
}

/**
 * Loads demonstration credentials asynchronously only when explicit mock mode
 * is active, keeping mock credential strings out of real-mode builds.
 */
export async function loadDemoAccountsForDisplay(): Promise<
  readonly DemoAccountDescriptor[]
> {
  if (import.meta.env.VITE_USE_MOCK_API !== 'false' && ENV.useMockApi) {
    const { listMockDemoAccounts } = await import('../mocks/mockAuth');
    return listMockDemoAccounts();
  }
  return [];
}

export function getAuthState(): AuthState {
  return {
    status: currentAuthState.status,
    user: currentAuthState.user ? { ...currentAuthState.user } : null,
  };
}

export function subscribeAuthState(
  listener: (state: AuthState) => void,
): () => void {
  authListeners.add(listener);
  return () => {
    authListeners.delete(listener);
  };
}

/** Subscribes hooks/queries to cancel pending requests and wipe caches on logout. */
export function subscribeSessionReset(listener: () => void): () => void {
  sessionClearListeners.add(listener);
  return () => {
    sessionClearListeners.delete(listener);
  };
}

export function clearAuthState(): void {
  for (const listener of sessionClearListeners) {
    listener();
  }
  sessionContext.clearSessionContext();
  currentAuthState = { status: 'unauthenticated', user: null };
  notifyAuthState();
}

export async function loginWithCredentials(
  credentials: LoginCredentials,
  signal?: AbortSignal,
): Promise<AuthSessionUser> {
  const normalizedEmail = credentials.email.trim().toLowerCase();
  const password = credentials.password;

  if (!normalizedEmail || !password) {
    throw new ApiError(
      422,
      'Email address and password are required.',
      '/api/auth/login',
    );
  }

  // Compile-time constant guard excludes mock credentials completely in VITE_USE_MOCK_API=false builds
  if (import.meta.env.VITE_USE_MOCK_API !== 'false' && ENV.useMockApi) {
    const { validateMockDemoCredentials } = await import('../mocks/mockAuth');
    const matched = validateMockDemoCredentials(normalizedEmail, password);

    if (!matched) {
      throw new ApiError(
        401,
        'Invalid email or password. Please verify your demo credentials.',
        '/api/auth/login',
      );
    }

    // Never forward passwords to /api/session/demo
    sessionContext.clearSessionContext();
    const sessionResponse = await createDemoSession(matched.role, signal);

    const authenticatedUser: AuthSessionUser = {
      user_id: matched.user_id,
      role: matched.role,
      business_id: matched.business_id,
      display_name: sessionResponse.data.actor_name || matched.display_name,
      session_id: sessionResponse.data.session_id,
    };

    currentAuthState = {
      status: 'authenticated',
      user: authenticatedUser,
    };
    notifyAuthState();
    return { ...authenticatedUser };
  }

  // Real API mode (proposed FastAPI auth endpoints; no silent mock fallback)
  let response;
  try {
    response = await apiRequest<FutureAuthLoginResponseData, LoginCredentials>(
      '/api/auth/login',
      {
        method: 'POST',
        body: { email: normalizedEmail, password },
        signal,
      },
    );
  } catch (err) {
    if (err instanceof ApiError && err.statusCode === 404) {
      throw new ApiError(
        503,
        'Backend authentication service (/api/auth/login) is not yet available.',
        '/api/auth/login',
      );
    }
    throw err;
  }

  const role = response.data.role;
  const sessionId =
    response.data.session_id ?? `auth-${role}-${String(response.data.user_id)}`;

  sessionContext.clearSessionContext();
  sessionContext.setActiveSessionContext(role, sessionId);

  const authenticatedUser: AuthSessionUser = {
    user_id: response.data.user_id,
    role,
    business_id: response.data.business_id,
    display_name: role === 'owner' ? 'Business Owner' : 'Credit Underwriter',
    session_id: sessionId,
  };

  currentAuthState = {
    status: 'authenticated',
    user: authenticatedUser,
  };
  notifyAuthState();
  return { ...authenticatedUser };
}

/** Proposed GET /api/auth/me verification in real API mode. */
export async function fetchCurrentAuthUser(
  signal?: AbortSignal,
): Promise<AuthSessionUser | null> {
  if (isMockAuthEnabled()) {
    return currentAuthState.user ? { ...currentAuthState.user } : null;
  }

  const res = await apiRequest<FutureAuthMeResponseData>('/api/auth/me', {
    method: 'GET',
    signal,
  });

  const user: AuthSessionUser = {
    user_id: res.data.user_id,
    role: res.data.role,
    business_id: res.data.business_id,
    display_name:
      res.data.display_name ??
      (res.data.role === 'owner' ? 'Business Owner' : 'Credit Underwriter'),
    session_id: sessionContext.getRoleSessionId(res.data.role) ?? 'cookie-session',
  };
  sessionContext.setActiveSessionContext(user.role, user.session_id);
  currentAuthState = { status: 'authenticated', user };
  notifyAuthState();
  return { ...user };
}

/** Logs out, aborts in-flight requests, and wipes role session & UI state. */
export async function logout(): Promise<void> {
  if (!isMockAuthEnabled()) {
    try {
      await apiRequest<FutureAuthLogoutResponseData>('/api/auth/logout', {
        method: 'POST',
      });
    } catch {
      // Clear local auth & session state regardless of logout transport result
    }
  }
  clearAuthState();
}
