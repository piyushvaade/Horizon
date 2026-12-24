import type { SharingCategory } from './permissions';

export type HttpMethod = 'GET' | 'POST' | 'PUT';

export interface ResponseMetadata {
  currency: 'INR';
  period_start: string; // YYYY-MM-DD
  period_end: string;   // YYYY-MM-DD
  source: string;
  is_demo_data?: boolean;
}

export interface ApiSuccessResponse<T> {
  status: 'success';
  data: T;
  metadata: ResponseMetadata;
}

export interface ApiRestrictedResponse {
  status: 'restricted';
  data: null;
  message: string;
  required_permission: SharingCategory | string;
}

export interface ReportingQueryParams {
  from_date?: string; // YYYY-MM-DD
  to_date?: string;   // YYYY-MM-DD
  as_of?: string;     // YYYY-MM-DD
}

export interface SalesDeclineQueryParams extends ReportingQueryParams {
  from_month?: string; // YYYY-MM
  to_month?: string;   // YYYY-MM
}

export interface CustomerConcentrationQueryParams extends ReportingQueryParams {
  top_n?: number;
}

export interface ApiRequestOptions<TBody = unknown> {
  method?: HttpMethod;
  body?: TBody;
  query?:
    | CustomerConcentrationQueryParams
    | SalesDeclineQueryParams
    | ReportingQueryParams
    | Record<string, string | number | boolean | undefined>;
  signal?: AbortSignal;
  roleHeader?: 'owner' | 'lender';
}

export type KnownErrorStatus = 401 | 403 | 404 | 422 | 500;

export interface ValidationFieldIssue {
  loc?: Array<string | number>;
  msg: string;
  type?: string;
}

export interface ApiErrorPayload {
  status?: string;
  message?: string;
  detail?: string | ValidationFieldIssue[];
  required_permission?: string;
}

export class ApiError extends Error {
  readonly statusCode: number;
  readonly endpoint: string;
  readonly payload?: unknown;

  constructor(
    statusCode: number,
    message: string,
    endpoint: string,
    payload?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.endpoint = endpoint;
    this.payload = payload;
  }
}

export class UnauthorizedError extends ApiError {
  constructor(message: string, endpoint: string, payload?: unknown) {
    super(401, message, endpoint, payload);
    this.name = 'UnauthorizedError';
  }
}

export class RestrictedAccessError extends ApiError {
  readonly requiredPermission?: string;

  constructor(
    message: string,
    endpoint: string,
    requiredPermission?: string,
    payload?: unknown,
  ) {
    super(403, message, endpoint, payload);
    this.name = 'RestrictedAccessError';
    this.requiredPermission = requiredPermission;
  }
}

export class NotFoundError extends ApiError {
  constructor(message: string, endpoint: string, payload?: unknown) {
    super(404, message, endpoint, payload);
    this.name = 'NotFoundError';
  }
}

export class ValidationError extends ApiError {
  readonly issues: ValidationFieldIssue[];

  constructor(
    message: string,
    endpoint: string,
    issues: ValidationFieldIssue[] = [],
    payload?: unknown,
  ) {
    super(422, message, endpoint, payload);
    this.name = 'ValidationError';
    this.issues = issues;
  }
}

export class ServerError extends ApiError {
  constructor(message: string, endpoint: string, payload?: unknown) {
    super(500, message, endpoint, payload);
    this.name = 'ServerError';
  }
}

export class NetworkError extends ApiError {
  constructor(message: string, endpoint: string, payload?: unknown) {
    super(0, message, endpoint, payload);
    this.name = 'NetworkError';
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export function isRestrictedAccessError(
  error: unknown,
): error is RestrictedAccessError {
  return error instanceof RestrictedAccessError;
}
