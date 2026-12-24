import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { AuthVisual } from '../components/auth/AuthVisual';
import { LoginForm } from '../components/auth/LoginForm';
import { PORTAL_PROFILES } from '../config/routes';
import { getAuthState, subscribeAuthState } from '../services/authApi';

export function LoginPage() {
  const [authState, setAuthState] = useState(() => getAuthState());

  useEffect(() => {
    document.title = 'Log in · Horizon';
    return subscribeAuthState(setAuthState);
  }, []);

  if (authState.status === 'authenticated' && authState.user) {
    return (
      <Navigate
        to={PORTAL_PROFILES[authState.user.role].defaultPath}
        replace
      />
    );
  }

  return (
    <main className="login-page bg-[var(--horizon-ivory)] text-[var(--horizon-ink)]">
      <section className="login-form-section" aria-label="Sign in">
        <LoginForm />
      </section>
      <aside
        className="login-visual-section"
        aria-label="Horizon platform overview"
      >
        <AuthVisual />
      </aside>
    </main>
  );
}
