import { useState } from 'react';
import { DEMO_ROLES } from '../features/hospital/hospitalDemoWorkflow.js';

// A simulated persona for this mounted hospital workspace, held in memory.
export function useHospitalDemoSession() {
  const [role, setRole] = useState(null);
  function signIn(nextRole) {
    if (Object.hasOwn(DEMO_ROLES, nextRole)) setRole(nextRole);
  }
  function signOut() { setRole(null); }
  return { role, signIn, signOut };
}
