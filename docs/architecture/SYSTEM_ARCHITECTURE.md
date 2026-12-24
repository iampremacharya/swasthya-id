# SwasthyaSetu System Architecture

## Status

Phase 1 is approved for planning. These documents describe the target MVP, not deployed services. Phase 2 has not started. The existing API contract remains in `docs/API_CONTRACT.md` until the contract revision is approved and published.

## Applications

| Application | Frontend | Independently runnable backend | Database |
|---|---|---|---|
| City Care Hospital | Port 5174 | City Care Express application | `city_care_db` |
| Koshi Valley Medical Centre | Port 5175 | Koshi Valley Express application | `koshi_valley_db` |
| Central Swasthya ID | Port 5173 | Central Express application | `swasthya_id_db` |

Each backend has its own application and server entry point, configuration and database connection. Backend ports remain to be assigned. One PostgreSQL server hosts the three databases. No backend directly queries another application's database.

## Responsibilities

- City Care and Koshi Valley each own local patient registration, staff, appointments, encounters, notes, prescriptions, laboratory records and documents.
- The central application owns Swasthya IDs, verified mappings, consent, exchange coordination and central activity history.
- Each hospital owns its FHIR adapter and converts its own records into the agreed exchange subset.
- Hospital-local care continues while the central application is unavailable. Central linking and cross-hospital retrieval may remain pending or unavailable.
- The central application does not automatically copy complete hospital charts.

## Reuse

Reuse compatible Express conventions and common modules from `backend/src/app.js` and the existing backend. Existing authentication modules are candidates for reuse subject to the responsible owner's review. Preserve the useful mappings in `backend/src/adapters/hospitalA/`, `backend/src/adapters/hospitalB/` and `backend/src/fhir/`. Share code where appropriate while keeping application entry points and data ownership separate. No additional orchestration platform is required for the MVP.

## Communication boundaries

Frontend applications use their own backend APIs. The central backend coordinates exchanges through hospital APIs. Service-to-service authentication is required for central–hospital communication, with distinct service identities and no hardcoded production credentials or unrestricted API access. The protocol and operational credential lifecycle require a separate specialist decision before implementation.

The originating hospital remains responsible for its release decision. It must independently confirm that the requested patient, originating hospital, categories, requester and current consent agree with the central decision. An unavailable or inconclusive consent decision means no cross-hospital release. See [Identity and consent](IDENTITY_AND_CONSENT.md) for the functional workflow.

FHIR is an exchange representation and does not establish identity, permission or consent. Detailed authentication and authorization controls require specialist review before live use.

## Preservation

Keep existing visual identities, local registration and synthetic demo modes. Integrate City Care and Koshi Valley through their respective API adapters. Coordinate central portal changes with its owner. Existing development ports remain unchanged.
