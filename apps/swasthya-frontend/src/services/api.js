const BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

let activeLocale = 'en';

export function setApiLocale(locale) {
  activeLocale = locale === 'ne' ? 'ne' : 'en';
}

export function getApiLocale() {
  return activeLocale;
}

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function api(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-Swasthya-Lang': activeLocale,
      ...(options.headers || {}),
    },
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const code = payload?.error?.code || `HTTP_${res.status}`;
    const message = payload?.error?.message || `Request failed with status ${res.status}.`;
    throw new ApiError(res.status, code, message);
  }
  return payload?.data;
}

export const SOURCE_META = {
  swasthya_id: { label: 'Swasthya ID Wallet', short: 'Swasthya DB', badgeClass: 'sw-badge-plum' },
  'hospital-a': { label: 'Dhading Valley General Hospital', short: 'Hospital A', badgeClass: 'sw-badge-mint' },
  'hospital-b': { label: 'Kathmandu Metro Care Hospital', short: 'Hospital B', badgeClass: 'sw-badge-warn' },
};

export const CATEGORY_OPTIONS = [
  { code: 'ENCOUNTER', label: 'Encounters & Visits', fhir: 'Encounter' },
  { code: 'DIAGNOSIS', label: 'Diagnoses & Conditions', fhir: 'Condition' },
  { code: 'LAB_REPORT', label: 'Lab Reports & Vitals', fhir: 'Observation' },
  { code: 'DIAGNOSTIC_REPORT', label: 'Diagnostic & Imaging Reports', fhir: 'DiagnosticReport' },
  { code: 'PRESCRIPTION', label: 'Prescriptions & Medications', fhir: 'MedicationRequest' },
  { code: 'DOCUMENT', label: 'Uploaded Documents & Images', fhir: 'DocumentReference' },
];

export const CATEGORY_LABEL = Object.fromEntries(CATEGORY_OPTIONS.map((c) => [c.code, c.label]));

export const DURATION_OPTIONS = [
  { minutes: 15, label: '15 minutes' },
  { minutes: 30, label: '30 minutes' },
  { minutes: 60, label: '1 hour' },
  { minutes: 240, label: '4 hours' },
  { minutes: 1440, label: '24 hours' },
];

export function statusBadgeClass(status) {
  switch (status) {
    case 'AUTHORIZED':
    case 'APPROVED':
    case 'ALLOWED':
    case 'OK':
      return 'sw-badge-mint';
    case 'PENDING_SCAN':
    case 'PENDING_CONSENT':
    case 'OTP_VERIFIED':
    case 'PARTIAL':
      return 'sw-badge-warn';
    case 'REJECTED':
    case 'REVOKED':
    case 'DENIED':
    case 'UNAVAILABLE':
      return 'sw-badge-danger';
    default:
      return 'sw-badge-neutral';
  }
}

export function formatDateTime(val, locale = activeLocale) {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.valueOf())) return String(val);
  return d.toLocaleString(locale === 'ne' ? 'ne-NP' : undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function formatDate(val, locale = activeLocale) {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.valueOf())) return String(val).slice(0, 10);
  return d.toLocaleDateString(locale === 'ne' ? 'ne-NP' : undefined, { dateStyle: 'medium' });
}
