
# Swasthya ID

A synthetic-data hackathon MVP demonstrating patient-controlled sharing of medical records between two simulated hospitals.

This prototype is not connected to real hospitals or Nepal's national Health ID infrastructure. Use fictional patient identifiers and synthetic records only.

## Technology

- Backend: Node.js and Express
- Frontend: React, Vite, and Tailwind CSS
- Database: PostgreSQL
- API: REST
- Exchange format: a documented subset of FHIR R4

## Repository layout

- `backend/` — Express API
- `frontend/` — React web application
- `docs/` — shared architecture, API, schema, and development plans
- `demo-assets/` — fictional sample data and preloaded documents

## Prerequisites

- Node.js LTS with npm
- PostgreSQL for backend development

## Initial setup

From the repository root:

```powershell
npm install
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

The environment files are local and must not be committed. The manifests currently define workspace scripts, but app entry points and dependencies will be added during feature work, so the dev/build scripts are not runnable yet.

## Planned workspace commands

```powershell
npm run dev:backend
npm run dev:frontend
npm run build
```

## Project documents

- [Architecture](docs/ARCHITECTURE.md)
- [API contract](docs/API_CONTRACT.md)
- [Database schema](docs/DATABASE_SCHEMA.md)
- [Development plan](docs/DEVELOPMENT_PLAN.md)

## Privacy and scope

All demo identities and records must be fictional. Demo documents should remain private and be served only after backend authorization checks. Login alone must never grant access to patient records. Consent must be checked on each protected record or document request.

Real hospital integration, official national identity integration, OCR, advanced imaging infrastructure, production deployment, and AI are outside the initial MVP.
