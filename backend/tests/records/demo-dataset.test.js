import assert from "node:assert/strict";
import test from "node:test";
import { hospitalARecords } from "../../src/adapters/hospitalA/localRecords.js";
import { hospitalBRecords } from "../../src/adapters/hospitalB/localRecords.js";

test("the same fictional demo ID is present in both hospital datasets", () => {
  const demoId = "DEMO-NHI-0001";

  assert.ok(hospitalARecords.some((record) => record.demoId === demoId));
  assert.ok(hospitalBRecords.some((record) => record.demoId === demoId));
});

test("hospital fixtures retain distinct local record structures", () => {
  const hospitalARecord = hospitalARecords[0];
  const hospitalBRecord = hospitalBRecords[0];

  assert.ok(hospitalARecord.registrationNumber);
  assert.ok(Array.isArray(hospitalARecord.outpatientVisits));
  assert.ok(Array.isArray(hospitalARecord.laboratoryResults));

  assert.ok(hospitalBRecord.uhid);
  assert.ok(Array.isArray(hospitalBRecord.encounters));
  assert.ok(Array.isArray(hospitalBRecord.medicationOrders));
});
