export const SUPPORTED_LOCALES = ['en', 'ne'];
export const DEFAULT_LOCALE = 'en';

export function normalizeLocale(value) {
  if (!value || typeof value !== 'string') return DEFAULT_LOCALE;
  const cleaned = value.trim().toLowerCase();
  if (cleaned === 'ne' || cleaned.startsWith('ne-') || cleaned.startsWith('ne_')) {
    return 'ne';
  }
  return DEFAULT_LOCALE;
}

export function isExplicitSupportedLocale(value) {
  if (!value || typeof value !== 'string') return false;
  const cleaned = value.trim().toLowerCase();
  return (
    cleaned === 'en' ||
    cleaned.startsWith('en-') ||
    cleaned === 'ne' ||
    cleaned.startsWith('ne-') ||
    cleaned === 'ne_'
  );
}

export function parseAcceptLanguage(header) {
  if (!header || typeof header !== 'string') return null;
  const parts = header.split(',').map((item) => item.trim().split(';')[0].trim().toLowerCase());
  for (const tag of parts) {
    if (tag === 'ne' || tag.startsWith('ne-')) return 'ne';
    if (tag === 'en' || tag.startsWith('en-')) return 'en';
  }
  return null;
}

export function resolveRequestLocale(req) {
  if (!req) return DEFAULT_LOCALE;
  if (isExplicitSupportedLocale(req.query?.lang)) {
    return normalizeLocale(req.query.lang);
  }
  const headerLang = typeof req.get === 'function' ? req.get('X-Swasthya-Lang') : req.headers?.['x-swasthya-lang'];
  if (isExplicitSupportedLocale(headerLang)) {
    return normalizeLocale(headerLang);
  }
  const acceptHeader = typeof req.get === 'function' ? req.get('Accept-Language') : req.headers?.['accept-language'];
  const acceptLang = parseAcceptLanguage(acceptHeader);
  if (acceptLang) return acceptLang;
  return DEFAULT_LOCALE;
}
