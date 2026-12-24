// Display rules for the synthetic demo interface. These rules do not authenticate users.
export const DEMO_ROLES = {
  receptionist: { label: 'Receptionist', views: ['overview', 'patients', 'register'] },
  doctor: { label: 'Doctor', views: ['overview', 'patients', 'clinical', 'documents'] },
  admin: { label: 'Hospital Admin', views: ['overview', 'patients', 'team'] },
};

export function canDemoAccess(role, view) {
  return Boolean(DEMO_ROLES[role]?.views.includes(view));
}

export const MAX_DEMO_FILE_BYTES = 10 * 1024 * 1024;
export const DEMO_FILE_TYPES = ['application/pdf', 'image/png', 'image/jpeg'];

export function prepareDemoDocuments({ hospitalId, localPatientId, patients, files, nextId = 1 }) {
  const documents = [];
  const errors = [];
  if (!['city-care', 'koshi-valley'].includes(hospitalId) ||
      !patients.some((patient) => patient.localPatientId === localPatientId)) {
    return { documents, errors: ['Select a patient from this hospital first.'], nextId };
  }
  for (const file of Array.from(files)) {
    if (!DEMO_FILE_TYPES.includes(file.type)) {
      errors.push(`${file.name}: only PDF, PNG and JPEG files are supported.`);
    } else if (!Number.isFinite(file.size) || file.size <= 0 || file.size > MAX_DEMO_FILE_BYTES) {
      errors.push(`${file.name}: choose a nonempty file of 10 MB or less.`);
    } else {
      documents.push({ id: `${hospitalId}-doc-${nextId++}`, hospitalId, localPatientId, name: file.name, type: file.type, size: file.size, file });
    }
  }
  return { documents, errors, nextId };
}

export function documentsForPatient(documents, hospitalId, localPatientId) {
  return documents.filter((document) => document.hospitalId === hospitalId && document.localPatientId === localPatientId);
}
