// Koshi Valley API boundary. These proposed routes need backend/team agreement.
// The client and fixtures stay isolated from City Care Hospital.
const baseUrl = (import.meta.env?.VITE_KOSHI_VALLEY_API_URL || '/hms/koshi-valley').replace(/\/$/, '');

export const koshiValleyApi = {
  baseUrl,
  integrationStatus: 'placeholder',
  routes: {
    patients: 'GET /hms/koshi-valley/patients',
    patient: 'GET /hms/koshi-valley/patients/:localPatientId',
    registerPatient: 'POST /hms/koshi-valley/patients',
    clinicians: 'GET /hms/koshi-valley/clinicians',
    staff: 'GET /hms/koshi-valley/staff',
    schedule: 'GET /hms/koshi-valley/schedule',
  },
};
