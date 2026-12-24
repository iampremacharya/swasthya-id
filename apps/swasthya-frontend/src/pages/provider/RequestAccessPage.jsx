import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Search, Send, ShieldAlert } from 'lucide-react';
import { CATEGORY_OPTIONS, DURATION_OPTIONS, api } from '../../services/api.js';

export function RequestAccessPage() {
  const navigate = useNavigate();
  const [swasthyaId, setSwasthyaId] = useState('SW-10001');
  const [patient, setPatient] = useState(null);
  const [lookupError, setLookupError] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);

  const [sources, setSources] = useState(['swasthya_id', 'hospital-a', 'hospital-b']);
  const [categories, setCategories] = useState(['DIAGNOSIS', 'LAB_REPORT', 'PRESCRIPTION']);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [purpose, setPurpose] = useState('Cross-hospital review of prior diagnoses, labs, and prescriptions for current consultation.');
  const [submitError, setSubmitError] = useState('');
  const [submitBusy, setSubmitBusy] = useState(false);

  async function searchPatient(e) {
    e.preventDefault();
    setLookupError('');
    setPatient(null);
    setLookupBusy(true);
    try {
      const data = await api(`/api/providers/patients/${encodeURIComponent(swasthyaId.trim().toUpperCase())}`);
      setPatient(data);
      const mapped = data.availableSources.filter((s) => s.mapped).map((s) => s.code);
      setSources(mapped.length ? mapped : ['swasthya_id']);
    } catch (err) {
      setLookupError(err.message);
    } finally {
      setLookupBusy(false);
    }
  }

  const toggle = (list, setList, val) => {
    setList(list.includes(val) ? list.filter((i) => i !== val) : [...list, val]);
  };

  async function submitRequest(e) {
    e.preventDefault();
    setSubmitError('');
    setSubmitBusy(true);
    try {
      const created = await api('/api/share-sessions/provider-request', {
        method: 'POST',
        body: JSON.stringify({
          swasthyaId: patient.swasthyaId,
          sources,
          categories,
          dateFrom: dateFrom || null,
          dateTo: dateTo || null,
          durationMinutes: Number(durationMinutes),
          purpose,
        }),
      });
      navigate(`/provider/sessions/${created.sessionId}`);
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setSubmitBusy(false);
    }
  }

  return (
    <div className="sw-stack">
      <div>
        <span className="sw-badge sw-badge-mint" style={{ marginBottom: 6 }}>Flow B — Hospital / Doctor-Initiated</span>
        <h1 style={{ fontSize: 25 }}>Search Patient & Request Record Access</h1>
        <p className="sw-muted" style={{ margin: '4px 0 0' }}>
          Search strictly by Swasthya ID (never by name alone). Submitting a request sends an OTP and notification to the patient.
        </p>
      </div>

      <form className="sw-card" onSubmit={searchPatient}>
        <div className="sw-row" style={{ alignItems: 'flex-end' }}>
          <div className="sw-field" style={{ flex: 1, minWidth: 220, marginBottom: 0 }}>
            <label htmlFor="lookup-sw-id">Patient Swasthya ID</label>
            <input
              id="lookup-sw-id"
              value={swasthyaId}
              onChange={(e) => setSwasthyaId(e.target.value)}
              placeholder="e.g. SW-10001"
              required
            />
          </div>
          <button type="submit" className="sw-btn sw-btn-primary" disabled={lookupBusy}>
            <Search size={16} /> {lookupBusy ? 'Searching...' : 'Search Patient'}
          </button>
        </div>
        <div className="sw-muted" style={{ marginTop: 8 }}>
          Demo IDs: <code>SW-10001</code> (Hospital A + B), <code>SW-10002</code> (Hospital A only), <code>SW-10003</code> (Hospital B only), <code>SW-10004</code> (Hospital A + B)
        </div>
      </form>

      {lookupError && <div className="sw-alert sw-alert-danger">{lookupError}</div>}

      {patient && (
        <form className="sw-card sw-stack" onSubmit={submitRequest}>
          <div className="sw-alert sw-alert-warn">
            <ShieldAlert size={18} style={{ flexShrink: 0 }} />
            <div>
              <strong>{patient.displayName} ({patient.swasthyaId})</strong> — Birth Year: {patient.birthYear}, Gender: {patient.gender}.
              <div style={{ marginTop: 2 }}>{patient.notice}</div>
            </div>
          </div>

          <div>
            <h2 style={{ fontSize: 16, marginBottom: 8 }}>1. Select Required Record Sources</h2>
            <div className="sw-grid-3">
              {patient.availableSources.map((src) => (
                <label key={src.code} className={`sw-check-card ${sources.includes(src.code) ? 'selected' : ''}`}>
                  <input type="checkbox" checked={sources.includes(src.code)} onChange={() => toggle(sources, setSources, src.code)} />
                  <div>
                    <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
                      <Building2 size={14} /> {src.name}
                    </div>
                    <div className="sw-muted">{src.mapped ? 'Verified mapping available' : 'No verified mapping'}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div>
            <h2 style={{ fontSize: 16, marginBottom: 8 }}>2. Select Record Categories</h2>
            <div className="sw-grid-3">
              {CATEGORY_OPTIONS.map((c) => (
                <label key={c.code} className={`sw-check-card ${categories.includes(c.code) ? 'selected' : ''}`}>
                  <input type="checkbox" checked={categories.includes(c.code)} onChange={() => toggle(categories, setCategories, c.code)} />
                  <div>
                    <div style={{ fontWeight: 600 }}>{c.label}</div>
                    <div className="sw-muted">FHIR {c.fhir}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div className="sw-grid-3">
            <div className="sw-field" style={{ marginBottom: 0 }}>
              <label htmlFor="req-from">Date From (optional)</label>
              <input id="req-from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </div>
            <div className="sw-field" style={{ marginBottom: 0 }}>
              <label htmlFor="req-to">Date To (optional)</label>
              <input id="req-to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </div>
            <div className="sw-field" style={{ marginBottom: 0 }}>
              <label htmlFor="req-dur">Requested Duration</label>
              <select id="req-dur" value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))}>
                {DURATION_OPTIONS.map((d) => <option key={d.minutes} value={d.minutes}>{d.label}</option>)}
              </select>
            </div>
          </div>

          <div className="sw-field" style={{ marginBottom: 0 }}>
            <label htmlFor="req-purpose">Clinical Purpose / Reason (shown to patient)</label>
            <textarea id="req-purpose" rows={3} minLength={5} value={purpose} onChange={(e) => setPurpose(e.target.value)} required />
          </div>

          {submitError && <div className="sw-alert sw-alert-danger">{submitError}</div>}

          <div>
            <button type="submit" className="sw-btn sw-btn-mint" disabled={submitBusy || sources.length === 0 || categories.length === 0}>
              <Send size={16} /> {submitBusy ? 'Sending Request...' : 'Submit Access Request & Trigger OTP'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
