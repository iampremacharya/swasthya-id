import { Activity, FileText, Stethoscope } from 'lucide-react';

// Synthetic fixtures for the standalone preview. Replace with authorized API responses during integration.
export const patientDemo = {
  profile: { name: 'Asha Shrestha', id: 'DEMO-NHI-0001', initials: 'AS' },
  records: [
    { date: '18 Dec 2026', type: 'Consultation', title: 'Routine follow-up', detail: 'Dr. Anika Sharma · Hospital A', icon: Stethoscope },
    { date: '12 Dec 2026', type: 'Lab report', title: 'Complete blood count', detail: 'Pathology · Hospital A', icon: Activity },
    { date: '04 Dec 2026', type: 'Prescription', title: 'Vitamin D supplement', detail: 'Dr. Anika Sharma · Hospital A', icon: FileText },
  ],
  uploads: [
    { title: 'Home blood pressure log', detail: 'Added by you · 20 Dec 2026' },
    { title: 'Vaccination card photo', detail: 'Added by you · 03 Nov 2026' },
  ],
  sources: [
    { name: 'Valley General Hospital', count: '3 record groups', items: 'Consultations · Lab reports · Prescriptions' },
    { name: 'Himal Care Hospital', count: '1 record group', items: 'Imaging report' },
  ],
  requests: [
    { id: 1, hospital: 'Himal Care Hospital', doctor: 'Dr. Rohan Karki', purpose: 'Continuity of care', scope: 'Consultations, lab reports', expires: 'Expires in 7 days' },
  ],
};
