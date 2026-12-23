# Database Schema

## Database choice

Use one PostgreSQL database instance for the MVP. Keep platform data separate from each hospital's local records using distinct tables. This is simpler to run than two database servers while preserving different local record shapes.

## Proposed tables

### `users`

Login identity and authorization context:

- `id` — primary key
- `username` — unique
- `password_hash`
- `role` — `patient` or `doctor`
- `hospital_id` — nullable for patients; required for doctors
- `created_at`

Store no plaintext passwords or session tokens here.

### `patients`

Synthetic patient identity, separate from login identity:

- `id` — primary key
- `demo_id` — unique, e.g. `DEMO-NHI-0001`
- `display_name` — fictional

### Hospital-local records

Keep distinct schemas for the simulated providers:

- `hospital_a_records`: Hospital A local fields and source content.
- `hospital_b_records`: Hospital B local fields and source content.

Each table has its own hospital-specific columns, a patient reference or demo ID, and source timestamps. Do not normalize both into an identical generic record table for convenience. Preserve original local records; adapters produce FHIR exchange resources.

### `consents`

- `id` — primary key
- `patient_id`
- `requesting_user_id`
- `requesting_hospital_id`
- `purpose`
- `categories` — JSON array or related scope rows
- `status` — pending, approved, rejected, expired, revoked
- `created_at`, `expires_at`
- `decided_at`, `revoked_at` — nullable decision metadata

Check status, expiry, patient, requesting hospital, and requested category on every protected retrieval.

### `documents`

Private file metadata and internal reference:

- `id` — primary key
- `patient_id`
- `hospital_id`
- `category`
- `display_name`
- `media_type`
- `storage_key` — private relative key, never a public URL
- `created_at`

Represent supported document metadata as FHIR `DocumentReference`. Stream bytes through an authorized backend route.

### `audit_events`

- `id` — primary key
- `actor_user_id`
- `actor_role`
- `patient_id`
- `hospital_id`
- `action`
- `scope` — minimal requested categories or record/document identifier
- `outcome` — success or denied
- `created_at`

Do not log credentials, tokens, or unnecessary clinical content.

## Relationships and constraints

Use foreign keys for users, patients, consents, and document metadata. Make demo patient IDs unique. Index consent lookup by patient, status, expiry, and requesting hospital. Index records and documents by patient. Store timestamps in UTC.

## Implementation note

This is a planning schema, not a migration. Final column types and constraints should be captured in migrations when database work is assigned.
