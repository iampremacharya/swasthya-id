import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { detectMimeFromMagicBytes, sanitizeDisplayFilename, validateUploadedFile } from '../src/storage.js';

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
    const types = meta.rest[0].resource.map((r) => r.type);
    assert.ok(types.includes('DocumentReference'));
    assert.ok(types.includes('Binary'));

    for (const ep of [
      '/fhir/records?patient=HA-204',
      '/fhir/emergency-profile?patient=HA-204',
      '/fhir/DocumentReference?patient=HA-204',
      '/fhir/Binary/HA-DOC-901?patient=HA-204',
    ]) {
      const unauthRes = await fetch(`http://127.0.0.1:${port}${ep}`);
      assert.ok(unauthRes.status === 401 || unauthRes.status === 503);
      const outcome = await unauthRes.json();
      assert.equal(outcome.resourceType, 'OperationOutcome');
    }

    const hmsUnauth = await fetch(`http://127.0.0.1:${port}/api/hms/documents/HA-DOC-901/content`);
    assert.equal(hmsUnauth.status, 401);

    const emgUnauth = await fetch(`http://127.0.0.1:${port}/api/hms/emergency/sessions`);
    assert.equal(emgUnauth.status, 401);
  } finally {
    server.close();
  }
});

test('Hospital A storage validator enforces magic bytes and rejects disguised files', () => {
  const pdfBuf = Buffer.from('%PDF-1.4\n1 0 obj <<>> endobj\n%%EOF');
  assert.equal(detectMimeFromMagicBytes(pdfBuf), 'application/pdf');

  const pngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
  assert.equal(detectMimeFromMagicBytes(pngBuf), 'image/png');

  const jpgBuf = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
  assert.equal(detectMimeFromMagicBytes(jpgBuf), 'image/jpeg');

  const fakePdf = Buffer.from('<html><script>alert(1)</script></html>');
  assert.throws(
    () => validateUploadedFile({ buffer: fakePdf, originalFilename: 'report.pdf', declaredMime: 'application/pdf' }),
    /Unsupported or invalid/
  );

  assert.throws(
    () => validateUploadedFile({ buffer: pngBuf, originalFilename: 'report.pdf', declaredMime: 'application/pdf' }),
    /does not match/
  );

  assert.equal(sanitizeDisplayFilename('../../evil/path"file.pdf'), 'path_file.pdf');
});
