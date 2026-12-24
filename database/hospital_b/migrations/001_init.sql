-- Hospital B HMS Database Migration 001
-- Database: swasthya_hospital_b (owned exclusively by Hospital B Backend :4102)
-- Organization: Kathmandu Metro Care Hospital (distinct event/JSONB/UUID HMS schema style)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS clinician_accounts (
  account_uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  pass_hash TEXT NOT NULL,
  display_name TEXT NOT NULL,
  clinician_role TEXT NOT NULL CHECK (clinician_role IN ('PHYSICIAN', 'SPECIALIST', 'DIAGNOSTICIAN', 'OPERATIONS')),
  unit_code TEXT NOT NULL,
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_ts TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS clinician_tokens (
  token_digest TEXT PRIMARY KEY,
  account_uuid UUID NOT NULL REFERENCES clinician_accounts(account_uuid) ON DELETE CASCADE,
  valid_until TIMESTAMPTZ NOT NULL,
  issued_ts TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS person_registry (
  person_code VARCHAR(32) PRIMARY KEY,
  given_name TEXT NOT NULL,
  family_name TEXT NOT NULL,
  birth_date DATE NOT NULL,
  gender_code TEXT NOT NULL CHECK (gender_code IN ('female', 'male', 'other', 'unknown')),
  contact_mobile TEXT,
  city_area TEXT,
  abo_group TEXT,
  risk_flags JSONB NOT NULL DEFAULT '[]'::jsonb,
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS encounters (
  encounter_uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  encounter_ref VARCHAR(32) NOT NULL UNIQUE,
  person_code VARCHAR(32) NOT NULL REFERENCES person_registry(person_code) ON DELETE CASCADE,
  occurred_start TIMESTAMPTZ NOT NULL,
  occurred_end TIMESTAMPTZ,
  care_class TEXT NOT NULL CHECK (care_class IN ('ambulatory', 'emergency', 'inpatient', 'telehealth')),
  service_unit TEXT NOT NULL,
  lead_clinician TEXT NOT NULL,
  reason_summary TEXT NOT NULL,
  outcome_status TEXT NOT NULL DEFAULT 'finished',
  facility_branch TEXT NOT NULL DEFAULT 'Kathmandu Central'
);

CREATE INDEX IF NOT EXISTS idx_hb_enc_person ON encounters(person_code, occurred_start DESC);

CREATE TABLE IF NOT EXISTS conditions (
  condition_uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  condition_ref VARCHAR(32) NOT NULL UNIQUE,
  person_code VARCHAR(32) NOT NULL REFERENCES person_registry(person_code) ON DELETE CASCADE,
  encounter_ref VARCHAR(32) REFERENCES encounters(encounter_ref) ON DELETE SET NULL,
  icd_synthetic_code TEXT NOT NULL,
  label TEXT NOT NULL,
  verification_state TEXT NOT NULL DEFAULT 'confirmed',
  lifecycle_state TEXT NOT NULL CHECK (lifecycle_state IN ('active', 'recurrence', 'resolved')),
  onset_date DATE NOT NULL,
  clinician_note TEXT,
  authored_by TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_hb_cond_person ON conditions(person_code, onset_date DESC);

CREATE TABLE IF NOT EXISTS test_results (
  result_uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  result_ref VARCHAR(32) NOT NULL UNIQUE,
  person_code VARCHAR(32) NOT NULL REFERENCES person_registry(person_code) ON DELETE CASCADE,
  encounter_ref VARCHAR(32) REFERENCES encounters(encounter_ref) ON DELETE SET NULL,
  panel_code TEXT NOT NULL,
  analyte_name TEXT NOT NULL,
  measurement JSONB NOT NULL,
  interpretation TEXT NOT NULL DEFAULT 'normal',
  sampled_ts TIMESTAMPTZ NOT NULL,
  lab_unit TEXT NOT NULL,
  final_status TEXT NOT NULL DEFAULT 'final'
);

CREATE INDEX IF NOT EXISTS idx_hb_res_person ON test_results(person_code, sampled_ts DESC);

CREATE TABLE IF NOT EXISTS diagnostic_studies (
  study_uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  study_ref VARCHAR(32) NOT NULL UNIQUE,
  person_code VARCHAR(32) NOT NULL REFERENCES person_registry(person_code) ON DELETE CASCADE,
  encounter_ref VARCHAR(32) REFERENCES encounters(encounter_ref) ON DELETE SET NULL,
  category_code TEXT NOT NULL,
  study_name TEXT NOT NULL,
  conclusion TEXT NOT NULL,
  narrative TEXT NOT NULL,
  issued_ts TIMESTAMPTZ NOT NULL,
  reporting_doctor TEXT NOT NULL,
  study_status TEXT NOT NULL DEFAULT 'final'
);

CREATE INDEX IF NOT EXISTS idx_hb_study_person ON diagnostic_studies(person_code, issued_ts DESC);

CREATE TABLE IF NOT EXISTS medication_orders (
  order_uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_ref VARCHAR(32) NOT NULL UNIQUE,
  person_code VARCHAR(32) NOT NULL REFERENCES person_registry(person_code) ON DELETE CASCADE,
  encounter_ref VARCHAR(32) REFERENCES encounters(encounter_ref) ON DELETE SET NULL,
  med_code TEXT NOT NULL,
  medication_label TEXT NOT NULL,
  sig_text TEXT NOT NULL,
  dose_value TEXT NOT NULL,
  dose_unit TEXT NOT NULL,
  schedule_code TEXT NOT NULL,
  course_days INTEGER NOT NULL,
  ordered_ts TIMESTAMPTZ NOT NULL,
  ordering_physician TEXT NOT NULL,
  order_state TEXT NOT NULL DEFAULT 'active'
);

CREATE INDEX IF NOT EXISTS idx_hb_med_person ON medication_orders(person_code, ordered_ts DESC);
