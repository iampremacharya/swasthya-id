import { useEffect, useRef, useState } from 'react';
import { hospitalApi } from '../services/hospitalApi.js';
import { findDemoPatient, hospitalDemoEnabled } from '../services/hospitalDemoData.js';

export function normalizeDemoId(value) {
  return value.trim().toUpperCase();
}

export function usePatientSearch() {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);

  async function search(value) {
    controller.current?.abort();
    setResult(null);
    setError('');
    setLoading(false);
    const id = normalizeDemoId(value);
    if (!/^DEMO-NHI-\d{4}$/.test(id)) {
      setError('Enter a fictional ID in the format DEMO-NHI-0001.');
      return;
    }
    if (hospitalDemoEnabled) {
      const patient = findDemoPatient(id);
      if (patient) setResult(patient);
      else setError('No matching synthetic patient was found.');
      return;
    }
    const current = new AbortController();
    controller.current = current;
    setLoading(true);
    try {
      const payload = await hospitalApi.patientSummary(id, current.signal);
      if (!current.signal.aborted) setResult(payload?.patient || payload?.summary || payload);
    } catch (err) {
      if (!current.signal.aborted) setError(err.status === 404 ? 'No matching patient was found.' : err.message);
    } finally {
      if (!current.signal.aborted) setLoading(false);
    }
  }
  return { result, error, loading, search };
}
