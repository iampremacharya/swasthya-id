import test from 'node:test';
import assert from 'node:assert/strict';
import { hospitalApi, ApiError } from './hospitalApi.js';
import { findDemoPatient } from './hospitalDemoData.js';

test('hospital requests use the shared cookie-session contract', async (t) => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, options });
    return { ok: true, status: 200, json: async () => ({}) };
  });
  await hospitalApi.login('demo-doctor', 'example');
  await hospitalApi.session();
  await hospitalApi.patientSummary('DEMO-NHI-0001');
  await hospitalApi.logout();
  assert.equal(calls[0].options.method, 'POST');
  assert.deepEqual(JSON.parse(calls[0].options.body), { username: 'demo-doctor', password: 'example' });
  assert.match(calls[1].url, /\/auth\/session$/);
  assert.match(calls[2].url, /\/patients\/DEMO-NHI-0001\/summary$/);
  assert.match(calls[3].url, /\/auth\/logout$/);
  assert.ok(calls.every(({ options }) => options.credentials === 'include'));
});

test('API denials remain errors and do not return fixture data', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => ({
    ok: false, status: 403,
    json: async () => ({ error: { code: 'FORBIDDEN', message: 'Access denied.' } }),
  }));
  await assert.rejects(hospitalApi.patientSummary('DEMO-NHI-0001'), (error) =>
    error instanceof ApiError && error.status === 403 && error.code === 'FORBIDDEN');
});

test('temporary fixtures contain only known synthetic identifiers', () => {
  assert.equal(findDemoPatient('DEMO-NHI-0001').demoId, 'DEMO-NHI-0001');
  assert.equal(findDemoPatient('DEMO-NHI-9999'), null);
});
