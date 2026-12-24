# SwasthyaSetu API Specification

## Status and compatibility

This is the proposed revised functional contract. `docs/API_CONTRACT.md` remains the existing contract and has not been edited. The two documents do not imply that the endpoints below are implemented.

Each independently runnable backend uses its own base URL ending in `/api`. The same local path on two hospital services refers to different hospital data. Backend development ports remain undecided.

The current central contract uses `:demoId` and `patientDemoId`. The revised contract uses `:swasthyaId` and `patientSwasthyaId`. Changing a path parameter name alone does not change the URL, but the identifier meaning and accepted values do change. Coordinate the transition with the portal and backend owners. Keep legacy demo identifiers confined to an explicitly identified compatibility layer if needed. Do not silently reinterpret them as verified Swasthya IDs. The revised request body is a breaking change and needs a coordinated client transition.

Hospital frontend placeholders currently name `/hms/city-care` and `/hms/koshi-valley`. Map each frontend adapter to its own service's `/api` base when integration is approved. Do not route either frontend through the other hospital.

## Conventions

Successful single resources use `{"data": {...}}`. Collections use `{"data": [], "pagination": {"page": 1, "limit": 20, "total": 0}}` when paginated. Errors use `{"error": {"code": "VALIDATION_ERROR", "message": "Patient information is incomplete."}}`.

Use 200 for successful retrieval or update, 201 for creation and 204 for a successful operation without a body. The existing contract describes 400, 401, 403 and 404 outcomes. The revision also proposes 409 for conflicts and 503 for unavailable dependencies. Pagination defaults and maximum limits need agreement before implementation.

## Hospital APIs

Both hospitals expose the following operations on their own services.

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/login` | Start a staff session |
| POST | `/auth/logout` | End a session |
| GET | `/auth/session` | Retrieve current session context |
| POST | `/patients` | Register a local patient |
| GET | `/patients` | Search or list local patients |
| GET, PATCH | `/patients/:localPatientId` | Read or update a local profile |
| POST, GET | `/appointments` | Schedule or list appointments |
| GET, PATCH | `/appointments/:appointmentId` | Read or update an appointment |
| POST | `/appointments/:appointmentId/check-in` | Record arrival |
| POST | `/appointments/:appointmentId/cancel` | Cancel an appointment |
| POST | `/encounters` | Create a local encounter |
| GET | `/encounters/:encounterId` | Read an encounter |
| GET | `/patients/:localPatientId/encounters` | List local visit history |
| POST, GET | `/encounters/:encounterId/notes` | Add or list notes |
| POST | `/encounters/:encounterId/diagnoses` | Record a diagnosis |
| POST | `/encounters/:encounterId/prescriptions` | Record a prescription |
| GET | `/patients/:localPatientId/prescriptions` | List local prescriptions |
| GET | `/prescriptions/:prescriptionId` | Read a prescription |
| POST | `/encounters/:encounterId/lab-records` | Record laboratory results |
| GET | `/patients/:localPatientId/lab-records` | List local results |
| GET | `/lab-records/:labRecordId` | Read a result |
| POST, GET | `/patients/:localPatientId/documents` | Upload or list local documents |
| GET, DELETE | `/documents/:documentId` | Retrieve content or request removal under retention rules |
| GET | `/doctors`, `/staff` | List local clinicians or staff |
| GET | `/dashboard/summary`, `/reports/operations` | Retrieve operational summaries |

Registration accepts a name, age and optional `swasthyaId`. The hospital assigns the local Patient ID. An absent central ID is valid. Supplying an ID does not establish a verified mapping. The response includes `localPatientId`, nullable `swasthyaId`, name and age. Search may use a local ID or a locally recorded central ID.

Appointments refer to a local patient, clinician and scheduled time. Notes refer to an encounter. Prescriptions and lab results retain their local encounter and patient associations. Document metadata includes the local patient ID, document ID, file name, media type, size and creation time. The MVP supports PDF, PNG and JPEG up to 10 MiB per file. Upload encoding and removal retention require agreement.

## Central APIs

| Method | Path | Purpose |
|---|---|---|
| POST | `/auth/login` | Start a central session |
| POST | `/auth/logout` | End a central session |
| GET | `/auth/session` | Read current session context |
| GET | `/identities/:swasthyaId` | Read central identity information |
| POST, GET | `/identity-links` | Submit or list linking requests |
| GET | `/identity-links/:linkId` | Read linking status |
| POST | `/identity-links/:linkId/decision` | Record an explicit verification decision |
| GET | `/identities/:swasthyaId/hospitals` | List verified hospital mappings |
| GET | `/patients/:swasthyaId/summary` | Return minimal discovery information |
| GET | `/patients/:swasthyaId/records` | Coordinate permitted record retrieval |
| POST, GET | `/consents` | Create or list requests, including `?status=pending` |
| GET | `/consents/:consentId` | Read request details |
| POST | `/consents/:consentId/decision` | Record approval or rejection |
| POST | `/consents/:consentId/revoke` | Revoke an approved permission |
| GET | `/documents/:documentId` | Coordinate permitted document retrieval |
| POST | `/exchanges` | Coordinate an exchange |
| GET | `/exchanges/:exchangeId` | Read an exchange outcome |
| GET | `/patients/:swasthyaId/audit`, `/audit` | Read relevant activity history |

Consent requests identify the patient, source hospital, requester context, purpose, categories and expiry. The decision body contains `decision` with `approved` or `rejected`. Record responses identify the source hospital, source record ID, category, timestamp and supported FHIR resource. Document references include the source hospital because local document IDs need not be globally unique.

## Hospital exchange boundary

The proposed hospital operation `POST /exchange/records` receives the source-local patient reference, central consent reference, requested categories, requester context and exchange reference. The central service selects the originating hospital from the verified mapping. The hospital independently confirms the release decision before returning its local FHIR representations. A failed or unavailable decision returns no clinical content. `GET /exchange/status/:exchangeId` reports the local exchange outcome.

Central document retrieval also needs the source hospital alongside the document ID. The revised contract must specify that reference explicitly before clients use the existing `/documents/:documentId` route.

Service-to-service authentication is a prerequisite for this boundary. The authentication protocol, service identity lifecycle and detailed control design require separate specialist approval. No hardcoded production credentials or unrestricted access are part of this contract.

## FHIR scope

Begin with Patient, Encounter, Observation and MedicationRequest mappings already present in `backend/src/fhir/` and the hospital adapters. Extend to other resources only as required by approved workflows. Local identifiers include their assigning authority. A verified central identifier is optional. The schema subset does not establish full FHIR conformance, consent or permission.

## Decisions pending

Agree exact response schemas, role and session integration ownership, service identity protocol, upload format, document retention, identity decision details and legacy transition timing before implementation.
