// Temporary synthetic fixtures for UI development only. Never used as a fallback
// after an API denial and never used to establish a session or authorize records.
export const hospitalDemoEnabled = import.meta.env?.VITE_HOSPITAL_DEMO_DATA === 'true';

const patients = [
  { demoId: 'DEMO-NHI-0001', displayName: 'Aarav Sharma' },
  { demoId: 'DEMO-NHI-0002', displayName: 'Mira Karki' },
];

export function findDemoPatient(demoId) {
  return patients.find((patient) => patient.demoId === demoId) || null;
}
