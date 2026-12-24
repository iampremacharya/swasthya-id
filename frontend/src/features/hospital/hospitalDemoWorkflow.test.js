import test from 'node:test';
import assert from 'node:assert/strict';
import { canDemoAccess, MAX_DEMO_FILE_BYTES, prepareDemoDocuments, documentsForPatient } from './hospitalDemoWorkflow.js';

const patients = [{ localPatientId: 'CCA-1025' }, { localPatientId: 'CCA-1026' }];
const file = (name, type, size = 100) => ({ name, type, size });

test('demo roles expose only their intended views', () => {
  const views = ['overview', 'patients', 'register', 'clinical', 'documents', 'team'];
  const expected = {
    receptionist: ['overview', 'patients', 'register'],
    doctor: ['overview', 'patients', 'clinical', 'documents'],
    admin: ['overview', 'patients', 'team'],
  };
  for (const [role, allowed] of Object.entries(expected)) {
    assert.deepEqual(views.filter((view) => canDemoAccess(role, view)), allowed);
  }
  assert.equal(canDemoAccess(null, 'patients'), false);
  assert.equal(canDemoAccess('unknown', 'patients'), false);
});

test('accepts supported files through the size limit and reports invalid files', () => {
  const result = prepareDemoDocuments({ hospitalId: 'city-care', localPatientId: 'CCA-1025', patients, files: [
    file('report.pdf', 'application/pdf', MAX_DEMO_FILE_BYTES), file('scan.png', 'image/png'),
    file('photo.jpg', 'image/jpeg'), file('notes.txt', 'text/plain'),
    file('large.pdf', 'application/pdf', MAX_DEMO_FILE_BYTES + 1), file('empty.png', 'image/png', 0),
  ] });
  assert.equal(result.documents.length, 3);
  assert.equal(result.errors.length, 3);
  assert.equal(result.nextId, 4);
  assert.ok(result.documents.every((document) => document.localPatientId === 'CCA-1025' && document.hospitalId === 'city-care'));
});

test('documents require a local patient and remain separated by hospital and patient', () => {
  const invalid = prepareDemoDocuments({ hospitalId: 'city-care', localPatientId: 'KVM-2089', patients, files: [file('a.pdf', 'application/pdf')] });
  assert.equal(invalid.documents.length, 0);
  assert.equal(invalid.errors.length, 1);
  const documents = [
    { hospitalId: 'city-care', localPatientId: 'CCA-1025' },
    { hospitalId: 'city-care', localPatientId: 'CCA-1026' },
    { hospitalId: 'koshi-valley', localPatientId: 'CCA-1025' },
  ];
  assert.deepEqual(documentsForPatient(documents, 'city-care', 'CCA-1025'), [documents[0]]);
  assert.deepEqual(documentsForPatient(documents, 'koshi-valley', 'CCA-1025'), [documents[2]]);
});
