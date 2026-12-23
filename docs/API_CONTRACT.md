# API Contract

Base path: `/api`. JSON requests and responses use `application/json` unless a document is being streamed. All endpoints require a valid session except login and health.

## Authentication

- `POST /auth/login` — accept demo login credentials; establish a session.
- `POST /auth/logout` — end the current session.
- `GET /auth/session` — return the current user's ID, role, and hospital context.

Login does not grant record access.

## Patient and record discovery

- `GET /patients/:demoId/summary` — return a minimal patient match result for an authorized workflow.
- `GET /patients/:demoId/records` — return records only when the caller has an approved, unexpired consent covering the requested categories.
- `GET /documents/:documentId` — stream a document only after checking the session, patient, consent, scope, and expiry.

## Consent

- `POST /consents` — doctor creates a request with `patientDemoId`, `purpose`, `categories`, and `expiresAt`.
- `GET /consents?status=pending` — patient lists requests addressed to them.
- `POST /consents/:consentId/decision` — patient sends `{ "decision": "approved" }` or `{ "decision": "rejected" }`.
- `POST /consents/:consentId/revoke` — patient revokes an approved consent.

Consent states: `pending`, `approved`, `rejected`, `expired`, `revoked`. The backend determines expiry from server time and blocks retrieval for every state except valid `approved`.

## Audit

- `GET /patients/:demoId/audit` — patient views relevant access and decision events.
- `GET /audit` — optional doctor/provider view limited to events their role and hospital may see.

## Common behavior

Use consistent errors with an HTTP status and a safe message, for example:

    {
      "error": {
        "code": "CONSENT_REQUIRED",
        "message": "No active consent covers this request."
      }
    }

Return `401` for no valid session, `403` for role or consent denial, `404` when an in-scope resource does not exist, and `400` for invalid input. Do not reveal whether unrelated patients or documents exist.

Audit relevant successes and denials with actor, role, patient, hospital, action, requested scope, timestamp, and outcome. Never log passwords, session tokens, or unnecessary clinical content.

## Initial record categories

Use a controlled list agreed by the team, for example `encounters`, `conditions`, `observations`, `medications`, `reports`, and `documents`. Document any changes here before client implementation.
