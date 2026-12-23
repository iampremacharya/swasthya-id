# Architecture

## Scope

Swasthya ID is a synthetic-data hackathon prototype. It demonstrates patient-controlled sharing between two simulated providers. It does not connect to real hospitals or Nepal's national Health ID infrastructure.

## Components

- `frontend/`: React application for patient and doctor workflows.
- `backend/`: Express REST API. It owns authentication, authorization, consent checks, record retrieval, document delivery, and audit events.
- PostgreSQL: one database instance for platform data and both hospitals' local demo data.
- `demo-assets/`: fictional source records and preloaded documents.

## Record flow

1. Hospital A and Hospital B keep distinct local record shapes in separate tables.
2. A hospital adapter reads only its hospital's records and maps supported fields to selected FHIR R4 resources.
3. The adapter validates each constructed resource and returns it to the platform.
4. A doctor at Hospital B requests patient-approved categories of records for a stated purpose.
5. The patient approves or rejects the request. Approved access has an expiry.
6. On every record or document request, the backend verifies the authenticated role, patient match, consent status, scope, and expiry.
7. Successful and denied access attempts create audit events.

Consent revocation blocks future access. It cannot undo information already legitimately viewed or copied.

## Identity and authentication

Synthetic patient identifiers such as `DEMO-NHI-0001` match records across the demo hospitals. They are not official identifiers and are separate from login credentials.

The proposed web authentication design uses server-managed sessions in secure, HTTP-only cookies. Passwords will be hashed; session expiry and server-side role checks are required. Login alone never grants access to patient records.

## FHIR boundary

FHIR is the exchange representation, not a replacement for either hospital's source record. Implement only the resources used by the demo and document supported fields and validation constraints. Do not claim full FHIR or Nepal Core conformance.

## Documents

Store preloaded fictional files privately. Keep metadata and an internal file reference in the database and represent the metadata as FHIR `DocumentReference`. The API must check consent and scope before streaming a file; do not expose public file URLs.

## Deferred

Real provider integrations, official identity integration, OCR, DICOM infrastructure, production deployment, and AI are outside the initial MVP.
