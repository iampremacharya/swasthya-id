import React, { useEffect, useState } from 'react';
import { Activity, Building2, ClipboardList, Database, LogOut, Plus, ShieldCheck, FlaskConical } from 'lucide-react';

async function apiFetch(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.error?.message || `HTTP ${res.status}`);
  }
  return body.data;
}

export default function App() {
  const [auth, setAuth] = useState(null);
  const [checking, setChecking] = useState(true);
  const [username, setUsername] = useState('dr.bhattarai');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [overview, setOverview] = useState(null);
  const [fhirMeta, setFhirMeta] = useState(null);
  const [patients, setPatients] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [chart, setChart] = useState(null);
  const [tab, setTab] = useState('visits');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [visitForm, setVisitForm] = useState({ deptName: 'General Medicine', visitType: 'OPD', chiefComplaint: '', clinicalNotes: '' });
  const [labForm, setLabForm] = useState({ testCode: 'SYN-CBC-WBC', testName: '', resultNumeric: '', resultUnit: '', referenceRange: '', abnormalFlag: 'NORMAL' });

  useEffect(() => {
    apiFetch('/api/hms/auth/me')
      .then((data) => setAuth(data))
      .catch(() => setAuth(null))
      .finally(() => setChecking(false));
    fetch('/fhir/metadata').then((r) => r.json()).then(setFhirMeta).catch(() => {});
  }, []);

  useEffect(() => {
    if (!auth) return;
    Promise.all([apiFetch('/api/hms/overview'), apiFetch('/api/hms/patients')])
      .then(([ov, pts]) => {
        setOverview(ov);
        setPatients(pts);
        if (pts.length && !selectedId) setSelectedId(pts[0].local_patient_id);
      })
      .catch((err) => setError(err.message));
  }, [auth]);

  useEffect(() => {
    if (!auth || !selectedId) return;
    apiFetch(`/api/hms/patients/${encodeURIComponent(selectedId)}`)
      .then(setChart)
      .catch((err) => setError(err.message));
  }, [auth, selectedId]);

  async function handleLogin(e) {
    e.preventDefault();
    setLoginError('');
    try {
      const data = await apiFetch('/api/hms/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setAuth(data);
    } catch (err) {
      setLoginError(err.message);
    }
  }

  async function handleLogout() {
    await apiFetch('/api/hms/auth/logout', { method: 'POST' }).catch(() => {});
    setAuth(null);
    setChart(null);
    setPassword('');
  }

  async function submitVisit(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/hms/visits', {
        method: 'POST',
        body: JSON.stringify({ localPatientId: selectedId, ...visitForm }),
      });
      setVisitForm({ deptName: 'General Medicine', visitType: 'OPD', chiefComplaint: '', clinicalNotes: '' });
      const updated = await apiFetch(`/api/hms/patients/${encodeURIComponent(selectedId)}`);
      setChart(updated);
      setOverview(await apiFetch('/api/hms/overview'));
      setNotice('New visit saved to swasthya_hospital_a database.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function submitLab(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/hms/labs', {
        method: 'POST',
        body: JSON.stringify({
          localPatientId: selectedId,
          testCode: labForm.testCode,
          testName: labForm.testName,
          resultNumeric: labForm.resultNumeric ? Number(labForm.resultNumeric) : null,
          resultUnit: labForm.resultUnit,
          referenceRange: labForm.referenceRange,
          abnormalFlag: labForm.abnormalFlag,
        }),
      });
      setLabForm({ testCode: 'SYN-CBC-WBC', testName: '', resultNumeric: '', resultUnit: '', referenceRange: '', abnormalFlag: 'NORMAL' });
      const updated = await apiFetch(`/api/hms/patients/${encodeURIComponent(selectedId)}`);
      setChart(updated);
      setOverview(await apiFetch('/api/hms/overview'));
      setNotice('New lab report saved to swasthya_hospital_a database.');
    } catch (err) {
      setError(err.message);
    }
  }

  if (checking) {
    return <div style={{ padding: 40, fontFamily: 'Inter, sans-serif' }}>Loading Hospital A HMS...</div>;
  }

  if (!auth) {
    return (
      <div className="ha-login-shell">
        <div className="ha-login-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
            <div className="ha-brand-mark"><Building2 size={20} /></div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 18, color: '#16324f' }}>Dhading Valley General Hospital</div>
              <div style={{ fontSize: 12, color: '#5b6b7d' }}>Hospital A Independent HMS · Port 5174 → API 4101</div>
            </div>
          </div>
          <p style={{ fontSize: 13, color: '#5b6b7d', marginTop: 0 }}>
            Standalone hospital management system backed exclusively by PostgreSQL database <code>swasthya_hospital_a</code>.
            FHIR Adapter A runs inside Backend A (<code>/fhir/*</code>) for authorized interoperability requests.
          </p>
          {loginError && (
            <div className="ha-badge ha-badge-err" style={{ width: '100%', borderRadius: 5, padding: '8px 10px', marginBottom: 12 }}>
              {loginError}
            </div>
          )}
          <form onSubmit={handleLogin}>
            <div className="ha-field">
              <label htmlFor="ha-user">HMS Staff Username</label>
              <input id="ha-user" value={username} onChange={(e) => setUsername(e.target.value)} required />
            </div>
            <div className="ha-field">
              <label htmlFor="ha-pass">Password</label>
              <input id="ha-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Local demo password" required />
            </div>
            <button type="submit" className="ha-btn ha-btn-primary" style={{ width: '100%', justifyContent: 'center', padding: 10 }}>
              Sign In to Hospital A HMS
            </button>
          </form>
          <div style={{ marginTop: 16, padding: 10, background: '#f7f9fc', border: '1px solid #d5dde7', borderRadius: 5, fontSize: 12, color: '#5b6b7d' }}>
            Synthetic Demo Account: <code>dr.bhattarai</code> (password in <code>docs/DEMO_GUIDE.md</code>)
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <header className="ha-topbar">
        <div className="ha-brand">
          <div className="ha-brand-mark"><Building2 size={20} /></div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 16 }}>{auth.hospital.name}</div>
            <div style={{ fontSize: 12, opacity: 0.85 }}>Hospital A HMS · {auth.hospital.city} · MRN Schema (Relational)</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{ textAlign: 'right', fontSize: 12 }}>
            <div style={{ fontWeight: 600 }}>{auth.staff.fullName}</div>
            <div style={{ opacity: 0.8 }}>{auth.staff.role} · {auth.staff.department}</div>
          </div>
          <button className="ha-btn ha-btn-outline" onClick={handleLogout}><LogOut size={14} /> Sign Out</button>
        </div>
      </header>

      <div className="ha-subnav">
        <span className="ha-badge ha-badge-blue"><Database size={12} style={{ marginRight: 4 }} /> DB: swasthya_hospital_a</span>
        <span className="ha-badge ha-badge-ok"><ShieldCheck size={12} style={{ marginRight: 4 }} /> FHIR Adapter A: {fhirMeta ? `R4 Subset (${fhirMeta.fhirVersion})` : 'Active'}</span>
        <span>Backend API: <code>:4101</code> · Independent from Hospital B & Swasthya ID</span>
      </div>

      <main className="ha-main">
        {error && <div className="ha-badge ha-badge-err" style={{ width: '100%', padding: '10px 14px', borderRadius: 6, marginBottom: 14 }}>{error}</div>}
        {notice && <div className="ha-badge ha-badge-ok" style={{ width: '100%', padding: '10px 14px', borderRadius: 6, marginBottom: 14 }}>{notice}</div>}

        {overview && (
          <div className="ha-kpi-row">
            <div className="ha-kpi"><div className="ha-kpi-label">Patient Master</div><div className="ha-kpi-value">{overview.counts.patients}</div></div>
            <div className="ha-kpi"><div className="ha-kpi-label">Visit History</div><div className="ha-kpi-value">{overview.counts.visits}</div></div>
            <div className="ha-kpi"><div className="ha-kpi-label">Lab Reports</div><div className="ha-kpi-value">{overview.counts.labReports}</div></div>
            <div className="ha-kpi"><div className="ha-kpi-label">Imaging Studies</div><div className="ha-kpi-value">{overview.counts.imaging}</div></div>
            <div className="ha-kpi"><div className="ha-kpi-label">Prescriptions</div><div className="ha-kpi-value">{overview.counts.prescriptions}</div></div>
          </div>
        )}

        <div className="ha-grid">
          <aside className="ha-panel">
            <div className="ha-panel-header">
              <span>Local Patient Register</span>
              <span className="ha-badge ha-badge-blue">patient_master</span>
            </div>
            <div>
              {patients.map((p) => (
                <button
                  key={p.local_patient_id}
                  className={`ha-patient-row ${selectedId === p.local_patient_id ? 'active' : ''}`}
                  onClick={() => setSelectedId(p.local_patient_id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ color: '#16324f' }}>{p.full_name}</strong>
                    <code style={{ fontSize: 12, color: '#235d93', fontWeight: 700 }}>{p.local_patient_id}</code>
                  </div>
                  <div style={{ fontSize: 12, color: '#5b6b7d', marginTop: 4 }}>
                    {p.sex} · Blood {p.blood_type} · {p.municipality}
                  </div>
                  <div style={{ fontSize: 11, color: '#5b6b7d', marginTop: 4 }}>
                    {p.visit_count} visits · {p.lab_count} lab reports
                  </div>
                </button>
              ))}
            </div>
          </aside>

          <section className="ha-panel">
            {!chart ? (
              <div style={{ padding: 32, color: '#5b6b7d' }}>Select a patient from the register.</div>
            ) : (
              <>
                <div className="ha-panel-header">
                  <div>
                    <div style={{ fontSize: 16 }}>{chart.patient.full_name} <code style={{ marginLeft: 8, fontSize: 13 }}>{chart.patient.local_patient_id}</code></div>
                    <div style={{ fontSize: 12, fontWeight: 400, color: '#5b6b7d', marginTop: 2 }}>
                      DOB: {String(chart.patient.dob).slice(0, 10)} · {chart.patient.district} · Allergies: {chart.patient.allergies_text || 'None'}
                    </div>
                  </div>
                  <span className="ha-badge ha-badge-warn">Synthetic Demo Data</span>
                </div>

                <div className="ha-tabs">
                  <button className={`ha-tab ${tab === 'visits' ? 'active' : ''}`} onClick={() => setTab('visits')}>Visits ({chart.visits.length})</button>
                  <button className={`ha-tab ${tab === 'diagnoses' ? 'active' : ''}`} onClick={() => setTab('diagnoses')}>Diagnoses ({chart.diagnoses.length})</button>
                  <button className={`ha-tab ${tab === 'labs' ? 'active' : ''}`} onClick={() => setTab('labs')}>Lab Reports ({chart.labs.length})</button>
                  <button className={`ha-tab ${tab === 'imaging' ? 'active' : ''}`} onClick={() => setTab('imaging')}>Imaging ({chart.imaging.length})</button>
                  <button className={`ha-tab ${tab === 'rx' ? 'active' : ''}`} onClick={() => setTab('rx')}>Prescriptions ({chart.prescriptions.length})</button>
                </div>

                <div style={{ padding: 16 }}>
                  {tab === 'visits' && (
                    <>
                      <table className="ha-table">
                        <thead><tr><th>Visit ID</th><th>Date</th><th>Dept / Type</th><th>Complaint</th><th>Notes</th></tr></thead>
                        <tbody>
                          {chart.visits.map((v) => (
                            <tr key={v.visit_id}>
                              <td><code>{v.visit_id}</code></td>
                              <td>{new Date(v.visit_date).toLocaleDateString()}</td>
                              <td>{v.dept_name}<br /><span className="ha-badge ha-badge-blue">{v.visit_type}</span></td>
                              <td>{v.chief_complaint}</td>
                              <td>{v.clinical_notes}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <form onSubmit={submitVisit} style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid #d5dde7' }}>
                        <div style={{ fontWeight: 600, color: '#16324f', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Plus size={15} /> Log New Hospital A Visit (writes directly to swasthya_hospital_a)
                        </div>
                        <div className="ha-form-grid">
                          <div className="ha-field"><label>Department</label><input value={visitForm.deptName} onChange={(e) => setVisitForm({ ...visitForm, deptName: e.target.value })} required /></div>
                          <div className="ha-field"><label>Visit Type</label><select value={visitForm.visitType} onChange={(e) => setVisitForm({ ...visitForm, visitType: e.target.value })}><option>OPD</option><option>EMERGENCY</option><option>IPD</option><option>FOLLOW_UP</option></select></div>
                        </div>
                        <div className="ha-field"><label>Chief Complaint</label><input value={visitForm.chiefComplaint} onChange={(e) => setVisitForm({ ...visitForm, chiefComplaint: e.target.value })} required /></div>
                        <div className="ha-field"><label>Clinical Notes</label><textarea rows={2} value={visitForm.clinicalNotes} onChange={(e) => setVisitForm({ ...visitForm, clinicalNotes: e.target.value })} /></div>
                        <button type="submit" className="ha-btn ha-btn-primary"><ClipboardList size={14} /> Save Visit</button>
                      </form>
                    </>
                  )}

                  {tab === 'diagnoses' && (
                    <table className="ha-table">
                      <thead><tr><th>ID</th><th>Date</th><th>Code</th><th>Diagnosis</th><th>Severity / Status</th><th>Notes</th></tr></thead>
                      <tbody>
                        {chart.diagnoses.map((d) => (
                          <tr key={d.diag_id}>
                            <td><code>{d.diag_id}</code></td>
                            <td>{String(d.diagnosed_date).slice(0, 10)}</td>
                            <td><code>{d.diagnosis_code}</code></td>
                            <td><strong>{d.diagnosis_title}</strong></td>
                            <td><span className="ha-badge ha-badge-blue">{d.severity}</span> <span className={`ha-badge ${d.clinical_status === 'active' ? 'ha-badge-warn' : 'ha-badge-ok'}`}>{d.clinical_status}</span></td>
                            <td>{d.notes}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}

                  {tab === 'labs' && (
                    <>
                      <table className="ha-table">
                        <thead><tr><th>Lab ID</th><th>Collected</th><th>Test</th><th>Result</th><th>Ref Range</th><th>Flag</th></tr></thead>
                        <tbody>
                          {chart.labs.map((l) => (
                            <tr key={l.lab_id}>
                              <td><code>{l.lab_id}</code></td>
                              <td>{new Date(l.collected_at).toLocaleDateString()}</td>
                              <td><strong>{l.test_name}</strong><br /><code style={{ fontSize: 11 }}>{l.test_code}</code></td>
                              <td>{l.result_numeric !== null ? `${l.result_numeric} ${l.result_unit}` : l.result_text}</td>
                              <td>{l.reference_range}</td>
                              <td><span className={`ha-badge ${l.abnormal_flag === 'NORMAL' ? 'ha-badge-ok' : 'ha-badge-err'}`}>{l.abnormal_flag}</span></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <form onSubmit={submitLab} style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid #d5dde7' }}>
                        <div style={{ fontWeight: 600, color: '#16324f', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                          <FlaskConical size={15} /> Add Lab Report to Hospital A DB
                        </div>
                        <div className="ha-form-grid">
                          <div className="ha-field"><label>Test Code</label><input value={labForm.testCode} onChange={(e) => setLabForm({ ...labForm, testCode: e.target.value })} required /></div>
                          <div className="ha-field"><label>Test Name</label><input value={labForm.testName} onChange={(e) => setLabForm({ ...labForm, testName: e.target.value })} placeholder="e.g. WBC Count" required /></div>
                          <div className="ha-field"><label>Numeric Value</label><input type="number" step="0.01" value={labForm.resultNumeric} onChange={(e) => setLabForm({ ...labForm, resultNumeric: e.target.value })} /></div>
                          <div className="ha-field"><label>Unit</label><input value={labForm.resultUnit} onChange={(e) => setLabForm({ ...labForm, resultUnit: e.target.value })} placeholder="e.g. 10^3/uL" /></div>
                          <div className="ha-field"><label>Ref Range</label><input value={labForm.referenceRange} onChange={(e) => setLabForm({ ...labForm, referenceRange: e.target.value })} placeholder="4.0 - 11.0" /></div>
                          <div className="ha-field"><label>Flag</label><select value={labForm.abnormalFlag} onChange={(e) => setLabForm({ ...labForm, abnormalFlag: e.target.value })}><option>NORMAL</option><option>HIGH</option><option>LOW</option><option>ABNORMAL</option></select></div>
                        </div>
                        <button type="submit" className="ha-btn ha-btn-primary"><Activity size={14} /> Record Lab Result</button>
                      </form>
                    </>
                  )}

                  {tab === 'imaging' && (
                    <table className="ha-table">
                      <thead><tr><th>Report ID</th><th>Date</th><th>Modality / Study</th><th>Findings</th><th>Impression</th></tr></thead>
                      <tbody>
                        {chart.imaging.map((i) => (
                          <tr key={i.report_id}>
                            <td><code>{i.report_id}</code></td>
                            <td>{new Date(i.performed_at).toLocaleDateString()}</td>
                            <td><span className="ha-badge ha-badge-blue">{i.modality}</span><br /><strong>{i.study_title}</strong></td>
                            <td>{i.findings}</td>
                            <td>{i.impression}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}

                  {tab === 'rx' && (
                    <table className="ha-table">
                      <thead><tr><th>Rx ID</th><th>Date</th><th>Drug</th><th>Dosage / Frequency</th><th>Instructions</th><th>Status</th></tr></thead>
                      <tbody>
                        {chart.prescriptions.map((rx) => (
                          <tr key={rx.rx_id}>
                            <td><code>{rx.rx_id}</code></td>
                            <td>{new Date(rx.prescribed_on).toLocaleDateString()}</td>
                            <td><strong>{rx.drug_name}</strong></td>
                            <td>{rx.dosage} · {rx.frequency} ({rx.duration_days}d)</td>
                            <td>{rx.instructions}</td>
                            <td><span className={`ha-badge ${rx.rx_status === 'active' ? 'ha-badge-ok' : 'ha-badge-blue'}`}>{rx.rx_status}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
