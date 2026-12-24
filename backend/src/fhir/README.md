# Demo FHIR R4 mapping

The hospital adapters produce `Patient`, `Encounter`, `Observation` and
`MedicationRequest` resources from the fictional local records. The shared demo
identifier becomes a patient identifier and a stable demo resource ID. Both
hospitals refer to that same patient ID.

Hospital A maps outpatient visits and laboratory results. Hospital B maps
encounters and medication orders. Free text assessments, clinician names and
notes remain in the original records. The mappings do not infer diagnoses or
terminology codes from free text.

`validateFhirResource` uses Ajv with a subset of the HL7 R4 4.0.1 JSON Schema.
The subset excludes contained resources. Additional checks require the fields
used by these mappings and check medication status and intent. This does not
validate all FHIR invariants, terminology bindings or implementation guides.

The schema comes from [HL7's R4 schema archive](https://hl7.org/fhir/R4/fhir.schema.json.zip).
To regenerate it from the extracted `fhir.schema.json`, run

```powershell
node backend/src/fhir/schema/build-r4-subset.mjs path/to/fhir.schema.json backend/src/fhir/schema/fhir-r4.schema.json
```

Run the focused tests from the repository root with

```powershell
node --test backend/tests/records/fhir-mapping.test.js backend/tests/records/demo-dataset.test.js
```
