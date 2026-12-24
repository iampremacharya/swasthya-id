// Fictional, City Care-local records for UI development. This data is independent
// of Koshi Valley fixtures and is not sourced from the Swasthya ID platform.
export const cityCarePatients = [
  {
    swasthyaId: 'SWASTHYA-0001', localPatientId: 'CCA-1025', name: 'Aarav Sharma', age: 34, sex: 'Male',
    department: 'Cardiology', visitStatus: 'In clinic', doctorId: 'cc-d-01',
    localNumber: 'CC-OPD-2048', lastVisit: 'Today, 9:20 AM',
    localNotes: [
      { time: 'Today · 9:20 AM', title: 'Cardiology follow-up', detail: 'Routine review. Blood pressure recorded at 128/82 mmHg.' },
      { time: '12 Dec 2026', title: 'Outpatient consultation', detail: 'Follow-up visit scheduled in two weeks.' },
    ],
  },
  {
    swasthyaId: 'SWASTHYA-0002', localPatientId: 'CCA-1026', name: 'Mira Karki', age: 28, sex: 'Female',
    department: 'General Medicine', visitStatus: 'Checked in', doctorId: 'cc-d-02',
    localNumber: 'CC-OPD-2051', lastVisit: 'Today, 10:05 AM',
    localNotes: [
      { time: 'Today · 10:05 AM', title: 'Medicine clinic check-in', detail: 'Waiting for the scheduled outpatient consultation.' },
    ],
  },
  {
    swasthyaId: 'SWASTHYA-0003', localPatientId: 'CCA-1027', name: 'Nima Gurung', age: 46, sex: 'Male',
    department: 'Orthopaedics', visitStatus: 'Appointment', doctorId: 'cc-d-03',
    localNumber: 'CC-OPD-1986', lastVisit: 'Yesterday, 2:40 PM',
    localNotes: [
      { time: 'Yesterday · 2:40 PM', title: 'Orthopaedic review', detail: 'Mobility assessment documented in City Care local notes.' },
    ],
  },
  {
    swasthyaId: null, localPatientId: 'CCA-1028', name: 'Puja Basnet', age: 31, sex: 'Female',
    department: 'General Medicine', visitStatus: 'Checked in', doctorId: 'cc-d-02',
    localNumber: 'CC-OPD-2062', lastVisit: 'Today, 11:10 AM',
    localNotes: [
      { time: 'Today · 11:10 AM', title: 'Clinic intake', detail: 'Patient registered at City Care for a local consultation.' },
    ],
  },
];

export const cityCareDoctors = [
  { id: 'cc-d-01', name: 'Dr. Anisha Rai', role: 'Consultant cardiologist', department: 'Cardiology', hours: '09:00 – 16:00' },
  { id: 'cc-d-02', name: 'Dr. Sagar Thapa', role: 'General physician', department: 'General Medicine', hours: '08:00 – 15:00' },
  { id: 'cc-d-03', name: 'Dr. Rojina Shrestha', role: 'Orthopaedic surgeon', department: 'Orthopaedics', hours: '10:00 – 17:00' },
];

export const cityCareStaff = [
  { id: 'cc-s-01', name: 'Pratima K.C.', role: 'Nursing lead', unit: 'Outpatient services' },
  { id: 'cc-s-02', name: 'Bibek Adhikari', role: 'Front desk coordinator', unit: 'Patient reception' },
  { id: 'cc-s-03', name: 'Anju Tamang', role: 'Laboratory technician', unit: 'Diagnostics' },
];

export function findCityCarePatient(identifier, patients = cityCarePatients) {
  const id = typeof identifier === 'string' ? identifier.trim().toUpperCase() : '';
  return id ? patients.find((patient) => patient.localPatientId === id || patient.swasthyaId === id) || null : null;
}

// Creates a synthetic City Care chart in memory. Swasthya IDs are supplied
// optionally; only the hospital-local ID is generated here.
export function createCityCarePatient(patients, { name, age, swasthyaId }) {
  const identity = swasthyaId?.trim().toUpperCase() || null;
  if (!name?.trim() || age === '' || !Number.isInteger(Number(age)) || Number(age) < 0 || Number(age) > 120) {
    throw new Error('Enter a patient name and a valid age.');
  }
  if (identity && !/^SWASTHYA-\d{4,}$/.test(identity)) throw new Error('Use a format such as SWASTHYA-0001 or leave the field empty.');
  if (identity && findCityCarePatient(identity, patients)) throw new Error('This Swasthya ID is already registered at City Care.');
  const next = Math.max(1024, ...patients.map((patient) => Number(patient.localPatientId.replace('CCA-', '')) || 0)) + 1;
  return {
    localPatientId: `CCA-${next}`, swasthyaId: identity, name: name.trim(), age: Number(age), sex: 'Not recorded',
    department: 'General Medicine', visitStatus: 'Registered', doctorId: null,
    localNumber: null, lastVisit: 'No visits yet', localNotes: [],
  };
}

export function addCityCareNote(patients, localPatientId, { title, detail }) {
  return patients.map((patient) => patient.localPatientId !== localPatientId ? patient : {
    ...patient,
    localNotes: [...patient.localNotes, { id: `${localPatientId}-note-${patient.localNotes.length + 1}`, time: 'Current demo session', title, detail }],
  });
}
