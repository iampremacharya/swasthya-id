-- Swasthya ID Database Migration 001: Core platform schema
-- Database: swasthya_id (owned exclusively by Swasthya ID Backend :4000)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 1. Users & Authentication
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('PATIENT', 'PROVIDER', 'ADMIN')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- Server-side opaque session tokens (SHA-256 hash stored, raw token ONLY in HttpOnly cookie)
CREATE TABLE IF NOT EXISTS auth_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires ON auth_sessions(expires_at);

-- 2. Participating Hospital Registry
CREATE TABLE IF NOT EXISTS hospitals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  district TEXT,
  integration_mode TEXT NOT NULL DEFAULT 'SIMULATED_FHIR_HTTP',
  fhir_base_url TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Patient Profiles (public identifier: swasthya_id)
CREATE TABLE IF NOT EXISTS patients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  swasthya_id TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  date_of_birth DATE NOT NULL,
  gender TEXT NOT NULL CHECK (gender IN ('FEMALE', 'MALE', 'OTHER', 'PREFER_NOT_TO_SAY')),
  phone TEXT NOT NULL,
  address TEXT,
  blood_group TEXT,
  emergency_contact TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_patients_swasthya_id ON patients(swasthya_id);

-- 4. Provider Profiles
CREATE TABLE IF NOT EXISTS providers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE RESTRICT,
  provider_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  specialty TEXT NOT NULL,
  license_number TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_providers_hospital ON providers(hospital_id);

-- 5. Explicit Patient-to-Hospital Identity Mappings (never match by name alone)
CREATE TABLE IF NOT EXISTS patient_hospital_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
  external_patient_id TEXT NOT NULL,
  mapping_status TEXT NOT NULL DEFAULT 'VERIFIED' CHECK (mapping_status IN ('VERIFIED', 'PENDING', 'REVOKED')),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_hospital_external_patient UNIQUE (hospital_id, external_patient_id),
  CONSTRAINT uq_patient_hospital UNIQUE (patient_id, hospital_id)
);

CREATE INDEX IF NOT EXISTS idx_mappings_patient ON patient_hospital_mappings(patient_id);

-- 6. Platform-originated Records (owned by Swasthya ID database)
CREATE TABLE IF NOT EXISTS platform_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  local_record_id TEXT NOT NULL UNIQUE,
  resource_type TEXT NOT NULL CHECK (resource_type IN ('Encounter', 'Condition', 'Observation', 'DiagnosticReport', 'MedicationRequest')),
  category TEXT NOT NULL CHECK (category IN ('ENCOUNTER', 'DIAGNOSIS', 'LAB_REPORT', 'DIAGNOSTIC_REPORT', 'PRESCRIPTION')),
  code TEXT NOT NULL,
  code_system TEXT NOT NULL DEFAULT 'urn:swasthya:synthetic-demo',
  display TEXT NOT NULL,
  effective_date TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'final',
  value TEXT,
  unit TEXT,
  summary TEXT,
  performer TEXT,
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_platform_records_patient_date ON platform_records(patient_id, effective_date DESC);

-- 7. Unified Sharing Sessions (supports BOTH Flow A: PATIENT_QR and Flow B: PROVIDER_REQUEST)
CREATE TABLE IF NOT EXISTS share_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  initiation_type TEXT NOT NULL CHECK (initiation_type IN ('PATIENT_QR', 'PROVIDER_REQUEST')),
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  provider_id UUID REFERENCES providers(id) ON DELETE RESTRICT,
  hospital_id UUID REFERENCES hospitals(id) ON DELETE RESTRICT,
  qr_token_hash TEXT UNIQUE,
  qr_expires_at TIMESTAMPTZ,
  status TEXT NOT NULL CHECK (status IN ('PENDING_SCAN', 'PENDING_CONSENT', 'OTP_VERIFIED', 'AUTHORIZED', 'REJECTED', 'EXPIRED', 'REVOKED')),
  requested_sources JSONB NOT NULL,
  requested_categories JSONB NOT NULL,
  date_from DATE,
  date_to DATE,
  requested_duration_minutes INTEGER NOT NULL CHECK (requested_duration_minutes > 0 AND requested_duration_minutes <= 10080),
  purpose TEXT NOT NULL,
  access_starts_at TIMESTAMPTZ,
  access_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_share_sessions_patient ON share_sessions(patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_share_sessions_provider ON share_sessions(provider_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_share_sessions_status ON share_sessions(status);

-- 8. OTP Verification Metadata (HMAC hash + random salt; NEVER plaintext OTP)
CREATE TABLE IF NOT EXISTS otp_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES share_sessions(id) ON DELETE CASCADE,
  otp_hash TEXT NOT NULL,
  otp_salt TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('MOCK_SMS', 'MOCK_EMAIL', 'IN_APP_DEMO')),
  destination_masked TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  verified_at TIMESTAMPTZ,
  consumed_at TIMESTAMPTZ,
  invalidated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otp_session ON otp_verifications(session_id, created_at DESC);

-- 9. Explicit Patient Consent Decisions
CREATE TABLE IF NOT EXISTS consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL UNIQUE REFERENCES share_sessions(id) ON DELETE CASCADE,
  patient_id UUID NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  provider_id UUID NOT NULL REFERENCES providers(id) ON DELETE RESTRICT,
  hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE RESTRICT,
  approved_sources JSONB NOT NULL DEFAULT '[]'::jsonb,
  approved_categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  date_from DATE,
  date_to DATE,
  decision TEXT NOT NULL CHECK (decision IN ('APPROVED', 'REJECTED', 'REVOKED')),
  decision_reason TEXT,
  decided_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  access_starts_at TIMESTAMPTZ,
  access_expires_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  revoked_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_consents_patient ON consents(patient_id, decided_at DESC);
CREATE INDEX IF NOT EXISTS idx_consents_provider ON consents(provider_id, decided_at DESC);

-- 10. In-App Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  patient_id UUID REFERENCES patients(id) ON DELETE CASCADE,
  session_id UUID REFERENCES share_sessions(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('ACCESS_REQUEST', 'QR_CLAIMED', 'OTP_SENT', 'CONSENT_APPROVED', 'CONSENT_REJECTED', 'CONSENT_REVOKED')),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at DESC);

-- 11. Audit Logs (safe metadata only — NEVER secrets, OTPs, raw tokens, or clinical payloads)
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_role TEXT NOT NULL,
  patient_id UUID REFERENCES patients(id) ON DELETE SET NULL,
  provider_id UUID REFERENCES providers(id) ON DELETE SET NULL,
  hospital_id UUID REFERENCES hospitals(id) ON DELETE SET NULL,
  session_id UUID REFERENCES share_sessions(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  source_code TEXT,
  resource_categories JSONB,
  decision TEXT NOT NULL CHECK (decision IN ('ALLOWED', 'DENIED', 'INFO', 'PARTIAL')),
  reason_code TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_patient ON audit_logs(patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_provider ON audit_logs(provider_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_session ON audit_logs(session_id, created_at DESC);
