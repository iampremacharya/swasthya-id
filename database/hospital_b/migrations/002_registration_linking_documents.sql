-- Hospital B HMS Database Migration 002 (Additive)
-- Preserves Hospital B's distinct event/JSONB/UUID registry conventions.
-- Does NOT store actual file binaries in PostgreSQL (stored in Hospital B local storage directory).

ALTER TABLE person_registry
  ADD COLUMN IF NOT EXISTS postal_address TEXT,
  ADD COLUMN IF NOT EXISTS emergency_contact TEXT,
  ADD COLUMN IF NOT EXISTS swasthya_link_ref VARCHAR(32),
  ADD COLUMN IF NOT EXISTS identity_link_state TEXT NOT NULL DEFAULT 'UNLINKED'
    CHECK (identity_link_state IN ('UNLINKED', 'PENDING', 'VERIFIED', 'REJECTED', 'FAILED')),
  ADD COLUMN IF NOT EXISTS pending_link_uuid UUID,
  ADD COLUMN IF NOT EXISTS identity_linked_ts TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS clinical_attachments (
  attachment_uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attachment_ref VARCHAR(32) NOT NULL UNIQUE,
  person_code VARCHAR(32) NOT NULL REFERENCES person_registry(person_code) ON DELETE CASCADE,
  encounter_ref VARCHAR(32) REFERENCES encounters(encounter_ref) ON DELETE SET NULL,
  title TEXT NOT NULL,
  category_code TEXT NOT NULL CHECK (
    category_code IN (
      'BLOOD_TEST',
      'RADIOLOGY_REPORT',
      'XRAY_IMAGE',
      'PRESCRIPTION',
      'DISCHARGE_SUMMARY',
      'CONSULTATION_REPORT',
      'DIAGNOSTIC_IMAGE',
      'OTHER'
    )
  ),
  summary_note TEXT,
  display_filename TEXT NOT NULL,
  object_key TEXT NOT NULL UNIQUE,
  storage_driver TEXT NOT NULL DEFAULT 'local_fs',
  content_type TEXT NOT NULL,
  byte_length BIGINT NOT NULL CHECK (byte_length > 0),
  digest_sha256 TEXT NOT NULL,
  authored_by TEXT NOT NULL,
  created_ts TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  doc_status TEXT NOT NULL DEFAULT 'current',
  synthetic_flag BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_hb_att_person ON clinical_attachments(person_code, created_ts DESC);
CREATE INDEX IF NOT EXISTS idx_hb_att_enc ON clinical_attachments(encounter_ref);
