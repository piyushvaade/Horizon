import { ENV } from '../config/env';
import type { UserRole } from '../config/routes';
import {
  ApiError,
  NetworkError,
  NotFoundError,
  RestrictedAccessError,
  ServerError,
  UnauthorizedError,
  ValidationError,
  type ApiErrorPayload,
  type ApiRequestOptions,
  type ApiRestrictedResponse,
  type ApiSuccessResponse,
} from '../types/api';

let activeRoleSession: UserRole | null = null;
const roleSessionIds: Record<UserRole, string | null> = {
  owner: null,
  lender: null,
};

export function setActiveSessionContext(role: UserRole, sessionId?: string): void {
  activeRoleSession = role;
  if (sessionId) {
    roleSessionIds[role] = sessionId;
  }
}

export function clearSessionContext(role?: UserRole): void {
  if (role) {
    roleSessionIds[role] = null;
    if (activeRoleSession === role) {
      activeRoleSession = null;
    }
    return;
  }
  activeRoleSession = null;
  roleSessionIds.owner = null;
  roleSessionIds.lender = null;
}

export function getActiveRoleContext(): UserRole | null {
  return activeRoleSession;
}

export function getRoleSessionId(role: UserRole): string | null {
  return roleSessionIds[role];
}

function buildApiPath(endpoint: string): string {
  const cleanEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const withoutDuplicateApi =
    ENV.apiBaseUrl.endsWith('/api') && cleanEndpoint.startsWith('/api/')
      ? cleanEndpoint.slice(4)
      : cleanEndpoint;
  return `${ENV.apiBaseUrl}${withoutDuplicateApi}`;
}

function buildQueryString(
  query?: ApiRequestOptions['query'],
): string {
  if (!query) return '';
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  }
  const encoded = params.toString();
  return encoded ? `?${encoded}` : '';
}

function extractDetailObject(
  detail: unknown,
): { message?: string; required_permission?: string } | null {
  if (!detail || typeof detail !== 'object' || Array.isArray(detail)) {
    return null;
  }
  const rec = detail as Record<string, unknown>;
  return {
    message: typeof rec.message === 'string' ? rec.message : undefined,
    required_permission:
      typeof rec.required_permission === 'string'
        ? rec.required_permission
        : undefined,
  };
}

function extractValidationIssueMessage(detail: unknown): string | null {
  if (!Array.isArray(detail) || detail.length === 0) return null;
  const first = detail[0];
  if (first && typeof first === 'object' && 'msg' in first) {
    const msg = (first as { msg?: unknown }).msg;
    if (typeof msg === 'string' && msg.trim()) {
      return msg.trim();
    }
  }
  return null;
}

function mapHttpError(
  statusCode: number,
  endpoint: string,
  payload: unknown,
): ApiError {
  const body = (payload ?? {}) as ApiErrorPayload;
  const nestedDetail = extractDetailObject(body.detail);
  const validationMessage = extractValidationIssueMessage(body.detail);
  const fallbackMessage = `Request to ${endpoint} failed with status ${statusCode}.`;
  const message =
    typeof body.message === 'string' && body.message.trim()
      ? body.message
      : typeof body.detail === 'string' && body.detail.trim()
        ? body.detail
        : nestedDetail?.message?.trim()
          ? nestedDetail.message
          : validationMessage ?? fallbackMessage;

  switch (statusCode) {
    case 401:
      return new UnauthorizedError(message, endpoint, payload);
    case 403: {
      const restricted = payload as Partial<ApiRestrictedResponse> | undefined;
      return new RestrictedAccessError(
        restricted?.message ?? message,
        endpoint,
        restricted?.required_permission ?? nestedDetail?.required_permission,
        payload,
      );
    }
    case 404:
      return new NotFoundError(message, endpoint, payload);
    case 422: {
      const issues = Array.isArray(body.detail) ? body.detail : [];
      return new ValidationError(message, endpoint, issues, payload);
    }
    case 500:
    default:
      if (statusCode >= 500) {
        return new ServerError(message, endpoint, payload);
      }
      return new ApiError(statusCode, message, endpoint, payload);
  }
}

async function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    throw new DOMException('The operation was aborted.', 'AbortError');
  }
  if (ms <= 0) return;

  await new Promise<void>((resolve, reject) => {
    const timer = globalThis.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    const onAbort = () => {
      globalThis.clearTimeout(timer);
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    };

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Single centralized, typed HTTP request wrapper for all Horizon API calls.
 * Switches transparently between the synthetic mock adapter and live FastAPI
 * endpoints based on ENV.useMockApi without requiring changes in UI components.
 */
export async function apiRequest<TResponse, TBody = unknown>(
  endpoint: string,
  options: ApiRequestOptions<TBody> = {},
): Promise<ApiSuccessResponse<TResponse>> {
  const {
    method = 'GET',
    body,
    query,
    signal,
    roleHeader = activeRoleSession ?? undefined,
  } = options;

  const fullEndpoint = endpoint.startsWith('/api')
    ? endpoint
    : `/api${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

  // Compile-time constant guard allows Vite/Rolldown to eliminate mock modules
  // completely when VITE_USE_MOCK_API=false in real-mode production builds.
  const mockDisabledAtBuild = import.meta.env.VITE_USE_MOCK_API === 'false';
  if (!mockDisabledAtBuild && ENV.useMockApi) {
    const { dispatchMockRequest } = await import('../mocks/mockAdapter');
    await waitWithAbort(90, signal);
    const mockResult = dispatchMockRequest({
      method,
      endpoint: fullEndpoint,
      body,
      query,
      role: roleHeader,
    });

    if (mockResult.statusCode >= 200 && mockResult.statusCode < 300) {
      return mockResult.body as ApiSuccessResponse<TResponse>;
    }

    throw mapHttpError(mockResult.statusCode, fullEndpoint, mockResult.body);
  }

  const url = `${buildApiPath(endpoint)}${buildQueryString(query)}`;
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (roleHeader) {
    headers['X-Horizon-Role'] = roleHeader;
    const sessionId = roleSessionIds[roleHeader];
    if (sessionId) {
      headers['X-Horizon-Session'] = sessionId;
    }
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'include',
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new NetworkError(
      'Unable to reach the Horizon backend service. Please check your connection.',
      fullEndpoint,
      err,
    );
  }

  let parsedBody: unknown = null;
  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.toLowerCase().includes('application/json')) {
    try {
      parsedBody = await response.json();
    } catch {
      parsedBody = null;
    }
  }

  if (!response.ok) {
    throw mapHttpError(response.status, fullEndpoint, parsedBody);
  }

  if (
    !parsedBody ||
    typeof parsedBody !== 'object' ||
    !('data' in parsedBody) ||
    ((parsedBody as { status?: unknown }).status !== undefined &&
      (parsedBody as { status?: unknown }).status !== 'success')
  ) {
    throw new ServerError(
      'Received a non-JSON or malformed response from the Horizon backend.',
      fullEndpoint,
      parsedBody,
    );
  }

  return parsedBody as ApiSuccessResponse<TResponse>;
}
