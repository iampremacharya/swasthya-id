-- Hospital B HMS Database Migration 003 (Additive): Emergency Profile Clinical Fields
-- Database: swasthya_hospital_b (owned exclusively by Hospital B Backend :4102)
-- Preserves Hospital B's distinct event/JSONB/UUID registry conventions.
-- Does NOT fabricate medical information for existing persons.

ALTER TABLE person_registry
  ADD COLUMN IF NOT EXISTS abo_updated_ts TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS abo_verification_state TEXT NOT NULL DEFAULT 'UNVERIFIED'
    CHECK (abo_verification_state IN ('LAB_VERIFIED', 'CLINICIAN_RECORDED', 'SELF_REPORTED', 'UNVERIFIED')),
  ADD COLUMN IF NOT EXISTS abo_source_ref TEXT,
  ADD COLUMN IF NOT EXISTS allergy_entries JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS allergies_updated_ts TIMESTAMPTZ;

-- Mark pre-existing seeded abo_group honestly as CLINICIAN_RECORDED (not LAB_VERIFIED)
UPDATE person_registry
SET abo_verification_state = 'CLINICIAN_RECORDED',
    abo_source_ref = COALESCE(abo_source_ref, 'person_registry:' || person_code || '#abo_group')
WHERE abo_group IS NOT NULL AND BTRIM(abo_group) <> '' AND abo_verification_state = 'UNVERIFIED';

-- Support explicit critical condition marking on conditions
ALTER TABLE conditions
  ADD COLUMN IF NOT EXISTS criticality_level TEXT NOT NULL DEFAULT 'NON_CRITICAL'
    CHECK (criticality_level IN ('CRITICAL', 'NON_CRITICAL')),
  ADD COLUMN IF NOT EXISTS updated_ts TIMESTAMPTZ;

-- Track medication verification/updated timestamps on medication_orders
ALTER TABLE medication_orders
  ADD COLUMN IF NOT EXISTS updated_ts TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS verification_state TEXT NOT NULL DEFAULT 'CLINICIAN_RECORDED'
    CHECK (verification_state IN ('LAB_VERIFIED', 'CLINICIAN_RECORDED', 'SELF_REPORTED', 'UNVERIFIED'));

-- Previous major surgeries (Hospital B event/UUID style)
CREATE TABLE IF NOT EXISTS surgical_events (
  surgery_uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  surgery_ref VARCHAR(32) NOT NULL UNIQUE,
  person_code VARCHAR(32) NOT NULL REFERENCES person_registry(person_code) ON DELETE CASCADE,
  encounter_ref VARCHAR(32) REFERENCES encounters(encounter_ref) ON DELETE SET NULL,
  procedure_code TEXT NOT NULL,
  procedure_title TEXT NOT NULL,
  performed_ts TIMESTAMPTZ NOT NULL,
  major_flag BOOLEAN NOT NULL DEFAULT TRUE,
  outcome_note TEXT,
  lead_surgeon TEXT NOT NULL,
  verification_state TEXT NOT NULL DEFAULT 'CLINICIAN_RECORDED'
    CHECK (verification_state IN ('LAB_VERIFIED', 'CLINICIAN_RECORDED', 'SELF_REPORTED', 'UNVERIFIED')),
  recorded_ts TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hb_surg_person ON surgical_events(person_code, performed_ts DESC);
