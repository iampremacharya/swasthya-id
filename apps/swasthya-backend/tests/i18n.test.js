import test from 'node:test';
import assert from 'node:assert/strict';
import { ZodError } from 'zod';
import { createApp } from '../src/app.js';
import { translateErrorMessage, translateZodMessage } from '../src/i18n/messages.js';
import { errorHandler, notFoundHandler } from '../src/middleware/errorHandler.js';
import { buildPredefinedEmergencyProfile } from '../src/services/emergencyProfileService.js';
import {
  buildEmergencyNotificationMessage,
  renderEmergencyDeliveryRow,
  renderStoredNotificationRow,
} from '../src/services/notificationService.js';
import { resolveRequestLocale } from '../src/utils/i18n.js';

test('resolveRequestLocale resolves query, X-Swasthya-Lang, Accept-Language, and defaults to en', () => {
  assert.equal(resolveRequestLocale({ query: { lang: 'ne' }, headers: {} }), 'ne');
  assert.equal(resolveRequestLocale({ query: {}, headers: { 'x-swasthya-lang': 'ne' } }), 'ne');
  assert.equal(resolveRequestLocale({ query: {}, headers: { 'accept-language': 'ne-NP,ne;q=0.9,en;q=0.8' } }), 'ne');
  assert.equal(resolveRequestLocale({ query: { lang: 'en' }, headers: { 'x-swasthya-lang': 'ne' } }), 'en');
  assert.equal(resolveRequestLocale({ query: {}, headers: {} }), 'en');
});

test('API routes localize error responses and 404 according to request locale', async () => {
  const app = createApp();
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  const { port } = server.address();
  try {
    const enAuth = await fetch(`http://127.0.0.1:${port}/api/patients/me/records`);
    assert.equal(enAuth.status, 401);
    const enBody = await enAuth.json();
    assert.equal(enBody.error.code, 'UNAUTHORIZED');
    assert.equal(enBody.error.message, 'Authentication is required.');

    const neAuth = await fetch(`http://127.0.0.1:${port}/api/patients/me/records`, {
      headers: { 'X-Swasthya-Lang': 'ne' },
    });
    assert.equal(neAuth.status, 401);
    const neBody = await neAuth.json();
    assert.equal(neBody.error.code, 'UNAUTHORIZED');
    assert.equal(neBody.error.message, 'प्रमाणीकरण आवश्यक छ।');

    const neNotFound = await fetch(`http://127.0.0.1:${port}/api/does-not-exist?lang=ne`);
    assert.equal(neNotFound.status, 404);
    const neNfBody = await neNotFound.json();
    assert.equal(neNfBody.error.code, 'NOT_FOUND');
    assert.equal(neNfBody.error.message, 'API अन्त्यबिन्दु फेला परेन।');
  } finally {
    server.close();
  }
});

test('errorHandler and validation helpers translate domain codes and Zod issues into Nepali', () => {
  assert.equal(
    translateErrorMessage('EMERGENCY_ACCESS_DISABLED', 'fallback', 'ne'),
    'आपतकालीन पहुँच अस्वीकृत गरियो। यस बिरामीले स्वास्थ्य आईडीमा आपतकालीन पहुँच बन्द गर्नुभएको छ। चिकित्सक, सम्पर्क व्यक्ति वा प्रशासकीय ओभरराइड अनुमति छैन।'
  );
  assert.equal(translateErrorMessage('OTP_INVALID', 'fallback', 'ne', { remaining: 2 }), 'गलत OTP। बाँकी प्रयास: 2।');

  const zodErr = new ZodError([
    {
      code: 'custom',
      path: ['swasthyaId'],
      message: 'Enter a valid Swasthya ID (for example: SW-10001).',
    },
  ]);
  assert.equal(translateZodMessage(zodErr.issues[0], 'ne'), 'मान्य स्वास्थ्य आईडी प्रविष्ट गर्नुहोस् (उदाहरण: SW-10001)।');

  // Verify middleware formats JSON consistently in Nepali
  let capturedStatus = null;
  let capturedJson = null;
  const mockRes = {
    status(code) {
      capturedStatus = code;
      return this;
    },
    json(body) {
      capturedJson = body;
      return this;
    },
  };
  errorHandler(zodErr, { locale: 'ne' }, mockRes, () => {});
  assert.equal(capturedStatus, 400);
  assert.equal(capturedJson.error.code, 'VALIDATION_ERROR');
  assert.equal(capturedJson.error.message, 'मान्य स्वास्थ्य आईडी प्रविष्ट गर्नुहोस् (उदाहरण: SW-10001)।');

  notFoundHandler({ locale: 'ne' }, mockRes);
  assert.equal(capturedStatus, 404);
  assert.equal(capturedJson.error.code, 'NOT_FOUND');
});

