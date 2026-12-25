import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { validateUploadedFile } from '../src/storage.js';

test('Hospital B FHIR Adapter blocks unauthenticated clinical requests with OperationOutcome', async () => {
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
    const types = meta.rest[0].resource.map((r) => r.type);
    assert.ok(types.includes('DocumentReference'));
    assert.ok(types.includes('Binary'));

    for (const ep of [
      '/fhir/records?patient=HB-871',
      '/fhir/emergency-profile?patient=HB-871',
      '/fhir/DocumentReference?patient=HB-871',
      '/fhir/Binary/HB-DOC-951?patient=HB-871',
    ]) {
      const unauthRes = await fetch(`http://127.0.0.1:${port}${ep}`);
      assert.ok(unauthRes.status === 401 || unauthRes.status === 503);
      const outcome = await unauthRes.json();
      assert.equal(outcome.resourceType, 'OperationOutcome');
    }

    const hmsUnauth = await fetch(`http://127.0.0.1:${port}/api/hms/documents/HB-DOC-951/content`);
    assert.equal(hmsUnauth.status, 401);

    const emgUnauth = await fetch(`http://127.0.0.1:${port}/api/hms/emergency/sessions`);
    assert.equal(emgUnauth.status, 401);
  } finally {
    server.close();
  }
});

test('Hospital B storage validator accepts valid JPEG and blocks mismatched MIME', () => {
  const jpgBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
  const res = validateUploadedFile({ buffer: jpgBuf, originalFilename: 'xray.jpg', declaredMime: 'image/jpeg' });
  assert.equal(res.mimeType, 'image/jpeg');
  assert.equal(res.ext, 'jpg');

  const exeLike = Buffer.from('MZ\x90\x00\x03\x00\x00\x00fake-binary');
  assert.throws(
    () => validateUploadedFile({ buffer: exeLike, originalFilename: 'xray.jpg', declaredMime: 'image/jpeg' }),
    /Unsupported or invalid/
  );
});
