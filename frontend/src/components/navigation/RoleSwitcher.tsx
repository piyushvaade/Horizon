import { useState } from 'react';
import { Home, LogOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { PORTAL_PROFILES, ROUTES, type UserRole } from '../../config/routes';
import { logout } from '../../services/authApi';
import { Button } from '../ui';

export interface RoleSwitcherProps {
  currentRole: UserRole;
}

/**
 * Portal session action bar: displays the active workspace role alongside
 * explicit Log out (clearing auth state, caches, and active requests) and
 * homepage navigation. Switching roles requires logging out first.
 */
export function RoleSwitcher({ currentRole }: RoleSwitcherProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const profile = PORTAL_PROFILES[currentRole];

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await logout();
    } finally {
      setIsLoggingOut(false);
      navigate(ROUTES.LOGIN, { replace: true });
    }
  };

  return (
    <div className="flex items-center gap-2 shrink-0">
      <span className="hidden md:inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 whitespace-nowrap">
        {profile.userName}
      </span>

      <Link
        to={ROUTES.HOME}
        aria-label="Horizon homepage"
        title="Horizon Homepage"
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors"
      >
        <Home className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">{t('common.home')}</span>
      </Link>

      <Button
        variant="outline"
        size="sm"
        onClick={() => void handleLogout()}
        isLoading={isLoggingOut}
        disabled={isLoggingOut}
        leftIcon={<LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
        aria-label={t('common.logout')}
      >
        <span className="hidden sm:inline">{t('common.logout')}</span>
        <span className="sm:hidden">Exit</span>
      </Button>
    </div>
  );
}
