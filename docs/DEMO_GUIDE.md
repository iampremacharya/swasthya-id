# Demo Guide (Synthetic Local Accounts Only)

## Default Local Seeded Accounts

All accounts use **synthetic demo data only**.

| System | Portal URL | Email / Username | Default Local Password | Notes |
|---|---|---|---|---|
| **Swasthya ID Patient** | `http://localhost:5173/login` | `aarav.patient@demo.swasthya.test` | `SwasthyaDemo!2026` | `SW-10001` — Linked to **both** `HA-204` and `HB-871` |
| Swasthya ID Patient | `http://localhost:5173/login` | `sita.patient@demo.swasthya.test` | `SwasthyaDemo!2026` | `SW-10002` — Hospital A only (`HA-209`) |
| Swasthya ID Patient | `http://localhost:5173/login` | `bikram.patient@demo.swasthya.test` | `SwasthyaDemo!2026` | `SW-10003` — Hospital B only (`HB-904`) |
| Swasthya ID Patient | `http://localhost:5173/login` | `maya.patient@demo.swasthya.test` | `SwasthyaDemo!2026` | `SW-10004` — Both (`HA-215`, `HB-918`) |
| **Swasthya ID Provider (Hosp B)** | `http://localhost:5173/login` | `dr.adhiraj@hospital-b.demo.swasthya.test` | `SwasthyaDemo!2026` | Dr. Priya Adhikari (Kathmandu Metro Care) |
| **Swasthya ID Provider (Hosp A)** | `http://localhost:5173/login` | `dr.bhattarai@hospital-a.demo.swasthya.test` | `SwasthyaDemo!2026` | Dr. Ramesh Bhattarai (Dhading Valley General) |
| **Hospital A HMS Staff** | `http://localhost:5174` | `dr.bhattarai` | `HospitalADemo!2026` | Standalone Hospital A HMS |
| **Hospital B HMS Clinician** | `http://localhost:5175` | `dr.adhikari@kmch.demo` | `HospitalBDemo!2026` | Standalone Hospital B HMS |

> **Browser tip:** Because cookies are scoped per hostname (`localhost`), open the Patient Portal and Provider Portal in **separate browser profiles or one normal window + one incognito window**.

## Scenario A — Patient-Initiated (QR)
1. Patient (`SW-10001`) logs into `:5173` → **Share My Records (QR)**.
2. Select sources (`swasthya_id`, `hospital-a`, `hospital-b`), categories, dates, and duration → Generate QR.
3. Doctor logs into `:5173` (incognito) → **Scan Patient QR** (camera, image upload, or paste the share URL/token).
4. Patient opens **Requests & Sessions** → enters the shown **DEMO OTP** → verifies → explicitly approves (optionally unchecking a source/category to demonstrate narrowing).
5. Doctor clicks **Refresh / Retrieve Records** → sees only approved records with hospital provenance (`HA-*`, `HB-*`, `SWREC-*`).
6. Patient clicks **Revoke Access** → Doctor clicks Refresh → sees backend `403 CONSENT_REVOKED`.

## Scenario B — Doctor-Initiated (Swasthya ID Search)
1. Doctor opens **Request Access (Flow B)** → searches `SW-10001`.
2. Notice search shows mapped hospital availability only — zero medical records.
3. Doctor selects sources, categories, duration, and clinical purpose → Submit.
4. Patient opens **Requests & Sessions** → reviews doctor, hospital, purpose, scope → verifies **DEMO OTP** → approves.
5. Doctor retrieves authorized normalized records.

## Partial Source Failure Demo
Stop Hospital B backend (`:4102`), refresh records on an approved session spanning A & B — Hospital A records still load alongside a clear warning that Hospital B is `UNAVAILABLE`.

## LAN Phone QR Testing
Set `PUBLIC_FRONTEND_BASE_URL=http://<YOUR_LAN_IP>:5173` in `apps/swasthya-backend/.env` and restart `:4000`. Vite binds `--host` and proxies `/api` to `:4000` so a phone on the same Wi-Fi network can open the scanned URL directly.
