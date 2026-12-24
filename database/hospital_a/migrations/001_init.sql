-- Hospital A HMS Database Migration 001
-- Database: swasthya_hospital_a (owned exclusively by Hospital A Backend :4101)
-- Organization: Dhading Valley General Hospital (traditional flat relational HMS style)

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_users (
  staff_id SERIAL PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('DOCTOR', 'NURSE', 'LAB_TECH', 'ADMIN')),
  department TEXT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_sessions (
  session_token_hash TEXT PRIMARY KEY,
  staff_id INTEGER NOT NULL REFERENCES staff_users(staff_id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS patient_master (
  local_patient_id VARCHAR(32) PRIMARY KEY,
  full_name TEXT NOT NULL,
  dob DATE NOT NULL,
  sex VARCHAR(16) NOT NULL CHECK (sex IN ('M', 'F', 'O')),
  phone_number VARCHAR(32),
  district VARCHAR(64),
  municipality VARCHAR(128),
  blood_type VARCHAR(8),
  allergies_text TEXT,
  registered_on DATE NOT NULL DEFAULT CURRENT_DATE
);

CREATE TABLE IF NOT EXISTS visit_history (
  visit_id VARCHAR(32) PRIMARY KEY,
  local_patient_id VARCHAR(32) NOT NULL REFERENCES patient_master(local_patient_id) ON DELETE CASCADE,
  visit_date TIMESTAMPTZ NOT NULL,
  dept_name VARCHAR(64) NOT NULL,
  attending_doctor VARCHAR(128) NOT NULL,
  visit_type VARCHAR(32) NOT NULL CHECK (visit_type IN ('OPD', 'EMERGENCY', 'IPD', 'FOLLOW_UP')),
  chief_complaint TEXT NOT NULL,
  clinical_notes TEXT,
  discharge_status VARCHAR(32) NOT NULL DEFAULT 'COMPLETED'
);

CREATE INDEX IF NOT EXISTS idx_ha_visits_patient ON visit_history(local_patient_id, visit_date DESC);

CREATE TABLE IF NOT EXISTS diagnosis_records (
  diag_id VARCHAR(32) PRIMARY KEY,
  local_patient_id VARCHAR(32) NOT NULL REFERENCES patient_master(local_patient_id) ON DELETE CASCADE,
  visit_id VARCHAR(32) REFERENCES visit_history(visit_id) ON DELETE SET NULL,
  diagnosis_code VARCHAR(32) NOT NULL,
  diagnosis_title TEXT NOT NULL,
  severity VARCHAR(24) NOT NULL DEFAULT 'MODERATE',
  clinical_status VARCHAR(24) NOT NULL CHECK (clinical_status IN ('active', 'resolved', 'remission')),
  diagnosed_date DATE NOT NULL,
  notes TEXT,
  recorded_by VARCHAR(128) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ha_diag_patient ON diagnosis_records(local_patient_id, diagnosed_date DESC);

CREATE TABLE IF NOT EXISTS lab_reports (
  lab_id VARCHAR(32) PRIMARY KEY,
  local_patient_id VARCHAR(32) NOT NULL REFERENCES patient_master(local_patient_id) ON DELETE CASCADE,
  visit_id VARCHAR(32) REFERENCES visit_history(visit_id) ON DELETE SET NULL,
  test_code VARCHAR(32) NOT NULL,
  test_name TEXT NOT NULL,
  result_numeric NUMERIC(10, 2),
  result_text VARCHAR(64),
  result_unit VARCHAR(32),
  reference_range VARCHAR(64),
  abnormal_flag VARCHAR(16) NOT NULL DEFAULT 'NORMAL',
  collected_at TIMESTAMPTZ NOT NULL,
  verified_by VARCHAR(128) NOT NULL,
  report_status VARCHAR(24) NOT NULL DEFAULT 'final'
);

CREATE INDEX IF NOT EXISTS idx_ha_lab_patient ON lab_reports(local_patient_id, collected_at DESC);

CREATE TABLE IF NOT EXISTS imaging_diagnostics (
  report_id VARCHAR(32) PRIMARY KEY,
  local_patient_id VARCHAR(32) NOT NULL REFERENCES patient_master(local_patient_id) ON DELETE CASCADE,
  visit_id VARCHAR(32) REFERENCES visit_history(visit_id) ON DELETE SET NULL,
  modality VARCHAR(32) NOT NULL,
  study_code VARCHAR(32) NOT NULL,
  study_title TEXT NOT NULL,
  findings TEXT NOT NULL,
  impression TEXT NOT NULL,
  performed_at TIMESTAMPTZ NOT NULL,
  radiologist_name VARCHAR(128) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'final'
);

CREATE INDEX IF NOT EXISTS idx_ha_img_patient ON imaging_diagnostics(local_patient_id, performed_at DESC);

CREATE TABLE IF NOT EXISTS prescriptions (
  rx_id VARCHAR(32) PRIMARY KEY,
  local_patient_id VARCHAR(32) NOT NULL REFERENCES patient_master(local_patient_id) ON DELETE CASCADE,
  visit_id VARCHAR(32) REFERENCES visit_history(visit_id) ON DELETE SET NULL,
  drug_code VARCHAR(32) NOT NULL,
  drug_name TEXT NOT NULL,
  dosage VARCHAR(64) NOT NULL,
  frequency VARCHAR(64) NOT NULL,
  route VARCHAR(32) NOT NULL DEFAULT 'Oral',
  duration_days INTEGER NOT NULL,
  instructions TEXT,
  prescribed_on TIMESTAMPTZ NOT NULL,
  prescribed_by VARCHAR(128) NOT NULL,
  rx_status VARCHAR(24) NOT NULL DEFAULT 'active'
);

CREATE INDEX IF NOT EXISTS idx_ha_rx_patient ON prescriptions(local_patient_id, prescribed_on DESC);
