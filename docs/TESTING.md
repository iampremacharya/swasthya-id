# Testing Guide

## Automated Test Suites
- `npm test` — Runs `node --test` across:
  - `apps/swasthya-backend/tests/unit.test.js` (scrypt hashing, opaque QR SHA-256, OTP HMAC, phone masking, FHIR normalization & provenance)
  - `apps/swasthya-backend/tests/auth-boundary.test.js` (401 enforcement on protected routes)
  - `apps/hospital-a-backend/tests/fhir-auth.test.js` (`CapabilityStatement` + unauthenticated `OperationOutcome` block)
  - `apps/hospital-b-backend/tests/fhir-auth.test.js` (`CapabilityStatement` + unauthenticated `OperationOutcome` block)
- `npm run test:frontend` — Runs Vitest + React Testing Library across `apps/swasthya-frontend/src/tests/portal.test.jsx`.
- `npm run build` — Verifies Vite production bundling for all three independent frontends.

## Live Database & E2E Verification Checklist
Once `.env` files are configured with PostgreSQL credentials:
1. Run `npm run db:migrate && npm run db:seed`.
2. Start all 6 processes on ports `4000`, `4101`, `4102`, `5173`, `5174`, `5175`.
3. Verify `/api/health` on all 3 backends confirms three distinct database names (`swasthya_id`, `swasthya_hospital_a`, `swasthya_hospital_b`).
4. Execute Flow A (Patient QR → Provider Claim → OTP → Approve → Scoped Retrieval → Revoke → Blocked).
5. Execute Flow B (Provider Search → Request → OTP → Approve → Narrowed Retrieval → Out-of-scope Denied).
6. Stop Hospital B and verify partial failure returns Hospital A records + `UNAVAILABLE` status for Hospital B.
