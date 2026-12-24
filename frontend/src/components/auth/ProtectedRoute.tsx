import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { PORTAL_PROFILES, ROUTES, type UserRole } from '../../config/routes';
import { getAuthState, subscribeAuthState } from '../../services/authApi';

export interface ProtectedRouteProps {
  requiredRole: UserRole;
  children: ReactNode;
}

/**
 * Guards role-isolated portals:
 * - Unauthenticated requests redirect to /login without auto-creating sessions.
 * - Cross-role access redirects back to the authenticated user's own workspace.
 */
export function ProtectedRoute({
  requiredRole,
  children,
}: ProtectedRouteProps) {
  const location = useLocation();
  const [authState, setAuthState] = useState(() => getAuthState());

  useEffect(() => {
    return subscribeAuthState(setAuthState);
  }, []);

  if (authState.status !== 'authenticated' || !authState.user) {
    return (
      <Navigate
        to={ROUTES.LOGIN}
        replace
        state={{ from: location.pathname }}
      />
    );
  }

  if (authState.user.role !== requiredRole) {
    return (
      <Navigate
        to={PORTAL_PROFILES[authState.user.role].defaultPath}
        replace
      />
    );
  }

  return <>{children}</>;
}
