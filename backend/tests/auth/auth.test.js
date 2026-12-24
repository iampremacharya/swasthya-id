import test from "node:test";
import assert from "node:assert/strict";

import { authenticateUser } from "../../src/services/auth/auth.service.js";

test("valid patient credentials authenticate successfully", async () => {
    const user = await authenticateUser(
        "demo_patient",
        "PatientDemo123!"
    );

    assert.ok(user);
    assert.equal(user.username, "demo_patient");
    assert.equal(user.role, "patient");
});

test("incorrect password is rejected", async () => {
    const user = await authenticateUser(
        "demo_patient",
        "WrongPassword123!"
    );

    assert.equal(user, null);
});

test("nonexistent username is rejected", async () => {
    const user = await authenticateUser(
        "nonexistent_user",
        "SomePassword123!"
    );

    assert.equal(user, null);
});