import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

test('Hospital A FHIR Adapter blocks unauthenticated clinical requests with OperationOutcome', async () => {
  const app = createApp();
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  const { port } = server.address();
  try {
    const metaRes = await fetch(`http://127.0.0.1:${port}/fhir/metadata`);
    assert.equal(metaRes.status, 200);
    const meta = await metaRes.json();
    assert.equal(meta.resourceType, 'CapabilityStatement');
    assert.equal(meta.fhirVersion, '4.0.1');

    const unauthRes = await fetch(`http://127.0.0.1:${port}/fhir/records?patient=HA-204`);
    assert.ok(unauthRes.status === 401 || unauthRes.status === 503);
    const outcome = await unauthRes.json();
    assert.equal(outcome.resourceType, 'OperationOutcome');
  } finally {
    server.close();
  }
});
