import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

test('Swasthya ID protected routes reject unauthenticated access', async () => {
  const app = createApp();
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  const { port } = server.address();
  try {
    const endpoints = [
      '/api/auth/me',
      '/api/patients/me/records',
      '/api/providers/patients/SW-10001',
      '/api/audit-logs',
    ];
    for (const ep of endpoints) {
      const res = await fetch(`http://127.0.0.1:${port}${ep}`);
      assert.equal(res.status, 401, `Expected 401 on ${ep}`);
      const body = await res.json();
      assert.equal(body.success, false);
      assert.equal(body.error.code, 'UNAUTHORIZED');
    }
  } finally {
    server.close();
  }
});
