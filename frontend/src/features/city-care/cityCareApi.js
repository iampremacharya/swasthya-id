// City Care API boundary. These hospital-local routes are proposed placeholders,
// pending backend/team contract agreement. No routes are implemented here.
const baseUrl = (import.meta.env?.VITE_CITY_CARE_API_URL || '/hms/city-care').replace(/\/$/, '');

export const cityCareApi = {
  baseUrl,
  integrationStatus: 'placeholder',
  routes: {
    patients: 'GET /hms/city-care/patients',
    patient: 'GET /hms/city-care/patients/:localPatientId',
    registerPatient: 'POST /hms/city-care/patients',
    doctors: 'GET /hms/city-care/doctors',
    staff: 'GET /hms/city-care/staff',
  },
};
