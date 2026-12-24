import test from "node:test";
import assert from "node:assert/strict";

import {
    matchPatientByDemoId
} from "../../src/services/auth/patient-matching.service.js";

test("matches an existing patient by demo ID", async () => {
    const patient = await matchPatientByDemoId("DEMO-NHI-0001");

    assert.ok(patient);
    assert.equal(patient.demo_id, "DEMO-NHI-0001");
});

test("matches lowercase demo ID", async () => {
    const patient = await matchPatientByDemoId("demo-nhi-0001");

    assert.ok(patient);
    assert.equal(patient.demo_id, "DEMO-NHI-0001");
});

test("handles surrounding whitespace", async () => {
    const patient = await matchPatientByDemoId("  DEMO-NHI-0001  ");

    assert.ok(patient);
});

test("returns null for unknown demo ID", async () => {
    const patient = await matchPatientByDemoId("UNKNOWN-123");

    assert.equal(patient, null);
});

test("returns null for invalid input", async () => {
    const patient = await matchPatientByDemoId(null);

    assert.equal(patient, null);
});