-- Hospital A HMS Database Migration 003 (Additive): Emergency Profile Clinical Fields
-- Database: swasthya_hospital_a (owned exclusively by Hospital A Backend :4101)
-- Preserves all existing clinical tables, patients, and records.
-- Does NOT fabricate medical information for existing patients.

ALTER TABLE patient_master
  ADD COLUMN IF NOT EXISTS blood_type_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS blood_type_verification_status TEXT NOT NULL DEFAULT 'UNVERIFIED'
    CHECK (blood_type_verification_status IN ('LAB_VERIFIED', 'CLINICIAN_RECORDED', 'SELF_REPORTED', 'UNVERIFIED')),
  ADD COLUMN IF NOT EXISTS blood_type_source_ref TEXT,
  ADD COLUMN IF NOT EXISTS allergies_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS allergies_verification_status TEXT NOT NULL DEFAULT 'SELF_REPORTED'
    CHECK (allergies_verification_status IN ('LAB_VERIFIED', 'CLINICIAN_RECORDED', 'SELF_REPORTED', 'UNVERIFIED')),
  ADD COLUMN IF NOT EXISTS allergies_source_ref TEXT;

-- Mark pre-existing seeded blood types honestly as CLINICIAN_RECORDED (not LAB_VERIFIED)
-- and allergies_text as SELF_REPORTED where text says "reported", leaving dates NULL if unrecorded.
UPDATE patient_master
SET blood_type_verification_status = 'CLINICIAN_RECORDED',
    blood_type_source_ref = COALESCE(blood_type_source_ref, 'patient_master:' || local_patient_id || '#blood_type')
WHERE blood_type IS NOT NULL AND BTRIM(blood_type) <> '' AND blood_type_verification_status = 'UNVERIFIED';

UPDATE patient_master
SET allergies_source_ref = COALESCE(allergies_source_ref, 'patient_master:' || local_patient_id || '#allergies_text')
WHERE allergies_text IS NOT NULL AND BTRIM(allergies_text) <> '' AND allergies_source_ref IS NULL;

-- Support explicit critical condition marking on diagnosis_records
ALTER TABLE diagnosis_records
  ADD COLUMN IF NOT EXISTS is_critical BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'CLINICIAN_RECORDED'
    CHECK (verification_status IN ('LAB_VERIFIED', 'CLINICIAN_RECORDED', 'SELF_REPORTED', 'UNVERIFIED'));

-- Track medication verification/updated timestamps on prescriptions
ALTER TABLE prescriptions
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'CLINICIAN_RECORDED'
    CHECK (verification_status IN ('LAB_VERIFIED', 'CLINICIAN_RECORDED', 'SELF_REPORTED', 'UNVERIFIED'));

-- Previous major surgeries (Hospital A flat relational style)
CREATE TABLE IF NOT EXISTS surgical_procedures (
  procedure_id VARCHAR(32) PRIMARY KEY,
  local_patient_id VARCHAR(32) NOT NULL REFERENCES patient_master(local_patient_id) ON DELETE CASCADE,
  visit_id VARCHAR(32) REFERENCES visit_history(visit_id) ON DELETE SET NULL,
  procedure_code VARCHAR(32) NOT NULL,
  procedure_name TEXT NOT NULL,
  performed_date DATE NOT NULL,
  is_major BOOLEAN NOT NULL DEFAULT TRUE,
  outcome_summary TEXT,
  surgeon_name VARCHAR(128) NOT NULL,
  verification_status TEXT NOT NULL DEFAULT 'CLINICIAN_RECORDED'
    CHECK (verification_status IN ('LAB_VERIFIED', 'CLINICIAN_RECORDED', 'SELF_REPORTED', 'UNVERIFIED')),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ha_surg_patient ON surgical_procedures(local_patient_id, performed_date DESC);
