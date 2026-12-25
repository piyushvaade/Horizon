import { Globe, Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '../../i18n';
import { useTheme } from '../../context/ThemeContext';

export function LanguageThemeControls() {
  const { i18n, t } = useTranslation();
  const { theme, toggleTheme } = useTheme();

  const currentLang = (i18n.language?.slice(0, 2) || 'en') as SupportedLanguage;

  return (
    <div className="flex items-center gap-1.5">
      <label className="relative inline-flex items-center">
        <Globe
          aria-hidden="true"
          className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-500 dark:text-slate-400"
        />
        <select
          aria-label={t('common.language')}
          value={currentLang}
          onChange={(e) => void i18n.changeLanguage(e.target.value)}
          className="rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <option key={lang.code} value={lang.code}>
              {lang.nativeLabel}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === 'light' ? t('common.darkMode') : t('common.lightMode')}
        title={theme === 'light' ? t('common.darkMode') : t('common.lightMode')}
        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
      >
        {theme === 'light' ? (
          <Moon className="h-4 w-4" />
        ) : (
          <Sun className="h-4 w-4 text-amber-400" />
        )}
      </button>
    </div>
  );
}
