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

export const EMERGENCY_SESSION_MINUTES = 30;

export const ALLOWED_EMERGENCY_ROLES = ['DOCTOR', 'PHYSICIAN', 'SPECIALIST'];

export const EMERGENCY_CATEGORIES = [
  'BLOOD_GROUP',
  'ALLERGIES',
  'CURRENT_MEDICATIONS',
  'PREVIOUS_MAJOR_SURGERIES',
  'CRITICAL_MEDICAL_CONDITIONS',
];

export const EMERGENCY_CATEGORY_LABELS = {
  BLOOD_GROUP: 'Blood Group',
  ALLERGIES: 'Known Allergies',
  CURRENT_MEDICATIONS: 'Current Medications',
  PREVIOUS_MAJOR_SURGERIES: 'Previous Major Surgeries',
  CRITICAL_MEDICAL_CONDITIONS: 'Critical Medical Conditions',
};

export const EMERGENCY_REASONS = [
  { code: 'UNCONSCIOUS_PATIENT', label: 'Unconscious or unresponsive patient' },
  { code: 'LIFE_THREATENING_EMERGENCY', label: 'Life-threatening medical emergency' },
  { code: 'ACUTE_TRAUMA', label: 'Acute trauma or major injury' },
  { code: 'CARDIAC_OR_RESPIRATORY_ARREST', label: 'Cardiac or respiratory arrest' },
  { code: 'SEVERE_ALLERGIC_REACTION', label: 'Severe allergic reaction / anaphylaxis' },
  { code: 'IMMEDIATE_SURGICAL_INTERVENTION', label: 'Immediate surgical intervention' },
  { code: 'OTHER_CRITICAL_EMERGENCY', label: 'Other critical emergency (specify below)' },
];

export const EMERGENCY_REASON_CODES = EMERGENCY_REASONS.map((r) => r.code);

export const VERIFICATION_RANK = {
  LAB_VERIFIED: 4,
  CLINICIAN_RECORDED: 3,
  SELF_REPORTED: 2,
  UNVERIFIED: 1,
};
