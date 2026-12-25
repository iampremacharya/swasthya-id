-- Swasthya ID Database Migration 003 (Additive): Emergency Access Module
-- Database: swasthya_id (owned exclusively by Swasthya ID Backend :4000)
-- Does NOT duplicate complete hospital clinical records.
-- Preserves all existing patient data, seeded demo accounts, and sharing/consent tables.

-- 1. Patient-controlled Emergency Access preference & Optional Emergency Contact
-- Default emergency_access_enabled is FALSE (explicit patient opt-in required).
ALTER TABLE patients
  ADD COLUMN IF NOT EXISTS emergency_access_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS emergency_access_updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS blood_group_verification_status TEXT NOT NULL DEFAULT 'SELF_REPORTED'
    CHECK (blood_group_verification_status IN ('SELF_REPORTED', 'UNVERIFIED')),
  ADD COLUMN IF NOT EXISTS emergency_contact_name TEXT,
  ADD COLUMN IF NOT EXISTS emergency_contact_relationship TEXT,
  ADD COLUMN IF NOT EXISTS emergency_contact_phone TEXT,
  ADD COLUMN IF NOT EXISTS emergency_contact_notify_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS emergency_contact_updated_at TIMESTAMPTZ;

-- 2. Provider healthcare role & explicit emergency-access authorization flag
ALTER TABLE providers
  ADD COLUMN IF NOT EXISTS clinical_role TEXT NOT NULL DEFAULT 'DOCTOR'
    CHECK (clinical_role IN ('DOCTOR', 'PHYSICIAN', 'SPECIALIST', 'NURSE', 'LAB_TECH', 'DIAGNOSTICIAN', 'ADMIN', 'OPERATIONS')),
  ADD COLUMN IF NOT EXISTS emergency_access_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS hms_identifier TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_providers_hospital_hms_id
  ON providers(hospital_id, LOWER(hms_identifier))
  WHERE hms_identifier IS NOT NULL;

-- Backfill HMS login identifiers for existing seeded demo doctors (idempotent)
UPDATE providers SET hms_identifier = 'dr.bhattarai', clinical_role = 'DOCTOR'
  WHERE provider_code = 'DR-A01' AND hms_identifier IS NULL;
UPDATE providers SET hms_identifier = 'dr.adhikari@kmch.demo', clinical_role = 'PHYSICIAN'
  WHERE provider_code = 'DR-B01' AND hms_identifier IS NULL;

-- 3. Emergency Access Requests (records BOTH granted and denied requests)
CREATE TABLE IF NOT EXISTS emergency_access_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID REFERENCES patients(id) ON DELETE SET NULL,
  requested_swasthya_id TEXT NOT NULL,
  provider_id UUID REFERENCES providers(id) ON DELETE RESTRICT,
  hospital_id UUID REFERENCES hospitals(id) ON DELETE RESTRICT,
  actor_channel TEXT NOT NULL CHECK (actor_channel IN ('PROVIDER_PORTAL', 'HOSPITAL_A_HMS', 'HOSPITAL_B_HMS')),
  actor_external_id TEXT,
  actor_name TEXT,
  actor_role TEXT NOT NULL,
  emergency_reason_code TEXT NOT NULL CHECK (
    emergency_reason_code IN (
      'UNCONSCIOUS_PATIENT',
      'LIFE_THREATENING_EMERGENCY',
      'ACUTE_TRAUMA',
      'CARDIAC_OR_RESPIRATORY_ARREST',
      'SEVERE_ALLERGIC_REACTION',
      'IMMEDIATE_SURGICAL_INTERVENTION',
      'OTHER_CRITICAL_EMERGENCY'
    )
  ),
  justification TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('GRANTED', 'DENIED')),
  denial_reason_code TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_emg_req_patient ON emergency_access_requests(patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_emg_req_provider ON emergency_access_requests(provider_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_emg_req_hospital ON emergency_access_requests(hospital_id, created_at DESC);

-- 4. Emergency Access Sessions (server-side 30-minute window, strictly per-doctor)
CREATE TABLE IF NOT EXISTS emergency_access_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL UNIQUE REFERENCES emergency_access_requests(id) ON DELETE RESTRICT,
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  provider_id UUID NOT NULL REFERENCES providers(id) ON DELETE RESTRICT,
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE RESTRICT,
  actor_channel TEXT NOT NULL CHECK (actor_channel IN ('PROVIDER_PORTAL', 'HOSPITAL_A_HMS', 'HOSPITAL_B_HMS')),
  actor_external_id TEXT,
  session_token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'EXPIRED', 'REVOKED')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  expired_recorded_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  revoked_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_emg_session_exact_30_min CHECK (expires_at = started_at + INTERVAL '30 minutes')
);

