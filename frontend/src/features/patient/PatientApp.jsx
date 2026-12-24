import { useState } from 'react';
import PortalLogin from '../portal/PortalLogin.jsx';
import PartnerDashboard from '../portal/PartnerDashboard.jsx';
import PatientDashboard from './PatientDashboard.jsx';
import { patientDemo } from './patientDemoData.js';
import { providerDemo } from '../portal/portalDemoData.js';

// The standalone preview supplies fixtures. The integration layer can supply the
// authenticated session and authorized data to the same dashboard components.
export default function PatientApp() {
  const [role, setRole] = useState(null);
  if (!role) return <PortalLogin onLogin={({ role: selectedRole }) => setRole(selectedRole)}/>;
  if (role !== 'patient') return <PartnerDashboard role={role} data={providerDemo} onSignOut={() => setRole(null)}/>;
  return <PatientDashboard data={patientDemo} onSignOut={() => setRole(null)}/>;
}
