import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { formatDate as apiFormatDate, formatDateTime as apiFormatDateTime, setApiLocale } from '../services/api.js';
import { EN_MESSAGES } from './en.js';
import { NE_MESSAGES } from './ne.js';

export const LOCALE_STORAGE_KEY = 'swasthya_locale';
export const SUPPORTED_LOCALES = ['en', 'ne'];

const DICTIONARIES = {
  en: EN_MESSAGES,
  ne: NE_MESSAGES,
};

export function normalizeLocale(val) {
  if (val === 'ne' || (typeof val === 'string' && val.toLowerCase().startsWith('ne'))) {
    return 'ne';
  }
  return 'en';
}

export function readStoredLocale() {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage?.getItem === 'function') {
      return normalizeLocale(window.localStorage.getItem(LOCALE_STORAGE_KEY));
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
  return 'en';
}

function getNested(obj, key) {
  if (!obj || !key) return undefined;
  const parts = String(key).split('.');
  let cur = obj;
  for (const part of parts) {
    if (cur && Object.prototype.hasOwnProperty.call(cur, part)) {
      cur = cur[part];
    } else {
      return undefined;
    }
  }
  return cur;
}

function interpolate(str, vars) {
  if (typeof str !== 'string' || !vars) return str;
  return str.replace(/\{\{(\w+)\}\}/g, (_m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : ''));
}

export function translateForLocale(locale, key, vars) {
  const norm = normalizeLocale(locale);
  const dict = DICTIONARIES[norm] || DICTIONARIES.en;
  let val = getNested(dict, key);
  if (val === undefined && norm !== 'en') {
    val = getNested(DICTIONARIES.en, key);
  }
  if (typeof val === 'function') {
    return val(vars || {});
  }
  if (typeof val === 'string') {
    return interpolate(val, vars);
  }
  return key;
}

export function renderNotificationForLocale(notif, locale) {
  if (!notif) return { title: '', message: '' };
  const norm = normalizeLocale(locale);
  const dict = (DICTIONARIES[norm] || DICTIONARIES.en).notifications;
  const entry = notif.i18nKey ? dict?.[notif.i18nKey] : null;
  if (entry) {
    const params = notif.i18nParams || {};
    const title = typeof entry.title === 'function' ? entry.title(params) : entry.title || notif.title || '';
    const message = typeof entry.message === 'function' ? entry.message(params) : entry.message || notif.message || '';
    return { title, message };
  }
  return {
    title: notif.title || '',
    message: notif.message_preview || notif.message || '',
  };
}

const DEFAULT_FALLBACK = {
  locale: 'en',
  setLocale: () => {},
  toggleLocale: () => {},
  t: (key, vars) => translateForLocale('en', key, vars),
  formatDate: (val) => apiFormatDate(val, 'en'),
  formatDateTime: (val) => apiFormatDateTime(val, 'en'),
  renderNotification: (notif) => renderNotificationForLocale(notif, 'en'),
};

const I18nContext = createContext(DEFAULT_FALLBACK);

export function I18nProvider({ children, initialLocale }) {
  const [locale, setLocaleState] = useState(() =>
    initialLocale ? normalizeLocale(initialLocale) : readStoredLocale()
  );

  const setLocale = useCallback((next) => {
    const norm = normalizeLocale(next);
    setLocaleState(norm);
    setApiLocale(norm);
    try {
      if (typeof window !== 'undefined' && typeof window.localStorage?.setItem === 'function') {
        window.localStorage.setItem(LOCALE_STORAGE_KEY, norm);
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === 'en' ? 'ne' : 'en');
  }, [locale, setLocale]);

  useEffect(() => {
    setApiLocale(locale);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
      document.title = translateForLocale(locale, 'app.documentTitle');
    }
  }, [locale]);

  const value = useMemo(
    () => ({
      locale,
      setLocale,
      toggleLocale,
      t: (key, vars) => translateForLocale(locale, key, vars),
      formatDate: (val) => apiFormatDate(val, locale),
      formatDateTime: (val) => apiFormatDateTime(val, locale),
      renderNotification: (notif) => renderNotificationForLocale(notif, locale),
    }),
    [locale, setLocale, toggleLocale]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
