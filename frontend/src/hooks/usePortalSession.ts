import { useEffect, useState } from 'react';
import type { UserRole } from '../config/routes';
import { getAuthState, subscribeAuthState } from '../services/authApi';
import { sessionContext } from '../services/sessionApi';

export interface PortalSessionState {
  isReady: boolean;
  errorMessage: string | null;
  retry: () => void;
}

/**
 * Verifies the active authenticated role matches the requested portal without
 * auto-creating unauthenticated sessions on direct URL navigation.
 */
export function usePortalSession(role: UserRole): PortalSessionState {
  const [authState, setAuthState] = useState(() => getAuthState());

  useEffect(() => {
    return subscribeAuthState(setAuthState);
  }, []);

  const matchesRole =
    authState.status === 'authenticated' && authState.user?.role === role;

  if (matchesRole && sessionContext.getActiveRoleContext() !== role) {
    sessionContext.setActiveSessionContext(
      role,
      authState.user?.session_id,
    );
  }

  return {
    isReady: matchesRole && Boolean(sessionContext.getRoleSessionId(role)),
    errorMessage: null,
    retry: () => {},
  };
}
