# Portal integration notes

The current entry point uses local synthetic fixtures for all three roles. It has no live authentication, OTP delivery, QR generation, record retrieval or upload integration.

## UI boundaries

- `PortalLogin` calls `onLogin` with the selected role, username and password. The preview only uses the role. The integration owner should connect this callback to the agreed login endpoint, then use the server session to determine the role. Do not retain passwords in application state.
- `PatientDashboard` receives a profile, records, uploads, hospital sources and requests through its `data` prop. The preview keeps decisions in local state. Connect decision, upload and sharing actions to the agreed backend before using real data.
- `PartnerDashboard` receives role-specific profiles, a patient and sources through its `data` prop. Search and request creation are currently local. Connect these actions to authorized backend responses and keep record contents hidden until access is granted.
- `WorkspaceLayout` and `Dialog` provide shared navigation and dialog presentation.
- Preview fixtures live in `patientDemoData.js` and `portalDemoData.js`. Keep them separate from live responses.

## Coordination needed

The existing API contract documents session, consent, record, document and audit routes. Confirm response shapes and the hospital role with the backend owner. Source discovery, patient uploads, QR sessions and OTP verification need agreed endpoints and lifecycle rules before integration. Use server-side authorization on every protected operation.
