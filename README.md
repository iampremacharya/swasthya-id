# Swasthya ID — Three Independent Systems (MVP)

**One health identity. Multiple independent hospitals. Patient-controlled access.**

Swasthya ID is a patient-controlled digital health identity and consent-based record-sharing MVP built as **three genuinely independent applications**, each with its own frontend, backend, and PostgreSQL database:

| System | Frontend | Backend / Adapter | PostgreSQL Database |
|---|---|---|---|
| **Swasthya ID Platform** | `:5173` (`apps/swasthya-frontend`) | `:4000` (`apps/swasthya-backend`) | `swasthya_id` |
| **Hospital A HMS** (*Dhading Valley General Hospital*) | `:5174` (`apps/hospital-a-frontend`) | `:4101` + `/fhir/*` (`apps/hospital-a-backend`) | `swasthya_hospital_a` |
| **Hospital B HMS** (*Kathmandu Metro Care Hospital*) | `:5175` (`apps/hospital-b-frontend`) | `:4102` + `/fhir/*` (`apps/hospital-b-backend`) | `swasthya_hospital_b` |

> **Synthetic MVP Notice:** All patient, provider, and clinical records are **synthetic/demo data only**. Hospital A and Hospital B are simulated independent HMS systems with distinct schemas. This MVP is **not** production-ready, has **not** undergone formal security/privacy/regulatory validation, and does **not** claim full HL7 FHIR conformance.

---

## Core Architecture Conflicts Resolved

The original *Zero-to-MVP Master Build Brief* conflicted with the *Critical Additional Requirements* on three points. The implementation preserves the mandatory Additional Requirements:

1. **Three separate PostgreSQL databases** (`swasthya_id`, `swasthya_hospital_a`, `swasthya_hospital_b`) instead of three logical schemas inside one database.
2. **Three independent applications (6 runnable processes)** with FHIR adapters living inside Hospital A (`:4101/fhir/*`) and Hospital B (`:4102/fhir/*`), accessed exclusively via authenticated HTTP requests — Swasthya ID never directly queries Hospital A or B databases.
3. **Both sharing initiation workflows** converging into one shared consent/OTP/authorization/retrieval/audit engine:
   - **Flow A — Patient-Initiated (QR):** Patient chooses sources/categories/dates/duration and generates an opaque QR token. Doctor scans inside Provider Portal, binding their identity and triggering OTP + patient approval.
   - **Flow B — Hospital/Doctor-Initiated (Search):** Doctor searches strictly by Swasthya ID, submits scope/duration/purpose, triggering OTP + patient approval.
   - **Platform-originated records:** `swasthya_id` also stores patient-wallet/platform records so all three sources (`swasthya_id`, `hospital-a`, `hospital-b`) work end to end.

---

## Prerequisites

- **Node.js** `>= 20.0.0` (tested on Node `v26.15.0`)
- **npm** `>= 10`
- **PostgreSQL** running locally (default `localhost:5432`)

---

## Setup From a Clean Clone

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Create `.env` files** (never commit `.env`!):
   - Copy `.env.example` → `.env` and fill in your local PostgreSQL password (`PGADMIN_PASSWORD`) and random API/HMAC secrets.
   - Copy each backend's `.env.example` → `.env`:
     - `apps/swasthya-backend/.env`
     - `apps/hospital-a-backend/.env`
     - `apps/hospital-b-backend/.env`
   - Ensure `HOSPITAL_A_FHIR_API_KEY` matches `FHIR_API_KEY` in `apps/hospital-a-backend/.env`, and `HOSPITAL_B_FHIR_API_KEY` matches `FHIR_API_KEY` in `apps/hospital-b-backend/.env`. Use **different** keys for Hospital A and Hospital B.

3. **Create databases, run migrations, and seed synthetic demo data:**
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
   To cleanly recreate all three local databases:
   ```bash
   npm run db:reset
   ```

---

## Running All Six Processes Independently

Run each in its own terminal (or run all six together via `npm run dev`):

```bash
# HOSPITAL A (:4101 API + FHIR Adapter A, :5174 HMS Frontend)
npm run dev:hospital-a:backend
npm run dev:hospital-a:frontend

# HOSPITAL B (:4102 API + FHIR Adapter B, :5175 HMS Frontend)
npm run dev:hospital-b:backend
npm run dev:hospital-b:frontend

# SWASTHYA ID (:4000 Backend, :5173 Patient & Provider Portal)
npm run dev:backend
npm run dev:frontend
```

Health-check endpoints:
- `GET http://localhost:4000/api/health`
- `GET http://localhost:4101/api/health` (and `GET http://localhost:4101/fhir/metadata`)
- `GET http://localhost:4102/api/health` (and `GET http://localhost:4102/fhir/metadata`)

---

## Tests & Build

```bash
npm test             # Backend unit & boundary tests (node:test)
npm run test:frontend # Frontend component tests (Vitest + RTL)
npm run build        # Production build for all 3 React frontends
```

---

## Documentation Index

- [ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md)
- [API_CONTRACT.md](docs/API_CONTRACT.md)
- [INTEROPERABILITY.md](docs/INTEROPERABILITY.md)
- [SECURITY.md](docs/SECURITY.md)
- [DEMO_GUIDE.md](docs/DEMO_GUIDE.md)
- [TESTING.md](docs/TESTING.md)
- [KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md)
