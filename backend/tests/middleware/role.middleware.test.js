
import test from "node:test";
import assert from "node:assert/strict";

import { requireRole } from "../../src/middleware/role.middleware.js";

function mockResponse() {
    return {
        statusCode: 200,
        body: null,

        status(code) {
            this.statusCode = code;
            return this;
        },

        json(data) {
            this.body = data;
            return this;
        }
    };
}

test("unauthenticated user receives 401", () => {
    const req = {};
    const res = mockResponse();
    let nextCalled = false;

    requireRole("doctor")(req, res, () => {
        nextCalled = true;
    });

    assert.equal(res.statusCode, 401);
    assert.equal(nextCalled, false);
});

test("patient cannot access doctor-only route", () => {
    const req = {
        user: { role: "patient" }
    };

    const res = mockResponse();
    let nextCalled = false;

    requireRole("doctor")(req, res, () => {
        nextCalled = true;
    });

    assert.equal(res.statusCode, 403);
    assert.equal(nextCalled, false);
});

test("doctor can access doctor-only route", () => {
    const req = {
        user: { role: "doctor" }
    };

    const res = mockResponse();
    let nextCalled = false;

    requireRole("doctor")(req, res, () => {
        nextCalled = true;
    });

    assert.equal(nextCalled, true);
});

test("patient can access patient-only route", () => {
    const req = {
        user: { role: "patient" }
    };

    const res = mockResponse();
    let nextCalled = false;

    requireRole("patient")(req, res, () => {
        nextCalled = true;
    });

    assert.equal(nextCalled, true);
});
