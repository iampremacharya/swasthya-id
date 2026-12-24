# Security Model

- **Password hashing**: Node `crypto.scrypt` (`N=16384, r=8, p=1`, random 16-byte salt, timing-safe verification).
- **Session authentication**: Server-side opaque tokens stored as SHA-256 hashes in PostgreSQL, transmitted strictly via `HttpOnly`, `SameSite=Lax` cookies (`Secure` when `NODE_ENV=production`).
- **QR tokens**: 32-byte CSPRNG opaque tokens; only SHA-256 hashes stored in `share_sessions.qr_token_hash`. QR payloads never contain names, Swasthya IDs, or medical records. QR expiry is separate from approved access duration.
- **OTP verification**: 6-digit CSPRNG codes stored as HMAC-SHA256 with per-row salt and server secret. Enforces expiry, max attempts (5), resend cooldown (30s), and one-time consumption. Demo OTP display is strictly restricted to the owning patient when `NODE_ENV !== 'production'` and `DEMO_OTP_EXPOSED === 'true'`.
- **Server-to-server FHIR auth**: Distinct per-hospital API keys checked via `crypto.timingSafeEqual`. No unrestricted list-all-patients FHIR endpoints exist.
- **Authorization invariants**: Enforced on the backend on every `GET /api/share-sessions/:id/records` request (role, active user, provider+hospital binding, OTP verified, explicit `APPROVED` consent, not revoked, not expired, source/category/date strictly inside approved scope).
- **Rate limiting & headers**: `helmet`, strict CORS origin checks, `express-rate-limit` on auth, OTP, patient lookup, and QR claim.
- **Audit sanitization**: `auditService.js` strips sensitive keys (`password`, `otp`, `token`, `secret`, `apiKey`, `authorization`, `cookie`, `raw_payload`).

## Honest Disclaimer
This is a **hackathon MVP** using synthetic data only. It has **not** undergone penetration testing, HIPAA/GDPR/national health privacy review, or production key management/TLS hardening.
