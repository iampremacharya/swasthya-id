# Development Plan

## Phase 0 — Repository foundation

- Establish the monorepo structure and npm workspaces.
- Add environment examples, ignore rules, README, and shared architecture, API, schema, and development documents.
- Review the shared contracts before parallel feature implementation.

## Phase 1 — Core backend and demo data

- Add configuration and database migrations.
- Seed fictional patients and distinct Hospital A and Hospital B local records.
- Implement hospital adapters for the selected FHIR R4 subset.
- Add focused tests for mapping, validation, and access rules.

## Phase 2 — Authentication and consent

- Implement patient and doctor login with hashed passwords and expiring server-managed sessions.
- Implement role checks, consent requests, decisions, expiry, and revocation.
- Audit access decisions and outcomes.

## Phase 3 — End-to-end sharing

- Build the patient and doctor workflows.
- Request a scoped record set, approve or reject it, and retrieve only records covered by active consent.
- Add authorized preview/download of preloaded private documents.
- Verify rejected, expired, and revoked consent blocks access.

## Phase 4 — Integration and demo readiness

- Run the agreed checks and manually rehearse the demo.
- Review setup instructions, synthetic-data boundaries, and known limitations.
- Defer real hospital integrations, official national identity integration, OCR, DICOM, production deployment, and AI.

## Team workflow

- Use one GitHub monorepo and `main` as the integration branch.
- Before beginning work, pull the latest agreed `main`.
- Assign one owner per feature area and shared document.
- Work on separate feature branches, commit only assigned files, and open pull requests for review.
- Coordinate API or schema changes before implementing dependent features.
- Do not force-push or overwrite another contributor's work.
- Never commit secrets, `.env` files, credentials, or real patient data.

## Definition of MVP completion

The demo can log in as a patient and doctor, show synthetic records from both simulated hospitals, request and decide scoped consent, retrieve only authorized FHIR-mapped records, preview an authorized preloaded document, and show audit history. Rejected, expired, and revoked access is blocked by server-side checks.
