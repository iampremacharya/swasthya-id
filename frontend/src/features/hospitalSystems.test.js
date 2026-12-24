import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cityCarePatients, cityCareDoctors, cityCareStaff, createCityCarePatient, findCityCarePatient, addCityCareNote,
} from './city-care/cityCareFixtures.js';
import { cityCareApi } from './city-care/cityCareApi.js';
import {
  koshiPatients, koshiClinicians, koshiStaff, createKoshiPatient, findKoshiPatient, addKoshiNote,
} from './koshi-valley/koshiValleyFixtures.js';
import { koshiValleyApi } from './koshi-valley/koshiValleyApi.js';

test('linked patients share a Swasthya ID and have independent local charts', () => {
  for (const swasthyaId of ['SWASTHYA-0001', 'SWASTHYA-0002', 'SWASTHYA-0003']) {
    const city = findCityCarePatient(swasthyaId);
    const koshi = findKoshiPatient(swasthyaId);
    assert.ok(city);
    assert.ok(koshi);
    assert.equal(city.swasthyaId, koshi.swasthyaId);
    assert.equal(city.name, koshi.name);
    assert.notEqual(city.localPatientId, koshi.localPatientId);
    assert.notEqual(city.localNumber, koshi.visitCode);
    assert.ok(city.localNotes.length);
    assert.ok(koshi.encounterNote);
  }
  assert.equal(findCityCarePatient('SWASTHYA-0001').localPatientId, 'CCA-1025');
  assert.equal(findKoshiPatient('SWASTHYA-0001').localPatientId, 'KVM-2089');
});

test('local IDs are unique and cannot be looked up in the other hospital', () => {
  const cityIds = cityCarePatients.map((patient) => patient.localPatientId);
  const koshiIds = koshiPatients.map((patient) => patient.localPatientId);
  assert.equal(new Set(cityIds).size, cityIds.length);
  assert.equal(new Set(koshiIds).size, koshiIds.length);
  for (const id of cityIds) {
    assert.ok(findCityCarePatient(id));
    assert.equal(findKoshiPatient(id), null);
  }
  for (const id of koshiIds) {
    assert.ok(findKoshiPatient(id));
    assert.equal(findCityCarePatient(id), null);
  }
});

test('unlinked patients have local charts and can be searched by local ID', () => {
  const city = findCityCarePatient(' cca-1028 ');
  const koshi = findKoshiPatient(' kvm-2092 ');
  assert.equal(city.swasthyaId, null);
  assert.equal(koshi.swasthyaId, null);
  assert.ok(city.localNotes.length);
  assert.ok(koshi.encounterNote);
  assert.equal(findCityCarePatient(null), null);
  assert.equal(findKoshiPatient(''), null);
});

test('registration assigns a unique local ID without requiring a Swasthya ID', () => {
  const input = { name: 'Synthetic Patient', age: '30', swasthyaId: '' };
  const city = createCityCarePatient(cityCarePatients, input);
  const koshi = createKoshiPatient(koshiPatients, input);
  assert.equal(city.swasthyaId, null);
  assert.equal(koshi.swasthyaId, null);
  assert.notEqual(city.localPatientId, koshi.localPatientId);
  assert.equal(findCityCarePatient(city.localPatientId, [...cityCarePatients, city]), city);
  assert.equal(findKoshiPatient(koshi.localPatientId, [...koshiPatients, koshi]), koshi);
  assert.throws(() => createCityCarePatient(cityCarePatients, { ...input, swasthyaId: 'SWASTHYA-0001' }), /already registered/);
  assert.throws(() => createKoshiPatient(koshiPatients, { ...input, swasthyaId: 'SWASTHYA-0001' }), /already registered/);
});

test('each hospital retains its own team and API placeholders', () => {
  assert.ok(cityCareDoctors.length && cityCareStaff.length);
  assert.ok(koshiClinicians.length && koshiStaff.length);
  assert.notEqual(cityCareApi.baseUrl, koshiValleyApi.baseUrl);
  assert.match(cityCareApi.routes.patient, /city-care\/patients\/:localPatientId/);
  assert.match(koshiValleyApi.routes.patient, /koshi-valley\/patients\/:localPatientId/);
  assert.equal(cityCareApi.integrationStatus, 'placeholder');
  assert.equal(koshiValleyApi.integrationStatus, 'placeholder');
});

test('local care notes can be recorded for newly registered unlinked patients', () => {
  const input = { name: 'Synthetic Patient', age: 30, swasthyaId: null };
  const city = createCityCarePatient(cityCarePatients, input);
  const koshi = createKoshiPatient(koshiPatients, input);
  const note = { title: 'Local follow-up', detail: 'Synthetic care note.' };
  const cityCharts = addCityCareNote([...cityCarePatients, city], city.localPatientId, note);
  const koshiCharts = addKoshiNote([...koshiPatients, koshi], koshi.localPatientId, note);
  assert.equal(findCityCarePatient(city.localPatientId, cityCharts).localNotes[0].detail, note.detail);
  assert.equal(findKoshiPatient(koshi.localPatientId, koshiCharts).additionalNotes[0].summary, note.detail);
  assert.equal(findCityCarePatient(city.localPatientId, cityCharts).swasthyaId, null);
  assert.equal(findKoshiPatient(koshi.localPatientId, koshiCharts).swasthyaId, null);
  assert.equal(cityCarePatients[0].localNotes.length, cityCharts[0].localNotes.length);
  assert.equal(koshiPatients[0], koshiCharts[0]);
});
