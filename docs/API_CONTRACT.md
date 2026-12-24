# API Contract

All non-FHIR JSON endpoints use a consistent envelope:
- Success: `{ "success": true, "data": { ... } }`
- Error: `{ "success": false, "error": { "code": "...", "message": "..." } }`

FHIR endpoints return HL7 FHIR R4 JSON resources, `Bundle` (`searchset`), or `OperationOutcome`.

## Swasthya ID Backend (`http://localhost:4000`)

### Auth
- `POST /api/auth/register` — Register a patient (`PATIENT`).
- `POST /api/auth/login` — Sign in with email/password (sets HttpOnly cookie `swasthya_sid`).
- `POST /api/auth/logout` — Revoke session token & clear cookie.
- `GET /api/auth/me` — Current user & profile.

### Patient (`role: PATIENT`)
- `GET /api/patients/me`
- `GET /api/patients/me/hospitals` — Verified mappings + Swasthya vault.
- `GET /api/patients/me/records?source=&category=&dateFrom=&dateTo=`
- `POST /api/patients/me/records` — Add self-logged wallet record to `swasthya_id`.
- `GET /api/patients/me/records/:recordId`
- `GET /api/patients/me/share-requests` — Pending requests (Flow A & B) + active/past sessions.
- `GET /api/patients/me/notifications`
- `POST /api/patients/me/notifications/:id/read`
- `GET /api/patients/me/access-history`

### Provider (`role: PROVIDER`)
- `GET /api/providers/me`
- `GET /api/providers/hospitals`
- `GET /api/providers/patients/:swasthyaId` — Audited Swasthya ID lookup (NO clinical data returned).
- `GET /api/providers/sessions`
- `GET /api/providers/access-history`

### Shared Sharing & Consent Engine
- `POST /api/share-sessions/patient-qr` (`PATIENT`) — Flow A: creates opaque QR token (hash stored) & returns data URL.
- `POST /api/share-sessions/claim-qr` (`PROVIDER`) — Flow A: binds provider/org to QR session, triggers patient notification + OTP. Returns NO records.
- `POST /api/share-sessions/provider-request` (`PROVIDER`) — Flow B: creates pending access request, triggers notification + OTP. Returns NO records.
- `GET /api/share-sessions/:id` — Session detail (owning patient or bound provider only; `demoOtp` ONLY to owning patient in non-production demo mode).
- `POST /api/share-sessions/:id/resend-otp` (`PATIENT`)
- `POST /api/share-sessions/:id/verify-otp` (`PATIENT`)
- `POST /api/share-sessions/:id/approve` (`PATIENT`) — Requires `OTP_VERIFIED`; may narrow approved scope, never widen.
- `POST /api/share-sessions/:id/reject` (`PATIENT`)
- `POST /api/share-sessions/:id/revoke` (`PATIENT`)
- `GET /api/share-sessions/:id/records` (`PROVIDER`) — Strictly enforces active provider, ownership, OTP, explicit approval, source/category/date scope, expiry, and revocation.

### Audit
- `GET /api/audit-logs` — Ownership-scoped audit logs.

## Hospital A (`:4101`) & Hospital B (`:4102`)
- `GET /api/health`
- `POST /api/hms/auth/login`, `POST /api/hms/auth/logout`, `GET /api/hms/auth/me`
- Hospital A HMS: `GET /api/hms/overview`, `GET /api/hms/patients`, `GET /api/hms/patients/:id`, `POST /api/hms/visits`, `POST /api/hms/labs`
- Hospital B HMS: `GET /api/hms/dashboard`, `GET /api/hms/persons`, `GET /api/hms/persons/:code`, `POST /api/hms/encounters`, `POST /api/hms/test-results`
- Authenticated FHIR Adapter (`/fhir/*`, requires `X-Swasthya-Client-Id` & `X-Swasthya-Api-Key`):
  - `GET /fhir/metadata` (public CapabilityStatement)
  - `GET /fhir/Patient/:localId`
  - `GET /fhir/Encounter?patient=<id>&date=ge...&date=le...`
  - `GET /fhir/Condition?patient=<id>`
  - `GET /fhir/Observation?patient=<id>`
  - `GET /fhir/DiagnosticReport?patient=<id>`
  - `GET /fhir/MedicationRequest?patient=<id>`
  - `GET /fhir/records?patient=<id>&categories=...&dateFrom=...&dateTo=...`
