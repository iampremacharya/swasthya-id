# SwasthyaSetu Implementation Roadmap

## Phase 1 — Architecture and contracts

The target is three independently runnable Express applications, three databases on one PostgreSQL server and two hospital-owned FHIR adapters. The architecture documents are planning artifacts. Application code and schemas remain unchanged.

Before implementation, agree backend ports, exact request and response schemas, identifier formats, migration ownership, verification procedure and document retention. Coordinate central portal work with its owner. Service identity and session integration require separate specialist review.

## Phase 2 — Database foundations

After approval, establish independent migration and synthetic seed sets for `city_care_db`, `koshi_valley_db` and `swasthya_id_db`. Allocate compatible existing foundation work to the appropriate application. Verify that each application uses only its own database.

## Phase 3 — City Care local workflows

Build local patient registration and search, profiles, appointments, encounters, notes, prescriptions, laboratory records and document management. Registration works without a Swasthya ID or central availability.

## Phase 4 — Koshi Valley local workflows

Implement equivalent operations with Koshi Valley identifiers and records. Reuse compatible modules without sharing hospital data. Verify independent local operation.

## Phase 5 — Central identity and consent

Implement central identities, explicit mapping verification, consent lifecycle, exchange metadata and activity history. Coordinate the central portal's data needs with its owner.

## Phase 6 — Session integration

Coordinate the existing authentication foundation with the responsible owner. Obtain specialist review before connecting live sessions. Demo roles remain clearly labelled simulations.

## Phase 7 — Hospital frontend integration

Connect each hospital's API adapter to its own service. Replace fixture-backed operations incrementally while preserving layouts, role workspaces and development ports.

## Phase 8 — Central portal integration

With the portal owner, connect patient and provider views to agreed central responses. Coordinate the transition from legacy demo identifiers and request fields.

## Phase 9 — FHIR exchange

Extend the existing hospital adapters and schema subset. Document supported mappings, identifiers and exchange outcomes. Verify that unlinked local patients remain representable.

## Phase 10 — Documents and activity history

Complete hospital document storage and metadata workflows under the agreed retention policy. Add relevant local and central activity records.

## Phase 11 — Integration verification

Exercise registration without a central ID, independent hospital records, verified linking, consent decisions, revocation, supported FHIR mappings and central outages. Record actual results and outstanding limitations. Obtain the responsible specialist's review of authentication and authorization before live use.

## Phase 12 — Documentation and handover

Update the shared API contract and setup documentation after owner approval. Record migration guidance, supported FHIR scope, startup instructions, test results and remaining limitations.

## Scope boundary

Phase 2 and later require separate approval. This roadmap does not run migrations, install dependencies, change application code or alter Git branches.
