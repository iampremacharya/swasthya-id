import assert from "node:assert/strict";
import test from "node:test";
import { mapHospitalARecords } from "../../src/adapters/hospitalA/adapter.js";
import { mapHospitalBRecords } from "../../src/adapters/hospitalB/adapter.js";
import { validateFhirResource } from "../../src/fhir/validate.js";

test("Hospital A maps its patient, visit and lab result", () => {
  const [patient, encounter, observation] = mapHospitalARecords();
  assert.equal(patient.resourceType, "Patient");
  assert.equal(patient.identifier[0].value, "DEMO-NHI-0001");
  assert.equal(encounter.resourceType, "Encounter");
  assert.equal(encounter.class.code, "AMB");
  assert.equal(observation.resourceType, "Observation");
  assert.deepEqual(observation.valueQuantity, { value: 12.8, unit: "g/dL" });
  assert.equal(observation.subject.reference, `Patient/${patient.id}`);
});

test("Hospital B maps the same patient and its medication order", () => {
  const [patient, encounter, medication] = mapHospitalBRecords();
  assert.equal(patient.id, mapHospitalARecords()[0].id);
  assert.equal(encounter.resourceType, "Encounter");
  assert.equal(medication.resourceType, "MedicationRequest");
  assert.equal(medication.status, "completed");
  assert.equal(medication.intent, "order");
  assert.equal(medication.subject.reference, `Patient/${patient.id}`);
});

test("validation rejects incomplete or malformed mapped resources", () => {
  const observation = mapHospitalARecords()[2];
  const medication = mapHospitalBRecords()[2];
  assert.throws(() => validateFhirResource({ ...observation, status: undefined }), /requires status/);
  assert.throws(() => validateFhirResource({ ...observation, valueQuantity: { value: "12.8" } }), /schema validation/);
  assert.throws(() => validateFhirResource({ ...medication, intent: "invalid" }), /invalid status or intent/);
  assert.throws(() => validateFhirResource({ ...observation, subject: {} }), /Patient reference/);
  assert.throws(() => validateFhirResource({ resourceType: "Condition" }), /Unsupported/);
});
