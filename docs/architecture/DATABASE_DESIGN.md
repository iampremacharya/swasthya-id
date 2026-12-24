# SwasthyaSetu Database Design

## Scope

This is a logical design for one PostgreSQL server with three separate databases. It is not a migration or executable schema. Existing `docs/DATABASE_SCHEMA.md` describes an older single-database plan. This design supersedes that plan for future approved work; the existing file remains unchanged.

## Ownership

| Database | Owner | Main data |
|---|---|---|
| `city_care_db` | City Care backend | Local patients, staff, clinicians, appointments, encounters, notes, diagnoses, prescriptions, laboratory records, document metadata and hospital events |
| `koshi_valley_db` | Koshi Valley backend | Equivalent Koshi Valley data using its own identifiers and local record structure |
| `swasthya_id_db` | Central backend | Central identities, hospital directory, verified mappings, accounts, consent history, exchange metadata and central events |

Each application connects only to its own database. Cross-system references are identifiers exchanged through APIs, not database foreign keys across databases.

## Hospital entities

Each hospital maintains its own patient primary key and unique local Patient ID. City Care uses values such as `CCA-1025`; Koshi Valley uses values such as `KVM-2089`. A central ID is optional and cannot be a prerequisite for creating a local patient.

Appointments refer to local patients and clinicians. Encounters refer to local patients and, when applicable, appointments. Notes, diagnoses, prescriptions and laboratory records refer to their local encounter and patient. Document metadata refers to the originating local patient and, where applicable, encounter. Document contents remain with the originating hospital.

Use independent migration and seed sets for the two hospitals. Preserve hospital-specific fields where useful and translate them at the API boundary. Decide concrete keys, indexes, constraints, timestamps and storage references during the approved schema phase.

## Central entities

| Entity | Relationship |
|---|---|
| Central patient | Owns one Swasthya ID |
| Hospital directory | Identifies a participating hospital |
| Patient mapping | Associates a central patient with a hospital and that hospital's local Patient ID |
| Verification request and decision | Records the explicit linking workflow and its outcome |
| Consent request and decision | Records requester, source hospital, patient, categories, purpose, validity and decisions |
| Exchange metadata | Records source, scope, consent reference and outcome |
| Document reference | Identifies the source hospital and its document reference without copying the file |
| Activity event | Records relevant actions, time and outcome |

A mapping cannot be accepted merely because names, dates of birth or phone numbers match. Conflicting mappings remain unresolved until explicit verification. The mapping is not a hospital clinical chart.

## Existing foundation

The existing migration `backend/src/db/migrations/001_create_foundation_tables.sql` contains `hospitals`, `patients` and `users`. Its required `demo_id` does not represent the complete local/central identity model. The existing `backend/src/config/database.js` uses one pool. Reuse compatible conventions after deciding how the foundation is allocated to the three applications. Do not apply or rewrite migrations in Phase 1.

## Open schema decisions

Confirm migration ownership, identifier allocation, document retention, historical mapping semantics and seed data before Phase 2. No database was created or changed by this specification.
