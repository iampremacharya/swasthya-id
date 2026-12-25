import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPredefinedEmergencyProfile,
  extractEmergencyItemsFromFhirResources,
} from '../src/services/emergencyProfileService.js';
import {
  formatPatientEmergencyContact,
  normalizeEmergencyContactInput,
} from '../src/services/emergencyService.js';
import { buildEmergencyNotificationMessage } from '../src/services/notificationService.js';

function tagMeta(hospitalCode, localId, category, verificationStatus, lastUpdated, sourceRef) {
  return {
    lastUpdated,
    tag: [
      { system: 'urn:swasthya:hospital-code', code: hospitalCode },
      { system: 'urn:swasthya:local-record-id', code: localId },
      { system: 'urn:swasthya:emergency-category', code: category },
      { system: 'urn:swasthya:verification-status', code: verificationStatus },
      { system: 'urn:swasthya:source-ref', code: sourceRef },
    ],
  };
}

test('emergency extractor returns only predefined 5 categories and strips unrelated clinical history', () => {
  const resources = [
    {
      resourceType: 'Observation',
      id: 'BG-1',
      meta: tagMeta('hospital-a', 'BG-1', 'BLOOD_GROUP', 'LAB_VERIFIED', '2026-12-10T10:00:00Z', 'lab:BG-1'),
      valueString: 'A+',
    },
    // General lab observation must NOT leak into emergency profile
    {
      resourceType: 'Observation',
      id: 'LAB-LDL-1',
      meta: { tag: [{ system: 'urn:swasthya:category', code: 'LAB_REPORT' }] },
      valueQuantity: { value: 180, unit: 'mg/dL' },
    },
    // Encounters, DiagnosticReports, Documents, and completed meds must NOT leak
    { resourceType: 'Encounter', id: 'ENC-1', meta: {} },
    { resourceType: 'DiagnosticReport', id: 'DR-1', meta: {} },
    { resourceType: 'DocumentReference', id: 'DOC-1', meta: {} },
    {
      resourceType: 'MedicationStatement',
      id: 'MED-OLD',
      status: 'completed',
      meta: tagMeta('hospital-a', 'MED-OLD', 'CURRENT_MEDICATIONS', 'CLINICIAN_RECORDED', '2025-01-01T00:00:00Z', 'rx:OLD'),
      medicationCodeableConcept: { text: 'Old Completed Antibiotic' },
    },
    {
      resourceType: 'MedicationStatement',
      id: 'MED-ACT',
      status: 'active',
      meta: tagMeta('hospital-a', 'MED-ACT', 'CURRENT_MEDICATIONS', 'CLINICIAN_RECORDED', '2026-12-12T00:00:00Z', 'rx:ACT'),
      medicationCodeableConcept: { text: 'Amlodipine 5 mg' },
      dosage: [{ text: '5 mg daily' }],
    },
  ];

  const extracted = extractEmergencyItemsFromFhirResources(resources, {
    hospitalCode: 'hospital-a',
    hospitalName: 'Dhading Valley General Hospital',
  });

  assert.equal(extracted.BLOOD_GROUP.length, 1);
  assert.equal(extracted.BLOOD_GROUP[0].value, 'A+');
  assert.equal(extracted.BLOOD_GROUP[0].verificationStatus, 'LAB_VERIFIED');
  assert.equal(extracted.CURRENT_MEDICATIONS.length, 1);
  assert.equal(extracted.CURRENT_MEDICATIONS[0].value, 'Amlodipine 5 mg');
  assert.equal(extracted.ALLERGIES.length, 0);
  assert.equal(extracted.PREVIOUS_MAJOR_SURGERIES.length, 0);
  assert.equal(extracted.CRITICAL_MEDICAL_CONDITIONS.length, 0);
});

