import React, { useEffect, useState } from 'react';
import { Database, HeartPulse, LogOut, Plus, ShieldCheck, Stethoscope, TestTube } from 'lucide-react';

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
  const [email, setEmail] = useState('dr.adhikari@kmch.demo');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [dashboard, setDashboard] = useState(null);
  const [fhirMeta, setFhirMeta] = useState(null);
  const [persons, setPersons] = useState([]);
  const [selectedCode, setSelectedCode] = useState(null);
  const [record, setRecord] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [encForm, setEncForm] = useState({ careClass: 'ambulatory', serviceUnit: 'Internal Medicine', reasonSummary: '', facilityBranch: 'Kathmandu Central' });
  const [resForm, setResForm] = useState({ panelCode: 'SYN-PANEL-CBC', analyteName: '', value: '', unit: '', interpretation: 'normal' });

  useEffect(() => {
    apiFetch('/api/hms/auth/me')
      .then(setAuth)
      .catch(() => setAuth(null))
      .finally(() => setChecking(false));
    fetch('/fhir/metadata').then((r) => r.json()).then(setFhirMeta).catch(() => {});
  }, []);

  useEffect(() => {
    if (!auth) return;
    Promise.all([apiFetch('/api/hms/dashboard'), apiFetch('/api/hms/persons')])
      .then(([dash, list]) => {
        setDashboard(dash);
        setPersons(list);
        if (list.length && !selectedCode) setSelectedCode(list[0].person_code);
      })
      .catch((err) => setError(err.message));
  }, [auth]);

  useEffect(() => {
    if (!auth || !selectedCode) return;
    apiFetch(`/api/hms/persons/${encodeURIComponent(selectedCode)}`)
      .then(setRecord)
      .catch((err) => setError(err.message));
  }, [auth, selectedCode]);

  async function login(e) {
    e.preventDefault();
    setLoginError('');
    try {
      setAuth(await apiFetch('/api/hms/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }));
    } catch (err) {
      setLoginError(err.message);
    }
  }

  async function logout() {
    await apiFetch('/api/hms/auth/logout', { method: 'POST' }).catch(() => {});
    setAuth(null);
    setRecord(null);
    setPassword('');
  }

  async function addEncounter(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/hms/encounters', { method: 'POST', body: JSON.stringify({ personCode: selectedCode, ...encForm }) });
      setEncForm({ careClass: 'ambulatory', serviceUnit: 'Internal Medicine', reasonSummary: '', facilityBranch: 'Kathmandu Central' });
      setRecord(await apiFetch(`/api/hms/persons/${encodeURIComponent(selectedCode)}`));
      setDashboard(await apiFetch('/api/hms/dashboard'));
      setNotice('Encounter saved to swasthya_hospital_b.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function addResult(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/hms/test-results', {
        method: 'POST',
        body: JSON.stringify({
          personCode: selectedCode,
          panelCode: resForm.panelCode,
          analyteName: resForm.analyteName,
          value: Number(resForm.value),
          unit: resForm.unit,
          interpretation: resForm.interpretation,
        }),
      });
      setResForm({ panelCode: 'SYN-PANEL-CBC', analyteName: '', value: '', unit: '', interpretation: 'normal' });
      setRecord(await apiFetch(`/api/hms/persons/${encodeURIComponent(selectedCode)}`));
      setDashboard(await apiFetch('/api/hms/dashboard'));
      setNotice('JSONB measurement saved to swasthya_hospital_b test_results.');
    } catch (err) {
      setError(err.message);
    }
  }

  if (checking) return <div style={{ padding: 40 }}>Loading Hospital B Workstation...</div>;

  if (!auth) {
    return (
      <div className="hb-login">
        <div className="hb-login-hero">
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
            <HeartPulse size={32} color="#68e0d6" />
            <span style={{ fontSize: 22, fontWeight: 700 }}>KMCH CareOS</span>
          </div>
          <h1 style={{ fontSize: 32, margin: '0 0 12px' }}>Kathmandu Metro Care Hospital</h1>
          <p style={{ fontSize: 15, lineHeight: 1.6, opacity: 0.9, maxWidth: 420 }}>
            Independent Hospital B clinical workstation backed by its own event-oriented PostgreSQL database
            (<code>swasthya_hospital_b</code>) and FHIR Adapter B (<code>:4102/fhir/*</code>).
          </p>
          <div style={{ marginTop: 24, fontSize: 12, opacity: 0.8 }}>
            Port 5175 · API :4102 · Completely separate from Hospital A & Swasthya ID
          </div>
        </div>
        <div className="hb-login-form-wrap">
          <div className="hb-login-card">
            <h2 style={{ margin: '0 0 6px', color: '#0f2f31' }}>Clinician Sign In</h2>
            <p style={{ margin: '0 0 18px', fontSize: 13, color: '#526b6d' }}>Use your Hospital B clinician account.</p>
            {loginError && <div className="hb-pill hb-pill-red" style={{ width: '100%', padding: '8px 10px', borderRadius: 8, marginBottom: 12 }}>{loginError}</div>}
            <form onSubmit={login}>
              <div className="hb-field"><label htmlFor="hb-email">Clinician Email</label><input id="hb-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
              <div className="hb-field"><label htmlFor="hb-pass">Password</label><input id="hb-pass" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Local demo password" required /></div>
              <button type="submit" className="hb-btn hb-btn-teal" style={{ width: '100%', justifyContent: 'center', padding: 11 }}>Enter KMCH Workstation</button>
            </form>
            <div style={{ marginTop: 16, fontSize: 12, color: '#526b6d', background: '#f3f7f6', padding: 10, borderRadius: 8 }}>
              Synthetic Demo: <code>dr.adhikari@kmch.demo</code> (see <code>docs/DEMO_GUIDE.md</code>)
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="hb-shell">
      <aside className="hb-rail">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <HeartPulse size={26} color="#68e0d6" />
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>KMCH CareOS</div>
            <div style={{ fontSize: 11, opacity: 0.75 }}>Hospital B · :5175 → :4102</div>
          </div>
        </div>

        <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em', opacity: 0.65 }}>Person Registry</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {persons.map((p) => (
            <button
              key={p.person_code}
              className={`hb-rail-item ${selectedCode === p.person_code ? 'active' : ''}`}
              onClick={() => setSelectedCode(p.person_code)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                <span>{p.given_name} {p.family_name}</span>
                <code style={{ fontSize: 11 }}>{p.person_code}</code>
              </div>
              <div style={{ fontSize: 11, opacity: 0.8, marginTop: 3 }}>
                {p.city_area} · {p.encounter_count} encounters · {p.result_count} results
              </div>
            </button>
          ))}
        </div>

        <div style={{ marginTop: 'auto', paddingTop: 14, borderTop: '1px solid rgba(255,255,255,0.14)', fontSize: 12 }}>
          <div style={{ fontWeight: 600 }}>{auth.clinician.displayName}</div>
          <div style={{ opacity: 0.75, marginBottom: 10 }}>{auth.clinician.role} · {auth.clinician.unitCode}</div>
          <button className="hb-btn hb-btn-ghost" style={{ width: '100%', justifyContent: 'center' }} onClick={logout}>
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </aside>

      <main className="hb-content">
        <div className="hb-header">
          <div>
            <h1 style={{ margin: 0, fontSize: 22, color: '#0f2f31' }}>{auth.hospital.name}</h1>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 6 }}>
              <span className="hb-pill hb-pill-teal"><Database size={12} /> swasthya_hospital_b (JSONB Registry)</span>
              <span className="hb-pill hb-pill-teal"><ShieldCheck size={12} /> FHIR Adapter B {fhirMeta ? `v${fhirMeta.fhirVersion} Subset` : 'Active'}</span>
              <span className="hb-pill hb-pill-warn">Synthetic Demo Data</span>
            </div>
          </div>
        </div>

        {error && <div className="hb-pill hb-pill-red" style={{ width: '100%', padding: '10px 14px', borderRadius: 8, marginBottom: 12 }}>{error}</div>}
        {notice && <div className="hb-pill hb-pill-teal" style={{ width: '100%', padding: '10px 14px', borderRadius: 8, marginBottom: 12 }}>{notice}</div>}

        {dashboard && (
          <div className="hb-metrics">
            <div className="hb-metric"><div style={{ fontSize: 11, color: '#526b6d' }}>PERSONS</div><div style={{ fontSize: 24, fontWeight: 700, color: '#0f2f31' }}>{dashboard.metrics.persons}</div></div>
            <div className="hb-metric"><div style={{ fontSize: 11, color: '#526b6d' }}>ENCOUNTERS</div><div style={{ fontSize: 24, fontWeight: 700, color: '#0f2f31' }}>{dashboard.metrics.encounters}</div></div>
            <div className="hb-metric"><div style={{ fontSize: 11, color: '#526b6d' }}>TEST RESULTS</div><div style={{ fontSize: 24, fontWeight: 700, color: '#0f2f31' }}>{dashboard.metrics.testResults}</div></div>
            <div className="hb-metric"><div style={{ fontSize: 11, color: '#526b6d' }}>STUDIES</div><div style={{ fontSize: 24, fontWeight: 700, color: '#0f2f31' }}>{dashboard.metrics.studies}</div></div>
            <div className="hb-metric"><div style={{ fontSize: 11, color: '#526b6d' }}>MED ORDERS</div><div style={{ fontSize: 24, fontWeight: 700, color: '#0f2f31' }}>{dashboard.metrics.medicationOrders}</div></div>
          </div>
        )}

        {record && (
          <>
            <div className="hb-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: 19, color: '#0f2f31' }}>{record.person.given_name} {record.person.family_name} <code style={{ fontSize: 13 }}>{record.person.person_code}</code></h2>
                  <div style={{ fontSize: 13, color: '#526b6d', marginTop: 4 }}>
                    Born {String(record.person.birth_date).slice(0, 10)} · {record.person.gender_code} · ABO {record.person.abo_group} · {record.person.city_area}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  {(record.person.risk_flags || []).map((f) => <span key={f} className="hb-pill hb-pill-warn">{f}</span>)}
                </div>
              </div>
            </div>

            <div className="hb-card">
              <h3 style={{ margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 8 }}><Stethoscope size={16} /> Encounters & Active Conditions</h3>
              {record.encounters.map((enc) => (
                <div key={enc.encounter_ref} className="hb-timeline-item">
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                    <strong>{enc.reason_summary}</strong>
                    <span className="hb-pill hb-pill-teal">{enc.care_class} · {enc.encounter_ref}</span>
                  </div>
                  <div style={{ fontSize: 12, color: '#526b6d', marginTop: 4 }}>
                    {new Date(enc.occurred_start).toLocaleString()} · {enc.service_unit} ({enc.facility_branch}) · {enc.lead_clinician}
                  </div>
                </div>
              ))}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
                {record.conditions.map((c) => (
                  <span key={c.condition_ref} className="hb-pill hb-pill-warn">{c.label} ({c.lifecycle_state})</span>
                ))}
              </div>
              <form onSubmit={addEncounter} style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid #d2e0de' }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Plus size={14} /> Record Encounter in Hospital B DB</div>
                <div className="hb-form-row">
                  <div className="hb-field"><label>Care Class</label><select value={encForm.careClass} onChange={(e) => setEncForm({ ...encForm, careClass: e.target.value })}><option value="ambulatory">ambulatory</option><option value="emergency">emergency</option><option value="inpatient">inpatient</option><option value="telehealth">telehealth</option></select></div>
                  <div className="hb-field"><label>Service Unit</label><input value={encForm.serviceUnit} onChange={(e) => setEncForm({ ...encForm, serviceUnit: e.target.value })} required /></div>
                  <div className="hb-field"><label>Branch</label><input value={encForm.facilityBranch} onChange={(e) => setEncForm({ ...encForm, facilityBranch: e.target.value })} required /></div>
                </div>
                <div className="hb-field"><label>Reason Summary</label><input value={encForm.reasonSummary} onChange={(e) => setEncForm({ ...encForm, reasonSummary: e.target.value })} required /></div>
                <button type="submit" className="hb-btn hb-btn-teal">Save Encounter</button>
              </form>
            </div>

            <div className="hb-card">
              <h3 style={{ margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 8 }}><TestTube size={16} /> Test Results (JSONB measurement) & Diagnostic Studies</h3>
              {record.testResults.map((t) => (
                <div key={t.result_ref} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', borderBottom: '1px solid #e6efee', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <strong>{t.analyte_name}</strong> <code style={{ fontSize: 11 }}>{t.result_ref}</code>
                    <div style={{ fontSize: 12, color: '#526b6d' }}>{t.lab_unit} · {new Date(t.sampled_ts).toLocaleDateString()}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <strong>{t.measurement?.value} {t.measurement?.unit}</strong>
                    <div style={{ marginTop: 2 }}>
                      <span className={`hb-pill ${t.interpretation === 'normal' ? 'hb-pill-teal' : 'hb-pill-red'}`}>{t.interpretation}</span>
                    </div>
                  </div>
                </div>
              ))}
              {record.studies.map((s) => (
                <div key={s.study_ref} className="hb-timeline-item" style={{ marginTop: 12 }}>
                  <strong>{s.study_name}</strong> <code>{s.study_ref}</code>
                  <div style={{ fontSize: 13, marginTop: 3 }}>{s.conclusion} — {s.narrative}</div>
                </div>
              ))}
              <form onSubmit={addResult} style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid #d2e0de' }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Add JSONB Test Result to Hospital B DB</div>
                <div className="hb-form-row">
                  <div className="hb-field"><label>Panel Code</label><input value={resForm.panelCode} onChange={(e) => setResForm({ ...resForm, panelCode: e.target.value })} required /></div>
                  <div className="hb-field"><label>Analyte Name</label><input value={resForm.analyteName} onChange={(e) => setResForm({ ...resForm, analyteName: e.target.value })} placeholder="e.g. Ferritin" required /></div>
                  <div className="hb-field"><label>Value</label><input type="number" step="0.01" value={resForm.value} onChange={(e) => setResForm({ ...resForm, value: e.target.value })} required /></div>
                  <div className="hb-field"><label>Unit</label><input value={resForm.unit} onChange={(e) => setResForm({ ...resForm, unit: e.target.value })} placeholder="ng/mL" required /></div>
                  <div className="hb-field"><label>Interpretation</label><select value={resForm.interpretation} onChange={(e) => setResForm({ ...resForm, interpretation: e.target.value })}><option value="normal">normal</option><option value="high">high</option><option value="low">low</option><option value="critical">critical</option></select></div>
                </div>
                <button type="submit" className="hb-btn hb-btn-teal">Save Test Result</button>
              </form>
            </div>

            <div className="hb-card">
              <h3 style={{ margin: '0 0 10px' }}>Medication Orders</h3>
              {record.medicationOrders.map((m) => (
                <div key={m.order_ref} style={{ padding: '8px 0', borderBottom: '1px solid #e6efee', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <strong>{m.medication_label}</strong> <code>{m.order_ref}</code>
                    <div style={{ fontSize: 12, color: '#526b6d' }}>{m.dose_value} {m.dose_unit} · {m.schedule_code} · {m.course_days}d — {m.sig_text}</div>
                  </div>
                  <span className="hb-pill hb-pill-teal">{m.order_state}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
