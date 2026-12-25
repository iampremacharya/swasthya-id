-- Swasthya ID Database Migration 002 (Additive)
-- Adds patient-to-hospital identity linking requests (separate from clinical record consent!)
-- Does NOT replicate complete hospital clinical records or file binaries into swasthya_id.

CREATE TABLE IF NOT EXISTS hospital_link_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  external_patient_id TEXT NOT NULL,
  external_patient_label TEXT,
  initiated_by_staff TEXT,
  status TEXT NOT NULL CHECK (status IN ('PENDING_VERIFICATION', 'VERIFIED', 'REJECTED', 'EXPIRED', 'CANCELLED')),
  otp_hash TEXT NOT NULL,
  otp_salt TEXT NOT NULL,
  destination_masked TEXT NOT NULL,
  otp_expires_at TIMESTAMPTZ NOT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  expires_at TIMESTAMPTZ NOT NULL,
  verified_at TIMESTAMPTZ,
  decided_at TIMESTAMPTZ,
  decision_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_link_req_patient ON hospital_link_requests(patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_link_req_hosp_ext ON hospital_link_requests(hospital_id, external_patient_id);

ALTER TABLE patient_hospital_mappings
  ADD COLUMN IF NOT EXISTS link_request_id UUID REFERENCES hospital_link_requests(id) ON DELETE SET NULL;

-- Safely widen notifications.type check constraint to support identity-linking notifications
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
      'LINK_REJECTED'
    )
  );
