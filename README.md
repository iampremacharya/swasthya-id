\# Swasthya ID



A synthetic-data hackathon MVP demonstrating patient-controlled sharing of medical records between two simulated hospitals.



This prototype is not connected to real hospitals or Nepal's national Health ID infrastructure. Use fictional patient identifiers and synthetic records only.



\## Technology



\- Backend: Node.js and Express

\- Frontend: React, Vite, and Tailwind CSS

\- Database: PostgreSQL

\- API: REST

\- Exchange format: a documented subset of FHIR R4



\## Repository layout



\- `backend/` — Express API

\- `frontend/` — React web application

\- `docs/` — shared architecture, API, schema, and development plans

\- `demo-assets/` — fictional sample data and preloaded documents



\## Prerequisites



\- Node.js LTS with npm

\- PostgreSQL for backend development



\## Initial setup



From the repository root:



```powershell

npm install

Copy-Item backend/.env.example backend/.env

Copy-Item frontend/.env.example frontend/.env

