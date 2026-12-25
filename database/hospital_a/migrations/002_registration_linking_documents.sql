-- Hospital A HMS Database Migration 002 (Additive)
-- Adds optional demographics, Swasthya ID link status tracking, and local medical document metadata.
-- Does NOT store actual file binaries in PostgreSQL (stored in Hospital A local storage directory).

ALTER TABLE patient_master
  ADD COLUMN IF NOT EXISTS address_line TEXT,
  ADD COLUMN IF NOT EXISTS emergency_contact TEXT,
  ADD COLUMN IF NOT EXISTS linked_swasthya_id VARCHAR(32),
  ADD COLUMN IF NOT EXISTS swasthya_link_status VARCHAR(24) NOT NULL DEFAULT 'UNLINKED'
    CHECK (swasthya_link_status IN ('UNLINKED', 'PENDING', 'VERIFIED', 'REJECTED', 'FAILED')),
  ADD COLUMN IF NOT EXISTS link_request_id TEXT,
  ADD COLUMN IF NOT EXISTS linked_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS medical_documents (
  doc_id VARCHAR(32) PRIMARY KEY,
  local_patient_id VARCHAR(32) NOT NULL REFERENCES patient_master(local_patient_id) ON DELETE CASCADE,
  visit_id VARCHAR(32) REFERENCES visit_history(visit_id) ON DELETE SET NULL,
  doc_title TEXT NOT NULL,
  doc_category VARCHAR(40) NOT NULL CHECK (
    doc_category IN (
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
  description TEXT,
  original_filename TEXT NOT NULL,
  storage_key TEXT NOT NULL UNIQUE,
  storage_backend VARCHAR(24) NOT NULL DEFAULT 'local_fs',
  mime_type VARCHAR(64) NOT NULL,
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0),
  sha256_checksum VARCHAR(64) NOT NULL,
  uploaded_by VARCHAR(128) NOT NULL,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  status VARCHAR(24) NOT NULL DEFAULT 'current',
  is_synthetic BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_ha_docs_patient ON medical_documents(local_patient_id, uploaded_at DESC);
CREATE INDEX IF NOT EXISTS idx_ha_docs_visit ON medical_documents(visit_id);
