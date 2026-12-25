export const VALID_SOURCES = ['swasthya_id', 'hospital-a', 'hospital-b'];

export const SOURCE_LABELS = {
  swasthya_id: 'Swasthya ID Health Wallet',
  'hospital-a': 'Dhading Valley General Hospital',
  'hospital-b': 'Kathmandu Metro Care Hospital',
};

export const VALID_CATEGORIES = [
  'ENCOUNTER',
  'DIAGNOSIS',
  'LAB_REPORT',
  'DIAGNOSTIC_REPORT',
  'PRESCRIPTION',
  'DOCUMENT',
];

export const CATEGORY_LABELS = {
  ENCOUNTER: 'Encounters & Visits',
  DIAGNOSIS: 'Diagnoses & Conditions',
  LAB_REPORT: 'Lab Reports & Vitals',
  DIAGNOSTIC_REPORT: 'Diagnostic & Imaging Reports',
  PRESCRIPTION: 'Prescriptions & Medications',
  DOCUMENT: 'Uploaded Documents & Images',
};

export const SESSION_STATUS = {
  PENDING_SCAN: 'PENDING_SCAN',
  PENDING_CONSENT: 'PENDING_CONSENT',
  OTP_VERIFIED: 'OTP_VERIFIED',
  AUTHORIZED: 'AUTHORIZED',
  REJECTED: 'REJECTED',
  EXPIRED: 'EXPIRED',
  REVOKED: 'REVOKED',
};

export const INITIATION_TYPE = {
  PATIENT_QR: 'PATIENT_QR',
  PROVIDER_REQUEST: 'PROVIDER_REQUEST',
};

export const ALLOWED_DURATION_MINUTES = [15, 30, 60, 240, 1440, 10080];
