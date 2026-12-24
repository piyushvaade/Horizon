import type { UserRole } from '../config/routes';

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface AuthSessionUser {
  user_id: number | string;
  role: UserRole;
  business_id?: number;
  display_name: string;
  session_id: string;
}

export interface AuthState {
  status: 'unauthenticated' | 'authenticated';
  user: AuthSessionUser | null;
}

/**
 * Proposed future backend auth contract (pending agreement with FastAPI teammate).
 * Do not replace agreed A01-A23 endpoints without backend alignment.
 */
export interface FutureAuthLoginResponseData {
  user_id: number | string;
  role: UserRole;
  business_id?: number;
  session_id?: string;
}

export interface FutureAuthMeResponseData {
  user_id: number | string;
  role: UserRole;
  business_id?: number;
  display_name?: string;
}

export interface FutureAuthLogoutResponseData {
  logged_out: boolean;
}
