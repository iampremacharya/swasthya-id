import React from 'react';
import { Globe } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';

export function LanguageSwitcher({ variant = 'light', compact = false }) {
  const { locale, setLocale, t } = useI18n();
  const isDark = variant === 'dark';

  return (
    <div
      className={`sw-lang-switch ${isDark ? 'dark' : 'light'} ${compact ? 'compact' : ''}`}
      role="group"
      aria-label={t('lang.switcherLabel')}
    >
      {!compact && <Globe size={13} aria-hidden="true" style={{ opacity: 0.8, marginLeft: 4 }} />}
      <button
        type="button"
        className={`sw-lang-btn ${locale === 'en' ? 'active' : ''}`}
        aria-pressed={locale === 'en'}
        onClick={() => setLocale('en')}
      >
        {t('lang.english')}
      </button>
      <button
        type="button"
        className={`sw-lang-btn ${locale === 'ne' ? 'active' : ''}`}
        aria-pressed={locale === 'ne'}
        onClick={() => setLocale('ne')}
      >
        {t('lang.nepali')}
      </button>
    </div>
  );
}
