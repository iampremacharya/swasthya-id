// Fictional, Koshi Valley-local records. The local field names and clinical
// details are deliberately hospital-specific and are never imported by City Care.
export const koshiPatients = [
  {
    swasthyaId: 'SWASTHYA-0001', localPatientId: 'KVM-2089', name: 'Aarav Sharma', years: 34, gender: 'M',
    careUnit: 'Heart desk', queueState: 'Review', visitCode: 'KV-OP-7712',
    arrivalWindow: '08:45', clinician: 'Dr. Prakash Bista',
    encounterNote: { heading: 'Follow-up review', summary: 'Patient returned for routine cardiac follow-up.', observations: 'BP 126/80 · Pulse 74 bpm' },
    homePlan: 'Clinic review in two weeks.',
  },
  {
    swasthyaId: 'SWASTHYA-0002', localPatientId: 'KVM-2090', name: 'Mira Karki', years: 28, gender: 'F',
    careUnit: 'Family clinic', queueState: 'Waiting', visitCode: 'KV-OP-7720',
    arrivalWindow: '09:15', clinician: 'Dr. Kabita Limbu',
    encounterNote: { heading: 'Family clinic intake', summary: 'Initial consultation notes recorded in the Koshi Valley system.', observations: 'BP 116/76 · Pulse 78 bpm' },
    homePlan: 'Return if symptoms change.',
  },
  {
    swasthyaId: 'SWASTHYA-0003', localPatientId: 'KVM-2091', name: 'Nima Gurung', years: 46, gender: 'M',
    careUnit: 'Mobility clinic', queueState: 'Scheduled', visitCode: 'KV-OP-7654',
    arrivalWindow: '11:30', clinician: 'Dr. Sunil Koirala',
    encounterNote: { heading: 'Mobility assessment', summary: 'Range-of-motion assessment in progress.', observations: 'Follow-up measurements due today' },
    homePlan: 'Mobility review at next visit.',
  },
  {
    swasthyaId: null, localPatientId: 'KVM-2092', name: 'Rina Rai', years: 39, gender: 'F',
    careUnit: 'Family clinic', queueState: 'Waiting', visitCode: 'KV-OP-7731',
    arrivalWindow: '12:15', clinician: 'Dr. Kabita Limbu',
    encounterNote: { heading: 'Local clinic intake', summary: 'Patient registered at Koshi Valley for a local visit.', observations: 'Intake recorded' },
    homePlan: 'Clinic review as scheduled.',
  },
];

export const koshiClinicians = [
  { id: 'kv-c-01', name: 'Dr. Prakash Bista', speciality: 'Cardiology', roster: 'Morning round' },
  { id: 'kv-c-02', name: 'Dr. Kabita Limbu', speciality: 'Family medicine', roster: 'Clinic desk 2' },
  { id: 'kv-c-03', name: 'Dr. Sunil Koirala', speciality: 'Orthopaedics', roster: 'Mobility unit' },
];

export const koshiStaff = [
  { id: 'kv-t-01', name: 'Sushma Poudel', responsibility: 'Ward coordination', station: 'East wing' },
  { id: 'kv-t-02', name: 'Milan Yadav', responsibility: 'Patient reception', station: 'Main desk' },
  { id: 'kv-t-03', name: 'Sabina Sherpa', responsibility: 'Diagnostics support', station: 'Lab annex' },
];

export function findKoshiPatient(identifier, patients = koshiPatients) {
  const id = typeof identifier === 'string' ? identifier.trim().toUpperCase() : '';
  return id ? patients.find((patient) => patient.localPatientId === id || patient.swasthyaId === id) || null : null;
}

// Koshi Valley assigns its own local ID when registering a synthetic chart.
export function createKoshiPatient(patients, { name, age, swasthyaId }) {
  const identity = swasthyaId?.trim().toUpperCase() || null;
  if (!name?.trim() || age === '' || !Number.isInteger(Number(age)) || Number(age) < 0 || Number(age) > 120) {
    throw new Error('Enter a patient name and a valid age.');
  }
  if (identity && !/^SWASTHYA-\d{4,}$/.test(identity)) throw new Error('Use a format such as SWASTHYA-0001 or leave the field empty.');
  if (identity && findKoshiPatient(identity, patients)) throw new Error('This Swasthya ID is already registered at Koshi Valley.');
  const next = Math.max(2088, ...patients.map((patient) => Number(patient.localPatientId.replace('KVM-', '')) || 0)) + 1;
  return {
    localPatientId: `KVM-${next}`, swasthyaId: identity, name: name.trim(), years: Number(age), gender: 'Not recorded',
    careUnit: 'Family clinic', queueState: 'Registered', visitCode: null, arrivalWindow: '—',
    clinician: 'Unassigned', encounterNote: null, homePlan: null,
  };
}

export function addKoshiNote(patients, localPatientId, { title, detail }) {
  return patients.map((patient) => patient.localPatientId !== localPatientId ? patient : {
    ...patient,
    additionalNotes: [...(patient.additionalNotes || []), {
      id: `${localPatientId}-note-${(patient.additionalNotes?.length || 0) + 1}`,
      heading: title, summary: detail, observations: 'Local demo note',
    }],
  });
}
