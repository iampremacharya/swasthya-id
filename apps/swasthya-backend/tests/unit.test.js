import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, sha256Hex, generateOpaqueToken, hashOtp, verifyOtpHash, maskPhone } from '../src/utils/crypto.js';
import { normalizeFhirResource, normalizePlatformRecord } from '../src/services/fhirNormalizer.js';

test('scrypt password hashing verifies correct password and rejects wrong password', () => {
  const hash = hashPassword('StrongPass!2026');
  assert.ok(hash.startsWith('scrypt$'));
  assert.notEqual(hash, 'StrongPass!2026');
  assert.equal(verifyPassword('StrongPass!2026', hash), true);
  assert.equal(verifyPassword('WrongPass!2026', hash), false);
});

test('opaque QR tokens are random and SHA-256 hash hides raw token', () => {
  const t1 = generateOpaqueToken(32);
  const t2 = generateOpaqueToken(32);
  assert.notEqual(t1, t2);
  const h = sha256Hex(t1);
  assert.equal(h.length, 64);
  assert.ok(!h.includes(t1));
});

test('OTP HMAC hashing verifies valid OTP and rejects tampered OTP', () => {
  const secret = 'unit-test-secret';
  const salt = 'unit-test-salt';
  const digest = hashOtp('482910', salt, secret);
  assert.equal(verifyOtpHash('482910', salt, digest, secret), true);
  assert.equal(verifyOtpHash('482911', salt, digest, secret), false);
  assert.equal(verifyOtpHash('482910', 'other-salt', digest, secret), false);
});

test('phone masking hides middle digits', () => {
  assert.equal(maskPhone('+977-9801003210'), '+977-9****10');
});

test('FHIR normalizer preserves Hospital A and Hospital B provenance and local IDs', () => {
  const obsA = normalizeFhirResource(
    {
      resourceType: 'Observation',
      id: 'HA-L-301',
      status: 'final',
      meta: {
        tag: [
          { system: 'urn:swasthya:hospital-code', code: 'hospital-a' },
          { system: 'urn:swasthya:local-record-id', code: 'HA-L-301' },
          { system: 'urn:swasthya:category', code: 'LAB_REPORT' },
        ],
      },
      code: { text: 'Hemoglobin', coding: [{ code: 'SYN-CBC-HGB' }] },
      effectiveDateTime: '2026-11-04T15:10:00Z',
      valueQuantity: { value: 13.4, unit: 'g/dL' },
      interpretation: [{ text: 'NORMAL' }],
      performer: [{ display: 'Anju Karki' }],
    },
    { hospitalCode: 'hospital-a', hospitalName: 'Dhading Valley General Hospital', swasthyaId: 'SW-10001' }
  );

  assert.equal(obsA.sourceRecordId, 'HA-L-301');
  assert.equal(obsA.sourceHospital.code, 'hospital-a');
  assert.equal(obsA.value, '13.4');
  assert.equal(obsA.unit, 'g/dL');
  assert.equal(obsA.category, 'LAB_REPORT');

  const plat = normalizePlatformRecord(
    {
      local_record_id: 'SWREC-1001',
      resource_type: 'Observation',
      category: 'LAB_REPORT',
      code: 'SYN-HOME-BP',
      display: 'Home Blood Pressure Log',
      effective_date: new Date('2026-12-18T08:15:00Z'),
      status: 'final',
      value: '134/86',
      unit: 'mmHg',
      summary: 'Morning reading',
      performer: 'Patient Self-Log',
    },
    'SW-10001'
  );
  assert.equal(plat.sourceHospital.code, 'swasthya_id');
  assert.equal(plat.sourceRecordId, 'SWREC-1001');
});

test('FHIR normalizer maps DocumentReference metadata without embedding binaries', () => {
  const doc = normalizeFhirResource(
    {
      resourceType: 'DocumentReference',
      id: 'HA-DOC-901',
      status: 'current',
      meta: {
        tag: [
          { system: 'urn:swasthya:hospital-code', code: 'hospital-a' },
          { system: 'urn:swasthya:local-record-id', code: 'HA-DOC-901' },
          { system: 'urn:swasthya:category', code: 'DOCUMENT' },
        ],
      },
      type: { text: 'Synthetic CBC Report' },
      category: [{ coding: [{ code: 'BLOOD_TEST' }] }],
      date: '2026-11-04T15:50:00Z',
      author: [{ display: 'Anju Karki' }],
      description: 'Lab report PDF',
      context: { encounter: [{ reference: 'Encounter/HA-V-1002' }] },
      content: [
        {
          attachment: {
            contentType: 'application/pdf',
            title: 'Synthetic CBC Report',
            size: 3188,
            url: 'Binary/HA-DOC-901',
          },
        },
      ],
      extension: [
        { url: 'urn:swasthya:original-filename', valueString: 'cbc.pdf' },
        { url: 'urn:swasthya:synthetic-document', valueBoolean: true },
      ],
    },
    { hospitalCode: 'hospital-a', hospitalName: 'Dhading Valley General Hospital', swasthyaId: 'SW-10001' }
  );

  assert.equal(doc.category, 'DOCUMENT');
  assert.equal(doc.document.docId, 'HA-DOC-901');
  assert.equal(doc.document.mimeType, 'application/pdf');
  assert.equal(doc.document.encounterRef, 'HA-V-1002');
  assert.equal(doc.document.originalFilename, 'cbc.pdf');
  assert.equal(doc.document.isSynthetic, true);
  assert.equal(doc.sourceHospital.code, 'hospital-a');
});
