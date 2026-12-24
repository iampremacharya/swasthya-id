import { useEffect, useState } from 'react';
import { hospitalApi } from '../services/hospitalApi.js';

const demoEnabled = import.meta.env?.VITE_HOSPITAL_DEMO_DATA === 'true';

export function sessionUser(payload) {
  return payload?.user || payload?.session?.user || payload?.session || payload || null;
}

export function useHospitalSession() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (demoEnabled) {
      setLoading(false);
      return undefined;
    }
    let active = true;
    hospitalApi.session().then((payload) => {
      if (active) {
        const current = sessionUser(payload);
        setUser(current?.role === 'doctor' ? current : null);
      }
    }).catch((err) => {
      if (active && err.status !== 401 && err.status !== 403) setError(err.message);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function login(username, password) {
    setError('');
    await hospitalApi.login(username, password);
    // Confirm the server session and role before entering the hospital workspace.
    const current = sessionUser(await hospitalApi.session());
    if (current?.role !== 'doctor') throw new Error('This workspace requires a doctor account.');
    setUser(current);
  }

  async function logout() {
    await hospitalApi.logout();
    setUser(null);
    setError('');
  }

  return { user, loading, error, login, logout };
}
