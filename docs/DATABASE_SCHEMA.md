# Database Schema Ownership

Three separate PostgreSQL databases on the local PostgreSQL server:

## 1. `swasthya_id` (Swasthya ID Platform)
Migration: `database/swasthya_id/migrations/001_init.sql`
Seed: `database/swasthya_id/seed.mjs`

Tables:
- `users`, `auth_sessions`
- `hospitals`
- `patients` (`swasthya_id` public identifier, e.g., `SW-10001`)
- `providers`
- `patient_hospital_mappings` (`UNIQUE (hospital_id, external_patient_id)` and `UNIQUE (patient_id, hospital_id)`)
- `platform_records` (patient-wallet/platform-originated entries)
- `share_sessions` (`initiation_type`: `PATIENT_QR` | `PROVIDER_REQUEST`, `qr_token_hash` SHA-256 only, `qr_expires_at` separate from `requested_duration_minutes`)
- `otp_verifications` (`otp_hash` HMAC-SHA256 + random `otp_salt`, never plaintext)
- `consents` (`APPROVED` | `REJECTED` | `REVOKED`, approved sources/categories/date range/expiry/revocation)
- `notifications`
- `audit_logs` (safe metadata only — never secrets, OTPs, raw tokens, or clinical payloads)

## 2. `swasthya_hospital_a` (Dhading Valley General Hospital)
Migration: `database/hospital_a/migrations/001_init.sql`
Style: Traditional flat relational HMS with `VARCHAR` IDs (`HA-204`, `HA-V-1001`, `HA-L-301`).
Tables: `staff_users`, `staff_sessions`, `patient_master`, `visit_history`, `diagnosis_records`, `lab_reports`, `imaging_diagnostics`, `prescriptions`.

## 3. `swasthya_hospital_b` (Kathmandu Metro Care Hospital)
Migration: `database/hospital_b/migrations/001_init.sql`
Style: Distinct modern event/UUID/JSONB registry (`HB-871`, `HB-E-5001`, `HB-T-701`), split `given_name`/`family_name`, JSONB `measurement` object (`{ value, unit, refLow, refHigh }`) and JSONB `risk_flags`.
Tables: `clinician_accounts`, `clinician_tokens`, `person_registry`, `encounters`, `conditions`, `test_results`, `diagnostic_studies`, `medication_orders`.