test('emergency profile selects latest record per category independently, flags conflicts, and keeps provenance', () => {
  const ha = extractEmergencyItemsFromFhirResources(
    [
      {
        resourceType: 'Observation',
        id: 'BG-A',
        meta: tagMeta('hospital-a', 'BG-A', 'BLOOD_GROUP', 'CLINICIAN_RECORDED', '2026-12-20T09:00:00Z', 'ha:bg'),
        valueString: 'A+',
      },
      {
        resourceType: 'AllergyIntolerance',
        id: 'ALG-A',
        meta: tagMeta('hospital-a', 'ALG-A', 'ALLERGIES', 'SELF_REPORTED', '2026-06-01T00:00:00Z', 'ha:alg'),
        code: { text: 'None known' },
      },
      {
        resourceType: 'MedicationStatement',
        id: 'RX-A',
        status: 'active',
        meta: tagMeta('hospital-a', 'RX-A', 'CURRENT_MEDICATIONS', 'CLINICIAN_RECORDED', '2026-11-01T00:00:00Z', 'ha:rx'),
        medicationCodeableConcept: { text: 'Amlodipine 5 mg' },
        dosage: [{ text: '5 mg once daily' }],
      },
    ],
    { hospitalCode: 'hospital-a', hospitalName: 'Dhading Valley General Hospital' }
  );

  const hb = extractEmergencyItemsFromFhirResources(
    [
      {
        resourceType: 'Observation',
        id: 'BG-B',
        meta: tagMeta('hospital-b', 'BG-B', 'BLOOD_GROUP', 'LAB_VERIFIED', '2026-11-01T09:00:00Z', 'hb:bg'),
        valueString: 'O+',
      },
      {
        resourceType: 'AllergyIntolerance',
        id: 'ALG-B',
        meta: tagMeta('hospital-b', 'ALG-B', 'ALLERGIES', 'CLINICIAN_RECORDED', '2026-12-21T00:00:00Z', 'hb:alg'),
        code: { text: 'Penicillin anaphylaxis' },
      },
      {
        resourceType: 'MedicationStatement',
        id: 'RX-B',
        status: 'active',
        meta: tagMeta('hospital-b', 'RX-B', 'CURRENT_MEDICATIONS', 'CLINICIAN_RECORDED', '2026-12-22T00:00:00Z', 'hb:rx'),
        medicationCodeableConcept: { text: 'Amlodipine 10 mg' },
        dosage: [{ text: '10 mg once daily' }],
      },
    ],
    { hospitalCode: 'hospital-b', hospitalName: 'Kathmandu Metro Care Hospital' }
  );

  const buckets = {
    BLOOD_GROUP: [...ha.BLOOD_GROUP, ...hb.BLOOD_GROUP],
    ALLERGIES: [...ha.ALLERGIES, ...hb.ALLERGIES],
    CURRENT_MEDICATIONS: [...ha.CURRENT_MEDICATIONS, ...hb.CURRENT_MEDICATIONS],
    PREVIOUS_MAJOR_SURGERIES: [],
    CRITICAL_MEDICAL_CONDITIONS: [],
  };

  const profile = buildPredefinedEmergencyProfile({
    buckets,
    hospitalsStatus: [
      { hospitalCode: 'hospital-a', hospitalName: 'Dhading Valley General Hospital', mapped: true, status: 'OK', itemCount: 3 },
      { hospitalCode: 'hospital-b', hospitalName: 'Kathmandu Metro Care Hospital', mapped: true, status: 'OK', itemCount: 3 },
    ],
    mappedHospitalCount: 2,
  });

  // Blood group latest is Hospital A (2026-12-20, A+), conflict with Hospital B (2026-11-01, O+)
  assert.equal(profile.categories.bloodGroup.primary.value, 'A+');
  assert.equal(profile.categories.bloodGroup.primary.sourceHospital.code, 'hospital-a');
  assert.equal(profile.categories.bloodGroup.hasConflict, true);
  assert.equal(profile.categories.bloodGroup.items.length, 2);
  assert.equal(profile.categories.bloodGroup.items[1].value, 'O+');

  // Allergies latest is Hospital B (2026-12-21, Penicillin anaphylaxis), conflicts with Hospital A "None known"
  assert.equal(profile.categories.allergies.primary.sourceHospital.code, 'hospital-b');
  assert.equal(profile.categories.allergies.hasConflict, true);

  // Medication dosage conflict across Hospital A (5 mg) vs Hospital B (10 mg)
  assert.equal(profile.categories.currentMedications.hasConflict, true);

  // Missing categories honestly marked NOT_RECORDED
  assert.equal(profile.categories.previousMajorSurgeries.status, 'NOT_RECORDED');
  assert.equal(profile.categories.previousMajorSurgeries.displayValue, 'Not recorded');
  assert.equal(profile.categories.criticalMedicalConditions.status, 'NOT_RECORDED');
  assert.equal(profile.partialAvailability, false);
  assert.equal(profile.hasAnyConflict, true);
});

