// Fictional preview data. Supply authorized backend results at the integration boundary.
export const providerDemo = {
  profiles: {
    doctor: { name: 'Dr. Rohan Karki' },
    hospital: { name: 'Himal Care Hospital' },
  },
  patient: { name: 'Asha Shrestha', id: 'DEMO-NHI-0001' },
  sources: [
    { id: 'a', name: 'Valley General Hospital', categories: 'Consultations, lab reports, prescriptions' },
    { id: 'b', name: 'Himal Care Hospital', categories: 'Imaging reports' },
  ],
};
