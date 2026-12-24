import test from "node:test";
import assert from "node:assert/strict";

import {
    hashPassword,
    comparePassword
} from "../../src/services/auth/password.service.js";

test("password is hashed successfully", async () => {
    const password = "TestPassword123!";
    const hashedPassword = await hashPassword(password);

    assert.notEqual(hashedPassword, password);
    assert.ok(hashedPassword.startsWith("$2b$"));
});

test("correct password is accepted", async () => {
    const password = "TestPassword123!";
    const hashedPassword = await hashPassword(password);

    const result = await comparePassword(password, hashedPassword);

    assert.equal(result, true);
});

test("incorrect password is rejected", async () => {
    const hashedPassword = await hashPassword("TestPassword123!");

    const result = await comparePassword("WrongPassword123!", hashedPassword);

    assert.equal(result, false);
});