test('notificationService renders key-based notifications in the viewing user locale without medical details', () => {
  const storedRow = {
    id: 'notif-1',
    type: 'ACCESS_REQUEST',
    title: 'notif.accessRequest',
    message: JSON.stringify({
      i18nKey: 'notif.accessRequest',
      params: {
        providerName: 'Dr. Priya Adhikari',
        hospitalName: 'Kathmandu Metro Care Hospital',
        count: 3,
        purpose: 'Consultation follow-up',
      },
    }),
  };

  const enView = renderStoredNotificationRow(storedRow, 'en');
  assert.equal(enView.title, 'New record access request');
  assert.match(enView.message, /Dr\. Priya Adhikari/);
  assert.equal(enView.i18nKey, 'notif.accessRequest');

  const neView = renderStoredNotificationRow(storedRow, 'ne');
  assert.equal(neView.title, 'नयाँ स्वास्थ्य अभिलेख पहुँच अनुरोध');
  assert.match(neView.message, /Dr\. Priya Adhikari/);
  assert.match(neView.message, /अनुरोध गर्नुभएको छ/);
  assert.equal(neView.i18nKey, 'notif.accessRequest');

  const emgMsgNe = buildEmergencyNotificationMessage({
    hospitalName: 'Dhading Valley General Hospital',
    accessTimeIso: '2026-12-25T12:00:00Z',
    recipientType: 'PATIENT',
    locale: 'ne',
  });
  assert.match(emgMsgNe, /Dhading Valley General Hospital/);
  assert.doesNotMatch(emgMsgNe, /O\+|A\+|penicillin|amlodipine/i);

  const deliveryNe = renderEmergencyDeliveryRow(
    {
      id: 'del-1',
      emergency_session_id: 'sess-1',
      recipient_type: 'PATIENT',
      channel: 'IN_APP',
      destination_masked: 'In-App Portal',
      message_preview: 'english preview',
      status: 'DELIVERED',
      failure_reason: null,
      created_at: '2026-12-25T12:00:00Z',
      hospital_name: 'Dhading Valley General Hospital',
      access_started_at: '2026-12-25T12:00:00Z',
    },
    'ne'
  );
  assert.match(deliveryNe.message_preview, /Dhading Valley General Hospital/);
  assert.match(deliveryNe.message_preview, /आपतकालीन पहुँच दिइएको छ/);
  assert.equal(deliveryNe.i18nKey, 'notif.emergencyPatient');
});

test('emergency profile localizes category labels and warnings into Nepali while preserving original clinical values', () => {
  const profileNe = buildPredefinedEmergencyProfile({
    buckets: {
      BLOOD_GROUP: [
        {
          id: 'ha:bg',
          value: 'A+',
          displayValue: 'A+',
          sourceHospital: { code: 'hospital-a', name: 'Dhading Valley General Hospital' },
          lastUpdated: '2026-12-20T09:00:00Z',
          verificationStatus: 'CLINICIAN_RECORDED',
        },
        {
          id: 'hb:bg',
          value: 'O+',
          displayValue: 'O+',
          sourceHospital: { code: 'hospital-b', name: 'Kathmandu Metro Care Hospital' },
          lastUpdated: '2026-11-01T09:00:00Z',
          verificationStatus: 'LAB_VERIFIED',
        },
      ],
      ALLERGIES: [
        {
          id: 'hb:alg',
          value: 'Penicillin anaphylaxis',
          displayValue: 'Penicillin anaphylaxis',
          normalizedKey: 'penicillin anaphylaxis',
          isNoneKnown: false,
          sourceHospital: { code: 'hospital-b', name: 'Kathmandu Metro Care Hospital' },
          lastUpdated: '2026-12-21T09:00:00Z',
          verificationStatus: 'CLINICIAN_RECORDED',
        },
      ],
      CURRENT_MEDICATIONS: [],
      PREVIOUS_MAJOR_SURGERIES: [],
      CRITICAL_MEDICAL_CONDITIONS: [],
    },
    hospitalsStatus: [
      { hospitalCode: 'hospital-a', hospitalName: 'Dhading Valley General Hospital', mapped: true, status: 'OK', itemCount: 1 },
      { hospitalCode: 'hospital-b', hospitalName: 'Kathmandu Metro Care Hospital', mapped: true, status: 'UNAVAILABLE', itemCount: 1 },
    ],
    mappedHospitalCount: 2,
    locale: 'ne',
  });

  assert.equal(profileNe.categories.bloodGroup.label, 'रक्त समूह');
  assert.equal(profileNe.categories.bloodGroup.primary.value, 'A+');
  assert.match(profileNe.categories.bloodGroup.conflictSummary, /रगत चढाउनु अघि/);
  assert.equal(profileNe.categories.allergies.primary.displayValue, 'Penicillin anaphylaxis');
  assert.equal(profileNe.categories.previousMajorSurgeries.displayValue, 'उपलब्ध छैन (सम्बद्ध अस्पताल अफलाइन छ)');
  assert.match(profileNe.warnings[0], /Kathmandu Metro Care Hospital हाल उपलब्ध छैन/);
});
