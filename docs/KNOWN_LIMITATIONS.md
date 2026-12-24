# Known Limitations

- **Simulated hospital systems:** Hospital A and Hospital B are local synthetic HMS applications running on the same PostgreSQL server instance (in **separate databases** `swasthya_hospital_a` and `swasthya_hospital_b`). They are not real hospital deployments.
- **Demo OTP delivery:** `MockDemoOtpProvider` does not send real SMS/emails. In development mode (`NODE_ENV !== 'production'` and `DEMO_OTP_EXPOSED=true`), the OTP is kept only in volatile server memory and shown strictly to the owning patient in the UI. Replace with a real SMS/email gateway for deployment.
- **In-memory rate limiting & OTP demo cache:** Suitable for single-node local MVP only; multi-instance deployments need shared storage.
- **Partial HL7 FHIR R4 subset:** Implements `Patient`, `Encounter`, `Condition`, `Observation`, `DiagnosticReport`, and `MedicationRequest` JSON mappings for MVP demonstration. Not validated against the HL7 FHIR validator or national implementation guides. All clinical codes (`SYN-*`) are synthetic.
- **TLS / HTTPS:** Local development runs over HTTP. Production requires HTTPS (`Secure` cookies), secret rotation, managed Postgres credentials, formal RBAC/ABAC audit, and legal/regulatory compliance review.
- **Physical phone camera QR scan:** Not tested unless the developer sets `PUBLIC_FRONTEND_BASE_URL` to a LAN-reachable IP on the same Wi-Fi network (and HTTPS may be required by mobile browsers for live `getUserMedia` camera access; image upload & manual link fallback work over HTTP).
