import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { PORTAL_PROFILES, ROUTES } from '../../config/routes';
import {
  isMockAuthEnabled,
  loadDemoAccountsForDisplay,
  loginWithCredentials,
  type DemoAccountDescriptor,
} from '../../services/authApi';
import { isApiError } from '../../types/api';
import { LanguageThemeControls } from '../common/LanguageThemeControls';
import { BrandMark } from '../navigation/BrandMark';
import { Button, Input } from '../ui';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface LocationRedirectState {
  from?: string;
}

export function LoginForm() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectState = location.state as LocationRedirectState | null;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isSubmittingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [demoAccounts, setDemoAccounts] = useState<
    readonly DemoAccountDescriptor[]
  >([]);

  const mockMode = isMockAuthEnabled();

  useEffect(() => {
    let active = true;
    if (mockMode) {
      void loadDemoAccountsForDisplay().then((accounts) => {
        if (active) setDemoAccounts(accounts);
      });
    }
    return () => {
      active = false;
      abortControllerRef.current?.abort();
      isSubmittingRef.current = false;
    };
  }, [mockMode]);

  const validateFields = (): boolean => {
    let valid = true;
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      setEmailError('Enter your email address.');
      valid = false;
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setEmailError('Enter a valid email address.');
      valid = false;
    } else {
      setEmailError(null);
    }

    if (!password) {
      setPasswordError('Enter your password.');
      valid = false;
    } else {
      setPasswordError(null);
    }

    return valid;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmittingRef.current) return;

    setFormError(null);
    if (!validateFields()) {
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const user = await loginWithCredentials(
        { email: email.trim(), password },
        controller.signal,
      );
      if (controller.signal.aborted) return;

      const defaultDest = PORTAL_PROFILES[user.role].defaultPath;
      const requestedFrom = redirectState?.from;
      const rolePrefix = `/${user.role}/`;
      const targetDest =
        requestedFrom && requestedFrom.startsWith(rolePrefix)
          ? requestedFrom
          : defaultDest;

      navigate(targetDest, { replace: true });
    } catch (err) {
      if (
        controller.signal.aborted ||
        (err instanceof DOMException && err.name === 'AbortError')
      ) {
        return;
      }
      setFormError(
        isApiError(err)
          ? err.message
          : 'Unable to sign in right now. Please try again.',
      );
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        isSubmittingRef.current = false;
      }
      setIsSubmitting(false);
    }
  };

  const handleSelectDemoAccount = (demoEmail: string, demoPassword: string) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setEmailError(null);
    setPasswordError(null);
    setFormError(null);
  };

  return (
    <div className="login-form-inner space-y-7">
      <div className="flex items-center justify-between gap-4">
        <Link
          to={ROUTES.HOME}
          className="rounded-lg focus-visible:outline-offset-4"
          aria-label="Horizon home"
        >
          <BrandMark tone="forest" />
        </Link>

        <div className="flex items-center gap-3">
          <LanguageThemeControls />
          <Link
            to={ROUTES.HOME}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--horizon-muted)] hover:text-[var(--horizon-ink)] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('login.backHome')}</span>
          </Link>
        </div>
      </div>

      <div className="space-y-1.5">
        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--horizon-ink)]">
          {t('login.title')}
        </h1>
        <p className="text-sm text-[var(--horizon-muted)]">
          {t('login.subtitle')}
        </p>
      </div>

      {!mockMode && (
        <div
          role="status"
          className="rounded-xl border border-[var(--horizon-border)] bg-white px-4 py-3 text-xs text-[var(--horizon-muted)]"
        >
          Live authentication mode is enabled (`VITE_USE_MOCK_API=false`). Sign
          in requires active backend authentication endpoints.
        </div>
      )}

      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-[var(--horizon-danger)]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Input
          type="email"
          name="email"
          autoComplete="email"
          label={t('login.email')}
          placeholder="you@horizon.example"
          value={email}
          error={emailError ?? undefined}
          disabled={isSubmitting}
          onChange={(event) => {
            setEmail(event.target.value);
            if (emailError) setEmailError(null);
            if (formError) setFormError(null);
          }}
        />

        <Input
          type={showPassword ? 'text' : 'password'}
          name="password"
          autoComplete="current-password"
          label={t('login.password')}
          placeholder="Enter your password"
          value={password}
          error={passwordError ?? undefined}
          disabled={isSubmitting}
          onChange={(event) => {
            setPassword(event.target.value);
            if (passwordError) setPasswordError(null);
            if (formError) setFormError(null);
          }}
          rightAddon={
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              className="rounded p-1 text-[var(--horizon-muted)] hover:text-[var(--horizon-ink)] cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          }
        />

        <Button
          type="submit"
          size="lg"
          fullWidth
          isLoading={isSubmitting}
          disabled={isSubmitting}
          rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
          className="bg-[var(--horizon-forest)] hover:bg-[var(--horizon-deep)]"
        >
          {isSubmitting ? t('login.signingIn') : t('login.signIn')}
        </Button>
      </form>

      {mockMode && demoAccounts.length > 0 && (
        <aside
          aria-label="Mock mode demonstration accounts"
          className="rounded-xl border border-[var(--horizon-border)] bg-white p-4 space-y-3"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--horizon-forest)]">
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Demo Accounts (Mock Mode Only)</span>
          </div>
          <p className="text-[11px] text-[var(--horizon-muted)] leading-relaxed">
            Synthetic prototype credentials for local evaluation. Role switching
            requires logging out and signing in with the other account.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {demoAccounts.map((acc) => (
              <button
                key={acc.role}
                type="button"
                disabled={isSubmitting}
                onClick={() => handleSelectDemoAccount(acc.email, acc.password)}
                className="rounded-lg border border-[var(--horizon-border)] bg-[var(--horizon-ivory)] px-3 py-2 text-left hover:border-[var(--horizon-emerald)] hover:bg-[var(--horizon-mint)]/35 transition-colors cursor-pointer disabled:opacity-50"
              >
                <span className="block text-xs font-semibold text-[var(--horizon-ink)]">
                  {acc.label}
                </span>
                <span className="mt-0.5 block text-[11px] text-[var(--horizon-muted)] truncate">
                  {acc.email}
                </span>
              </button>
            ))}
          </div>
        </aside>
      )}
    </div>
  );
}
