import type { UserRole } from '../config/routes';
import type { ApiSuccessResponse } from '../types/api';
import type {
  DemoSessionData,
  DemoSessionRequest,
  HealthData,
} from '../types/permissions';
import {
  apiRequest,
  clearSessionContext,
  getActiveRoleContext,
  getRoleSessionId,
  setActiveSessionContext,
} from './api';

/** A01: Check backend or mock API service health. */
export function getHealth(
  signal?: AbortSignal,
): Promise<ApiSuccessResponse<HealthData>> {
  return apiRequest<HealthData>('/api/health', {
    method: 'GET',
    signal,
  });
}

const inFlightSessions: Record<UserRole, Promise<string> | null> = {
  owner: null,
  lender: null,
};

function clearInFlightSession(role?: UserRole): void {
  if (role) {
    inFlightSessions[role] = null;
    return;
  }
  inFlightSessions.owner = null;
  inFlightSessions.lender = null;
}

function awaitWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'));
  }

  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (error) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}

/** A02: Initialize a role-scoped demo session for Owner or Lender. */
export async function createDemoSession(
  role: UserRole,
  signal?: AbortSignal,
): Promise<ApiSuccessResponse<DemoSessionData>> {
  const response = await apiRequest<DemoSessionData, DemoSessionRequest>(
    '/api/session/demo',
    {
      method: 'POST',
      body: { role },
      roleHeader: role,
      signal,
    },
  );
  setActiveSessionContext(role, response.data.session_id);
  return response;
}

/**
 * Ensures an active session exists for the given role, deduplicating concurrent
 * initialization calls across layout guards and child modules (e.g. ChatAssistant).
 */
export function ensureRoleSession(
  role: UserRole,
  signal?: AbortSignal,
): Promise<string> {
  setActiveSessionContext(role);
  const existingId = getRoleSessionId(role);
  if (existingId) {
    return awaitWithAbort(Promise.resolve(existingId), signal);
  }

  let pending = inFlightSessions[role];
  if (!pending) {
    pending = createDemoSession(role)
      .then((res) => res.data.session_id)
      .finally(() => {
        inFlightSessions[role] = null;
      });
    inFlightSessions[role] = pending;
  }

  return awaitWithAbort(pending, signal);
}

export const sessionContext = {
  setActiveSessionContext,
  clearSessionContext: (role?: UserRole) => {
    clearInFlightSession(role);
    clearSessionContext(role);
  },
  getActiveRoleContext,
  getRoleSessionId,
};
