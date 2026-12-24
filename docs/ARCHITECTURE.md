# Architecture — Swasthya ID (Three Independent Systems)

```text
       HOSPITAL A HMS                    HOSPITAL B HMS
       Frontend (:5174)                  Frontend (:5175)
             |                                  |
             v                                  v
       Backend A (:4101)                  Backend B (:4102)
       + FHIR Adapter A                   + FHIR Adapter B
             |                                  |
             v                                  v
       Database A                         Database B
  (swasthya_hospital_a)              (swasthya_hospital_b)
             |                                  |
             +--- Authenticated HTTP / FHIR ----+
                              |
                              v
                   SWASTHYA ID BACKEND
                         (:4000)
                              ↕
                   SWASTHYA ID DATABASE
                      (swasthya_id)
                              ↕
                   SWASTHYA ID PORTAL
                         (:5173)
```

## Ownership Boundaries

- **Hospital A Backend (`apps/hospital-a-backend`)**: Owns `swasthya_hospital_a`, Hospital A staff sessions (`hospital_a_hms_sid`), HMS endpoints (`/api/hms/*`), and FHIR Adapter A (`/fhir/*`).
- **Hospital B Backend (`apps/hospital-b-backend`)**: Owns `swasthya_hospital_b`, Hospital B clinician sessions (`hospital_b_hms_sid`), HMS endpoints (`/api/hms/*`), and FHIR Adapter B (`/fhir/*`).
- **Swasthya ID Backend (`apps/swasthya-backend`)**: Owns `swasthya_id`, platform sessions (`swasthya_sid`), identity mappings, sharing sessions, OTP metadata, consent decisions, notifications, audit logs, and platform-originated wallet records. Communicates with Hospitals A and B **only** over authenticated HTTP FHIR calls (`X-Swasthya-Client-Id` + `X-Swasthya-Api-Key`).

## Shared Consent & Authorization Pipeline

Both initiation flows converge on the exact same session, OTP, consent, authorization, aggregation, revocation, and audit services:

- **Flow A (`PATIENT_QR`)**: `PENDING_SCAN → (provider scans QR) → PENDING_CONSENT → (patient verifies OTP) → OTP_VERIFIED → (patient approves) → AUTHORIZED`
- **Flow B (`PROVIDER_REQUEST`)**: `(provider searches Swasthya ID & requests) → PENDING_CONSENT → (patient verifies OTP) → OTP_VERIFIED → (patient approves) → AUTHORIZED`
- **Terminal / closure states**: `REJECTED`, `REVOKED`, `EXPIRED`.