test('offline mapped hospital produces partial availability warning and does not assume no records', () => {
  const profile = buildPredefinedEmergencyProfile({
    buckets: {
      BLOOD_GROUP: [],
      ALLERGIES: [],
      CURRENT_MEDICATIONS: [],
      PREVIOUS_MAJOR_SURGERIES: [],
      CRITICAL_MEDICAL_CONDITIONS: [],
    },
    hospitalsStatus: [
      { hospitalCode: 'hospital-a', hospitalName: 'Dhading Valley General Hospital', mapped: true, status: 'OK', itemCount: 0 },
      {
        hospitalCode: 'hospital-b',
        hospitalName: 'Kathmandu Metro Care Hospital',
        mapped: true,
        status: 'UNAVAILABLE',
        itemCount: 0,
        message: 'Hospital B is offline.',
      },
    ],
    mappedHospitalCount: 2,
  });

  assert.equal(profile.partialAvailability, true);
  assert.equal(profile.categories.bloodGroup.status, 'PARTIAL_UNAVAILABLE');
  assert.match(profile.categories.bloodGroup.displayValue, /offline/i);
  assert.match(profile.warnings[0], /Do NOT assume this hospital has no records/i);
});

test('emergency notification previews contain no sensitive medical details', () => {
  const patientMsg = buildEmergencyNotificationMessage({
    hospitalName: 'Dhading Valley General Hospital',
    accessTimeIso: '2026-12-25T12:00:00Z',
    recipientType: 'PATIENT',
  });
  const contactMsg = buildEmergencyNotificationMessage({
    hospitalName: 'Dhading Valley General Hospital',
    accessTimeIso: '2026-12-25T12:00:00Z',
    recipientType: 'EMERGENCY_CONTACT',
  });

  for (const msg of [patientMsg, contactMsg]) {
    assert.match(msg, /Dhading Valley General Hospital/);
    assert.match(msg, /2026-12-25 12:00 UTC/);
    assert.doesNotMatch(msg, /O\+|A\+|B\+|AB\+|penicillin|amlodipine|losartan|asthma|hypertension/i);
  }
});

test('emergency contact normalization requires name and phone, treats relationship as optional, and ignores legacy text', () => {
  const validWithRel = normalizeEmergencyContactInput({
    name: '  Sunita   Shrestha ',
    relationship: ' Spouse ',
    phone: ' +977-9801003211 ',
    notifyEnabled: true,
  });
  assert.deepEqual(validWithRel, {
    name: 'Sunita Shrestha',
    relationship: 'Spouse',
    phone: '+977-9801003211',
    notifyEnabled: true,
  });

  const validWithoutRel = normalizeEmergencyContactInput({
    name: 'Prem Gurung',
    relationship: '   ',
    phone: '9802004411',
    notifyEnabled: false,
  });
  assert.deepEqual(validWithoutRel, {
    name: 'Prem Gurung',
    relationship: null,
    phone: '9802004411',
    notifyEnabled: false,
  });

  assert.throws(
    () => normalizeEmergencyContactInput({ name: '   ', phone: '+977-9801003211', notifyEnabled: false }),
    (err) => err.code === 'CONTACT_NAME_REQUIRED' && err.status === 400
  );

  assert.throws(
    () => normalizeEmergencyContactInput({ name: 'Sunita Shrestha', phone: '', notifyEnabled: false }),
    (err) => err.code === 'CONTACT_PHONE_REQUIRED' && err.status === 400
  );

  assert.throws(
    () => normalizeEmergencyContactInput({ name: 'Sunita Shrestha', phone: '123', notifyEnabled: false }),
    (err) => err.code === 'INVALID_PHONE' && err.status === 400
  );

  const legacyOnly = formatPatientEmergencyContact(
    {
      emergency_contact: 'Legacy Contact (+977-9801000000)',
      emergency_contact_name: null,
      emergency_contact_relationship: null,
      emergency_contact_phone: null,
      emergency_contact_notify_enabled: true,
    },
    { includeLegacyNote: true }
  );
  assert.equal(legacyOnly.hasContact, false);
  assert.equal(legacyOnly.name, '');
  assert.equal(legacyOnly.phone, '');
  assert.equal(legacyOnly.notifyEnabled, false);
  assert.equal(legacyOnly.legacyTextNote, 'Legacy Contact (+977-9801000000)');
});
