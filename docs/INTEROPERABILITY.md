# Interoperability & FHIR R4 Subset

Each hospital backend embeds its own FHIR R4 subset adapter:
- Hospital A: `http://localhost:4101/fhir/*` (queries only `swasthya_hospital_a`)
- Hospital B: `http://localhost:4102/fhir/*` (queries only `swasthya_hospital_b`)

## Implemented FHIR R4 Subset
- `Patient`
- `Encounter` (`ENCOUNTER`)
- `Condition` (`DIAGNOSIS`)
- `Observation` (`LAB_REPORT`)
- `DiagnosticReport` (`DIAGNOSTIC_REPORT`)
- `MedicationRequest` (`PRESCRIPTION`)

## Provenance Preservation
Every FHIR resource carries `meta.tag` entries for:
- `urn:swasthya:hospital-code` (`hospital-a` / `hospital-b`)
- `urn:swasthya:local-record-id` (original local ID, e.g., `HA-L-301`, `HB-T-703`)
- `urn:swasthya:category`
- `urn:swasthya:demo-status` (`synthetic`)

All clinical codes are prefixed `SYN-*` and are synthetic illustrative codes — **not** validated official ICD/LOINC/SNOMED codes.

## Partial Source Failure Handling
`recordAggregator.js` queries approved sources in parallel. If Hospital B is unavailable (timeout, 5xx, connection refused) while Hospital A responds, Hospital A records are still returned with `partialFailure: true`, per-source `status: "UNAVAILABLE"`, and visible warning banners in the UI.