CREATE INDEX IF NOT EXISTS idx_emg_sess_patient ON emergency_access_sessions(patient_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_emg_sess_provider ON emergency_access_sessions(provider_id, status, expires_at DESC);
CREATE INDEX IF NOT EXISTS idx_emg_sess_active_exp ON emergency_access_sessions(expires_at) WHERE status = 'ACTIVE';

-- 5. Notification Delivery Tracking (non-sensitive previews ONLY)
CREATE TABLE IF NOT EXISTS notification_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  emergency_request_id UUID REFERENCES emergency_access_requests(id) ON DELETE RESTRICT,
  emergency_session_id UUID REFERENCES emergency_access_sessions(id) ON DELETE RESTRICT,
  patient_id UUID REFERENCES patients(id) ON DELETE SET NULL,
  recipient_type TEXT NOT NULL CHECK (recipient_type IN ('PATIENT', 'EMERGENCY_CONTACT')),
  channel TEXT NOT NULL CHECK (channel IN ('IN_APP', 'MOCK_SMS', 'SMS_GATEWAY')),
  destination_masked TEXT,
  message_preview TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('DELIVERED', 'SIMULATED', 'SKIPPED_NO_PERMISSION', 'SKIPPED_NO_CONTACT', 'FAILED')),
  failure_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notif_deliv_session ON notification_deliveries(emergency_session_id);
CREATE INDEX IF NOT EXISTS idx_notif_deliv_patient ON notification_deliveries(patient_id, created_at DESC);

-- 6. Extend existing audit_logs with emergency references (reuse existing audit table)
ALTER TABLE audit_logs
  ADD COLUMN IF NOT EXISTS emergency_request_id UUID REFERENCES emergency_access_requests(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS emergency_session_id UUID REFERENCES emergency_access_sessions(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS idx_audit_emg_req ON audit_logs(emergency_request_id) WHERE emergency_request_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_audit_emg_sess ON audit_logs(emergency_session_id) WHERE emergency_session_id IS NOT NULL;

-- Protect emergency audit records from UPDATE or DELETE (append-only immutability)
CREATE OR REPLACE FUNCTION prevent_emergency_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
  IF (OLD.emergency_request_id IS NOT NULL OR OLD.emergency_session_id IS NOT NULL OR OLD.action LIKE 'EMERGENCY_%') THEN
    RAISE EXCEPTION 'Emergency access audit logs are append-only and cannot be modified or deleted.';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prevent_emergency_audit_mutation ON audit_logs;
CREATE TRIGGER trg_prevent_emergency_audit_mutation
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION prevent_emergency_audit_mutation();

-- 7. Safely widen notifications.type CHECK constraint for emergency access notifications
DO $$
DECLARE
  con_name text;
BEGIN
  SELECT c.conname INTO con_name
  FROM pg_constraint c
  JOIN pg_class t ON t.oid = c.conrelid
  WHERE t.relname = 'notifications'
    AND c.contype = 'c'
    AND pg_get_constraintdef(c.oid) LIKE '%ACCESS_REQUEST%';
  IF con_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE notifications DROP CONSTRAINT %I', con_name);
  END IF;
END $$;

ALTER TABLE notifications
  ADD CONSTRAINT notifications_type_check CHECK (
    type IN (
      'ACCESS_REQUEST',
      'QR_CLAIMED',
      'OTP_SENT',
      'CONSENT_APPROVED',
      'CONSENT_REJECTED',
      'CONSENT_REVOKED',
      'LINK_REQUEST',
      'LINK_VERIFIED',
      'LINK_REJECTED',
      'EMERGENCY_ACCESS_GRANTED',
      'EMERGENCY_ACCESS_EXPIRED'
    )
  );
