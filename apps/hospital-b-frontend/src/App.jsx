import React, { useCallback, useEffect, useState } from 'react';
import {
  Database,
  Download,
  Eye,
  FileUp,
  HeartPulse,
  Link2,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Stethoscope,
  TestTube,
  UserPlus,
  X,
} from 'lucide-react';

const DOC_CATEGORIES = [
  { code: 'BLOOD_TEST', label: 'Blood Test Report' },
  { code: 'RADIOLOGY_REPORT', label: 'Radiology Report' },
  { code: 'XRAY_IMAGE', label: 'X-Ray Image' },
  { code: 'PRESCRIPTION', label: 'Prescription' },
  { code: 'DISCHARGE_SUMMARY', label: 'Discharge Summary' },
  { code: 'CONSULTATION_REPORT', label: 'Consultation Report' },
  { code: 'DIAGNOSTIC_IMAGE', label: 'Diagnostic Image' },
  { code: 'OTHER', label: 'Other Clinical Document' },
];

const DOC_CAT_LABEL = Object.fromEntries(DOC_CATEGORIES.map((c) => [c.code, c.label]));

async function apiFetch(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const res = await fetch(path, {
    credentials: 'include',
    headers: isFormData ? (options.headers || {}) : { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body?.error?.message || `HTTP ${res.status}`);
    err.code = body?.error?.code;
    throw err;
  }
  return body.data;
}

function linkPillClass(status) {
  if (status === 'VERIFIED') return 'hb-pill-teal';
  if (status === 'PENDING') return 'hb-pill-warn';
  if (status === 'REJECTED' || status === 'FAILED') return 'hb-pill-red';
  return 'hb-pill-muted';
}

function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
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
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCode, setSelectedCode] = useState(null);
  const [record, setRecord] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [showRegister, setShowRegister] = useState(false);
  const [dobMode, setDobMode] = useState('dob');
  const [regForm, setRegForm] = useState({
    givenName: '',
    familyName: '',
    birthDate: '',
    ageYears: '',
    genderCode: 'male',
    contactMobile: '',
    cityArea: 'Kathmandu',
    postalAddress: '',
    aboGroup: 'O+',
    riskFlags: '',
    emergencyContact: '',
    swasthyaId: '',
  });
  const [regBusy, setRegBusy] = useState(false);
  const [regError, setRegError] = useState('');

  const [linkInput, setLinkInput] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);

  const [encForm, setEncForm] = useState({ careClass: 'ambulatory', serviceUnit: 'Internal Medicine', reasonSummary: '', facilityBranch: 'Kathmandu Central' });
  const [condForm, setCondForm] = useState({ encounterRef: '', icdSyntheticCode: 'SYN-HB-COND', label: '', lifecycleState: 'active', clinicianNote: '', criticalityLevel: 'NON_CRITICAL' });
  const [resForm, setResForm] = useState({ encounterRef: '', panelCode: 'SYN-PANEL-CBC', analyteName: '', value: '', unit: '', interpretation: 'normal' });
  const [studyForm, setStudyForm] = useState({ encounterRef: '', categoryCode: 'RADIOLOGY', studyName: '', conclusion: '', narrative: '' });
  const [medForm, setMedForm] = useState({ encounterRef: '', medCode: 'SYN-MED-NEW', medicationLabel: '', sigText: '', doseValue: '', doseUnit: 'mg', scheduleCode: 'QD', courseDays: 14 });

  const [docForm, setDocForm] = useState({ title: '', category: 'BLOOD_TEST', description: '', encounterRef: '', file: null });
  const [docBusy, setDocBusy] = useState(false);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [emgBasics, setEmgBasics] = useState({ aboGroup: '', aboVerificationState: 'CLINICIAN_RECORDED', allergiesText: '', allergiesVerificationState: 'CLINICIAN_RECORDED' });
  const [surgForm, setSurgForm] = useState({ encounterRef: '', procedureCode: 'SYN-SURG', procedureTitle: '', performedDate: '', majorFlag: true, outcomeNote: '', verificationState: 'CLINICIAN_RECORDED' });

  const loadPersonsAndDash = useCallback(
    async (query = searchQuery) => {
      const qs = query.trim() ? `?search=${encodeURIComponent(query.trim())}` : '';
      const [dash, list] = await Promise.all([apiFetch('/api/hms/dashboard'), apiFetch(`/api/hms/persons${qs}`)]);
      setDashboard(dash);
      setPersons(list);
      return list;
    },
    [searchQuery]
  );

  const loadRecord = useCallback(async (code) => {
    if (!code) return null;
    const data = await apiFetch(`/api/hms/persons/${encodeURIComponent(code)}`);
    setRecord(data);
    setEmgBasics({
      aboGroup: data.person?.abo_group || '',
      aboVerificationState: data.person?.abo_verification_state || 'CLINICIAN_RECORDED',
      allergiesText: '',
      allergiesVerificationState: 'CLINICIAN_RECORDED',
    });
    return data;
  }, []);

  useEffect(() => {
    apiFetch('/api/hms/auth/me')
      .then(setAuth)
      .catch(() => setAuth(null))
      .finally(() => setChecking(false));
    fetch('/fhir/metadata').then((r) => r.json()).then(setFhirMeta).catch(() => {});
  }, []);

  useEffect(() => {
    if (!auth) return;
    loadPersonsAndDash('')
      .then((list) => {
        if (list.length && !selectedCode) setSelectedCode(list[0].person_code);
      })
      .catch((err) => setError(err.message));
  }, [auth]);

  useEffect(() => {
    if (!auth || !selectedCode) return;
    loadRecord(selectedCode).catch((err) => setError(err.message));
  }, [auth, selectedCode, loadRecord]);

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

  async function handleSearch(e) {
    e.preventDefault();
    setError('');
    try {
      await loadPersonsAndDash(searchQuery);
    } catch (err) {
      setError(err.message);
    }
  }

  async function registerPerson(e) {
    e.preventDefault();
    setRegError('');
    setError('');
    setNotice('');
    setRegBusy(true);
    try {
      const result = await apiFetch('/api/hms/persons', {
        method: 'POST',
        body: JSON.stringify({
          givenName: regForm.givenName,
          familyName: regForm.familyName,
          birthDate: dobMode === 'dob' ? regForm.birthDate : '',
          ageYears: dobMode === 'age' && regForm.ageYears !== '' ? Number(regForm.ageYears) : null,
          genderCode: regForm.genderCode,
          contactMobile: regForm.contactMobile,
          cityArea: regForm.cityArea,
          postalAddress: regForm.postalAddress,
          aboGroup: regForm.aboGroup,
          riskFlags: regForm.riskFlags,
          emergencyContact: regForm.emergencyContact,
          swasthyaId: regForm.swasthyaId,
        }),
      });
      setShowRegister(false);
      setRegForm({
        givenName: '',
        familyName: '',
        birthDate: '',
        ageYears: '',
        genderCode: 'male',
        contactMobile: '',
        cityArea: 'Kathmandu',
        postalAddress: '',
        aboGroup: 'O+',
        riskFlags: '',
        emergencyContact: '',
        swasthyaId: '',
      });
      setSearchQuery('');
      await loadPersonsAndDash('');
      setSelectedCode(result.person.person_code);
      await loadRecord(result.person.person_code);
      if (result.linkResult) {
        setNotice(
          result.linkResult.ok
            ? `Registered ${result.person.person_code}. ${result.linkResult.message}`
            : `Registered ${result.person.person_code} locally (intact & unlinked). Linking failed: ${result.linkResult.message}`
        );
      } else {
        setNotice(`Registered new person ${result.person.person_code} in swasthya_hospital_b (Swasthya ID optional / not linked).`);
      }
    } catch (err) {
      setRegError(err.message);
    } finally {
      setRegBusy(false);
    }
  }

  async function initiateLink(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setLinkBusy(true);
    try {
      const result = await apiFetch(`/api/hms/persons/${encodeURIComponent(selectedCode)}/link-swasthya`, {
        method: 'POST',
        body: JSON.stringify({ swasthyaId: linkInput.trim().toUpperCase() }),
      });
      setLinkInput('');
      await loadRecord(selectedCode);
      await loadPersonsAndDash();
      setNotice(result.linkResult.message);
    } catch (err) {
      setError(err.message);
      await loadRecord(selectedCode).catch(() => {});
    } finally {
      setLinkBusy(false);
    }
  }

  async function syncLink() {
    setError('');
    setNotice('');
    try {
      const data = await apiFetch(`/api/hms/persons/${encodeURIComponent(selectedCode)}/sync-link`, { method: 'POST' });
      await loadRecord(selectedCode);
      await loadPersonsAndDash();
      setNotice(`Link status refreshed: ${data.person.identity_link_state}`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function addEncounter(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/hms/encounters', { method: 'POST', body: JSON.stringify({ personCode: selectedCode, ...encForm }) });
      setEncForm({ careClass: 'ambulatory', serviceUnit: 'Internal Medicine', reasonSummary: '', facilityBranch: 'Kathmandu Central' });
      await loadRecord(selectedCode);
      await loadPersonsAndDash();
      setNotice('Encounter saved to swasthya_hospital_b.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function addCondition(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/hms/conditions', {
        method: 'POST',
        body: JSON.stringify({ personCode: selectedCode, ...condForm, encounterRef: condForm.encounterRef || null }),
      });
      setCondForm({ encounterRef: '', icdSyntheticCode: 'SYN-HB-COND', label: '', lifecycleState: 'active', clinicianNote: '', criticalityLevel: 'NON_CRITICAL' });
      await loadRecord(selectedCode);
      setNotice('Condition saved to swasthya_hospital_b.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveEmergencyBasics(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const payload = {
        aboGroup: emgBasics.aboGroup,
        aboVerificationState: emgBasics.aboVerificationState,
      };
      if (emgBasics.allergiesText.trim()) {
        payload.allergiesText = emgBasics.allergiesText.trim();
        payload.allergiesVerificationState = emgBasics.allergiesVerificationState;
      }
      await apiFetch(`/api/hms/persons/${encodeURIComponent(selectedCode)}/emergency-basics`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setEmgBasics((prev) => ({ ...prev, allergiesText: '' }));
      await loadRecord(selectedCode);
      await loadPersonsAndDash();
      setNotice('Emergency-profile ABO / allergy metadata updated in swasthya_hospital_b.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function addSurgery(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/hms/surgeries', {
        method: 'POST',
        body: JSON.stringify({ personCode: selectedCode, ...surgForm, encounterRef: surgForm.encounterRef || null }),
      });
      setSurgForm({ encounterRef: '', procedureCode: 'SYN-SURG', procedureTitle: '', performedDate: '', majorFlag: true, outcomeNote: '', verificationState: 'CLINICIAN_RECORDED' });
      await loadRecord(selectedCode);
      setNotice('Surgical event saved to swasthya_hospital_b.');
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
          encounterRef: resForm.encounterRef || null,
          panelCode: resForm.panelCode,
          analyteName: resForm.analyteName,
          value: Number(resForm.value),
          unit: resForm.unit,
          interpretation: resForm.interpretation,
        }),
      });
      setResForm({ encounterRef: '', panelCode: 'SYN-PANEL-CBC', analyteName: '', value: '', unit: '', interpretation: 'normal' });
      await loadRecord(selectedCode);
      await loadPersonsAndDash();
      setNotice('JSONB measurement saved to swasthya_hospital_b test_results.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function addStudy(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/hms/studies', {
        method: 'POST',
        body: JSON.stringify({ personCode: selectedCode, ...studyForm, encounterRef: studyForm.encounterRef || null }),
      });
      setStudyForm({ encounterRef: '', categoryCode: 'RADIOLOGY', studyName: '', conclusion: '', narrative: '' });
      await loadRecord(selectedCode);
      await loadPersonsAndDash();
      setNotice('Diagnostic study saved to swasthya_hospital_b.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function addMedOrder(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/hms/medication-orders', {
        method: 'POST',
        body: JSON.stringify({
          personCode: selectedCode,
          ...medForm,
          encounterRef: medForm.encounterRef || null,
          courseDays: Number(medForm.courseDays),
        }),
      });
      setMedForm({ encounterRef: '', medCode: 'SYN-MED-NEW', medicationLabel: '', sigText: '', doseValue: '', doseUnit: 'mg', scheduleCode: 'QD', courseDays: 14 });
      await loadRecord(selectedCode);
      await loadPersonsAndDash();
      setNotice('Medication order saved to swasthya_hospital_b.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function uploadDocument(e) {
    e.preventDefault();
    if (!docForm.file) {
      setError('Please select a PDF, JPG/JPEG, or PNG file.');
      return;
    }
    setError('');
    setNotice('');
    setDocBusy(true);
    try {
      const fd = new FormData();
      fd.append('title', docForm.title);
      fd.append('category', docForm.category);
      fd.append('description', docForm.description);
      if (docForm.encounterRef) fd.append('encounterRef', docForm.encounterRef);
      fd.append('file', docForm.file);

      await apiFetch(`/api/hms/persons/${encodeURIComponent(selectedCode)}/documents`, {
        method: 'POST',
        body: fd,
      });
      setDocForm({ title: '', category: 'BLOOD_TEST', description: '', encounterRef: '', file: null });
      setFileInputKey((k) => k + 1);
      await loadRecord(selectedCode);
      await loadPersonsAndDash();
      setNotice('Document stored in Hospital B local storage directory and metadata saved in swasthya_hospital_b.');
    } catch (err) {
      setError(err.message);
    } finally {
      setDocBusy(false);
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
            (<code>swasthya_hospital_b</code>), local file storage, and FHIR Adapter B (<code>:4102/fhir/*</code>).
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

        <button className="hb-btn hb-btn-teal" style={{ width: '100%', justifyContent: 'center' }} onClick={() => { setRegError(''); setShowRegister(true); }}>
          <UserPlus size={15} /> Register New Person
        </button>

        <form onSubmit={handleSearch} style={{ display: 'flex', gap: 6 }}>
          <input
            className="hb-search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, HB-*, phone"
          />
          <button type="submit" className="hb-btn hb-btn-ghost hb-btn-sm" title="Search"><Search size={13} /></button>
        </form>

        <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.06em', opacity: 0.65 }}>Person Registry</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {persons.length === 0 ? (
            <div style={{ fontSize: 12, opacity: 0.7 }}>No matches found.</div>
          ) : (
            persons.map((p) => (
              <button
                key={p.person_code}
                className={`hb-rail-item ${selectedCode === p.person_code ? 'active' : ''}`}
                onClick={() => setSelectedCode(p.person_code)}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                  <span>{p.given_name} {p.family_name}</span>
                  <code style={{ fontSize: 11 }}>{p.person_code}</code>
                </div>
                <div style={{ fontSize: 11, opacity: 0.85, marginTop: 3 }}>
                  {p.encounter_count} enc · {p.result_count} labs · {p.doc_count} docs
                </div>
                <div style={{ fontSize: 10.5, opacity: 0.9, marginTop: 3 }}>
                  Link: {p.identity_link_state === 'VERIFIED' ? `VERIFIED (${p.swasthya_link_ref})` : p.identity_link_state}
                </div>
              </button>
            ))
          )}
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
              <span className="hb-pill hb-pill-warn">Local Storage Owned by Hospital B</span>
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
            <div className="hb-metric"><div style={{ fontSize: 11, color: '#526b6d' }}>DOCUMENTS</div><div style={{ fontSize: 24, fontWeight: 700, color: '#0f2f31' }}>{dashboard.metrics.documents}</div></div>
          </div>
        )}

        {record && (
          <>
            <div className="hb-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: 19, color: '#0f2f31' }}>
                    {record.person.given_name} {record.person.family_name} <code style={{ fontSize: 13 }}>{record.person.person_code}</code>
                  </h2>
                  <div style={{ fontSize: 13, color: '#526b6d', marginTop: 4 }}>
                    Born {String(record.person.birth_date).slice(0, 10)} · {record.person.gender_code} · ABO {record.person.abo_group || '—'} · {record.person.contact_mobile || 'No phone'} · {record.person.city_area || '—'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  {(record.person.risk_flags || []).map((f) => <span key={f} className="hb-pill hb-pill-warn">{f}</span>)}
                </div>
              </div>

              <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #e6efee', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Link2 size={15} color="#147a74" />
                  <strong style={{ fontSize: 13 }}>Swasthya ID:</strong>
                  <span className={`hb-pill ${linkPillClass(record.person.identity_link_state)}`}>{record.person.identity_link_state}</span>
                  {record.person.swasthya_link_ref && <code>{record.person.swasthya_link_ref}</code>}
                  {record.person.identity_link_state === 'PENDING' && (
                    <span style={{ fontSize: 12, color: '#92400e' }}>Waiting for patient OTP confirmation in Swasthya ID.</span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  {record.person.identity_link_state === 'PENDING' && (
                    <button type="button" className="hb-btn hb-btn-ghost hb-btn-sm" onClick={syncLink}>
                      <RefreshCw size={13} /> Sync Status
                    </button>
                  )}
                  {record.person.identity_link_state !== 'VERIFIED' && (
                    <form onSubmit={initiateLink} style={{ display: 'flex', gap: 6 }}>
                      <input
                        value={linkInput}
                        onChange={(e) => setLinkInput(e.target.value)}
                        placeholder="e.g. SW-10001"
                        style={{ padding: '6px 9px', border: '1px solid #d2e0de', borderRadius: 8, width: 130, fontSize: 12 }}
                        required
                      />
                      <button type="submit" className="hb-btn hb-btn-teal hb-btn-sm" disabled={linkBusy}>
                        <Link2 size={13} /> {linkBusy ? 'Sending...' : 'Request Link'}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>

            <div className="hb-card">
              <h3 style={{ margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 8 }}><FileUp size={16} /> Clinical Documents & Medical Images ({record.documents.length})</h3>
              {record.documents.length === 0 ? (
                <div style={{ fontSize: 13, color: '#526b6d', marginBottom: 10 }}>No uploaded documents yet for this person.</div>
              ) : (
                record.documents.map((doc) => (
                  <div key={doc.attachment_ref} className="hb-doc-row">
                    <div style={{ flex: 1, minWidth: 240 }}>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                        <strong>{doc.title}</strong>
                        <span className="hb-pill hb-pill-teal">{DOC_CAT_LABEL[doc.category_code] || doc.category_code}</span>
                        {doc.synthetic_flag && <span className="hb-pill hb-pill-warn">Synthetic</span>}
                      </div>
                      <div style={{ fontSize: 12, color: '#526b6d', marginTop: 3 }}>
                        <code>{doc.attachment_ref}</code> · {doc.display_filename} · {doc.content_type} · {formatBytes(doc.byte_length)} · {doc.encounter_ref ? `Enc: ${doc.encounter_ref}` : 'No encounter'}
                      </div>
                      <div style={{ fontSize: 11.5, color: '#526b6d', marginTop: 2 }}>
                        Uploaded {new Date(doc.created_ts).toLocaleDateString()} by {doc.authored_by} · {auth.hospital.name}
                      </div>
                      {doc.summary_note && <div style={{ fontSize: 12.5, marginTop: 3 }}>{doc.summary_note}</div>}
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="hb-btn hb-btn-ghost hb-btn-sm" onClick={() => setPreviewDoc(doc)}><Eye size={13} /> View</button>
                      <a className="hb-btn hb-btn-ghost hb-btn-sm" style={{ textDecoration: 'none' }} href={`/api/hms/documents/${encodeURIComponent(doc.attachment_ref)}/content?download=1`}><Download size={13} /></a>
                    </div>
                  </div>
                ))
              )}

              <form onSubmit={uploadDocument} style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid #d2e0de' }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Upload PDF / JPG / PNG (stored in Hospital B local storage)</div>
                <div className="hb-form-row">
                  <div className="hb-field"><label>Document Title</label><input value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} placeholder="e.g. ECG Tracing" required /></div>
                  <div className="hb-field"><label>Category</label><select value={docForm.category} onChange={(e) => setDocForm({ ...docForm, category: e.target.value })}>{DOC_CATEGORIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}</select></div>
                  <div className="hb-field"><label>Associated Encounter</label><select value={docForm.encounterRef} onChange={(e) => setDocForm({ ...docForm, encounterRef: e.target.value })}><option value="">General (no encounter)</option>{record.encounters.map((e) => <option key={e.encounter_ref} value={e.encounter_ref}>{e.encounter_ref} — {e.service_unit}</option>)}</select></div>
                </div>
                <div className="hb-field"><label>Description</label><input value={docForm.description} onChange={(e) => setDocForm({ ...docForm, description: e.target.value })} /></div>
                <div className="hb-field">
                  <label>File (PDF, JPG/JPEG, PNG — max 10 MB)</label>
                  <input key={fileInputKey} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(e) => setDocForm({ ...docForm, file: e.target.files?.[0] || null })} required />
                </div>
                <button type="submit" className="hb-btn hb-btn-teal" disabled={docBusy}><FileUp size={14} /> {docBusy ? 'Uploading...' : 'Save Document'}</button>
              </form>
            </div>

            <div className="hb-card">
              <h3 style={{ margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 8 }}><Stethoscope size={16} /> Encounters & Conditions</h3>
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
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}><Plus size={14} /> Create Encounter / Consultation Note</div>
                <div className="hb-form-row">
                  <div className="hb-field"><label>Care Class</label><select value={encForm.careClass} onChange={(e) => setEncForm({ ...encForm, careClass: e.target.value })}><option value="ambulatory">ambulatory</option><option value="emergency">emergency</option><option value="inpatient">inpatient</option><option value="telehealth">telehealth</option></select></div>
                  <div className="hb-field"><label>Service Unit</label><input value={encForm.serviceUnit} onChange={(e) => setEncForm({ ...encForm, serviceUnit: e.target.value })} required /></div>
                  <div className="hb-field"><label>Branch</label><input value={encForm.facilityBranch} onChange={(e) => setEncForm({ ...encForm, facilityBranch: e.target.value })} required /></div>
                </div>
                <div className="hb-field"><label>Reason / Consultation Notes</label><textarea rows={2} value={encForm.reasonSummary} onChange={(e) => setEncForm({ ...encForm, reasonSummary: e.target.value })} required /></div>
                <button type="submit" className="hb-btn hb-btn-teal">Save Encounter</button>
              </form>

              <form onSubmit={addCondition} style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid #d2e0de' }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Add Diagnosis / Condition</div>
                <div className="hb-form-row">
                  <div className="hb-field"><label>Code</label><input value={condForm.icdSyntheticCode} onChange={(e) => setCondForm({ ...condForm, icdSyntheticCode: e.target.value })} required /></div>
                  <div className="hb-field"><label>Condition Label</label><input value={condForm.label} onChange={(e) => setCondForm({ ...condForm, label: e.target.value })} required /></div>
                  <div className="hb-field"><label>State</label><select value={condForm.lifecycleState} onChange={(e) => setCondForm({ ...condForm, lifecycleState: e.target.value })}><option value="active">active</option><option value="resolved">resolved</option><option value="recurrence">recurrence</option></select></div>
                  <div className="hb-field"><label>Encounter</label><select value={condForm.encounterRef} onChange={(e) => setCondForm({ ...condForm, encounterRef: e.target.value })}><option value="">None</option>{record.encounters.map((e) => <option key={e.encounter_ref} value={e.encounter_ref}>{e.encounter_ref}</option>)}</select></div>
                </div>
                <div className="hb-field"><label>Clinician Note</label><input value={condForm.clinicianNote} onChange={(e) => setCondForm({ ...condForm, clinicianNote: e.target.value })} /></div>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10, fontSize: 12.5 }}>
                  <input type="checkbox" checked={condForm.criticalityLevel === 'CRITICAL'} onChange={(e) => setCondForm({ ...condForm, criticalityLevel: e.target.checked ? 'CRITICAL' : 'NON_CRITICAL' })} />
                  Mark as CRITICAL condition (included in emergency profile while active)
                </label>
                <button type="submit" className="hb-btn hb-btn-teal hb-btn-sm">Save Condition</button>
              </form>
            </div>

            <div className="hb-card">
              <h3 style={{ margin: '0 0 12px', display: 'flex', alignItems: 'center', gap: 8 }}><TestTube size={16} /> Test Results (JSONB) & Diagnostic Studies</h3>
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
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Add JSONB Test Result</div>
                <div className="hb-form-row">
                  <div className="hb-field"><label>Panel Code</label><input value={resForm.panelCode} onChange={(e) => setResForm({ ...resForm, panelCode: e.target.value })} required /></div>
                  <div className="hb-field"><label>Analyte Name</label><input value={resForm.analyteName} onChange={(e) => setResForm({ ...resForm, analyteName: e.target.value })} placeholder="e.g. Ferritin" required /></div>
                  <div className="hb-field"><label>Value</label><input type="number" step="0.01" value={resForm.value} onChange={(e) => setResForm({ ...resForm, value: e.target.value })} required /></div>
                  <div className="hb-field"><label>Unit</label><input value={resForm.unit} onChange={(e) => setResForm({ ...resForm, unit: e.target.value })} placeholder="ng/mL" required /></div>
                  <div className="hb-field"><label>Interpretation</label><select value={resForm.interpretation} onChange={(e) => setResForm({ ...resForm, interpretation: e.target.value })}><option value="normal">normal</option><option value="high">high</option><option value="low">low</option><option value="critical">critical</option></select></div>
                  <div className="hb-field"><label>Encounter</label><select value={resForm.encounterRef} onChange={(e) => setResForm({ ...resForm, encounterRef: e.target.value })}><option value="">None</option>{record.encounters.map((e) => <option key={e.encounter_ref} value={e.encounter_ref}>{e.encounter_ref}</option>)}</select></div>
                </div>
                <button type="submit" className="hb-btn hb-btn-teal hb-btn-sm">Save Test Result</button>
              </form>

              <form onSubmit={addStudy} style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid #d2e0de' }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Add Diagnostic Study / Imaging Report</div>
                <div className="hb-form-row">
                  <div className="hb-field"><label>Category</label><input value={studyForm.categoryCode} onChange={(e) => setStudyForm({ ...studyForm, categoryCode: e.target.value })} required /></div>
                  <div className="hb-field"><label>Study Name</label><input value={studyForm.studyName} onChange={(e) => setStudyForm({ ...studyForm, studyName: e.target.value })} required /></div>
                  <div className="hb-field"><label>Encounter</label><select value={studyForm.encounterRef} onChange={(e) => setStudyForm({ ...studyForm, encounterRef: e.target.value })}><option value="">None</option>{record.encounters.map((e) => <option key={e.encounter_ref} value={e.encounter_ref}>{e.encounter_ref}</option>)}</select></div>
                </div>
                <div className="hb-field"><label>Conclusion</label><input value={studyForm.conclusion} onChange={(e) => setStudyForm({ ...studyForm, conclusion: e.target.value })} required /></div>
                <div className="hb-field"><label>Narrative</label><input value={studyForm.narrative} onChange={(e) => setStudyForm({ ...studyForm, narrative: e.target.value })} required /></div>
                <button type="submit" className="hb-btn hb-btn-teal hb-btn-sm">Save Study</button>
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
              <form onSubmit={addMedOrder} style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid #d2e0de' }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>Add Medication Order</div>
                <div className="hb-form-row">
                  <div className="hb-field"><label>Med Code</label><input value={medForm.medCode} onChange={(e) => setMedForm({ ...medForm, medCode: e.target.value })} required /></div>
                  <div className="hb-field"><label>Medication</label><input value={medForm.medicationLabel} onChange={(e) => setMedForm({ ...medForm, medicationLabel: e.target.value })} required /></div>
                  <div className="hb-field"><label>Dose</label><input value={medForm.doseValue} onChange={(e) => setMedForm({ ...medForm, doseValue: e.target.value })} placeholder="e.g. 500" required /></div>
                  <div className="hb-field"><label>Unit</label><input value={medForm.doseUnit} onChange={(e) => setMedForm({ ...medForm, doseUnit: e.target.value })} required /></div>
                  <div className="hb-field"><label>Schedule</label><input value={medForm.scheduleCode} onChange={(e) => setMedForm({ ...medForm, scheduleCode: e.target.value })} required /></div>
                  <div className="hb-field"><label>Days</label><input type="number" min="1" max="365" value={medForm.courseDays} onChange={(e) => setMedForm({ ...medForm, courseDays: e.target.value })} required /></div>
                  <div className="hb-field"><label>Encounter</label><select value={medForm.encounterRef} onChange={(e) => setMedForm({ ...medForm, encounterRef: e.target.value })}><option value="">None</option>{record.encounters.map((e) => <option key={e.encounter_ref} value={e.encounter_ref}>{e.encounter_ref}</option>)}</select></div>
                </div>
                <div className="hb-field"><label>Sig / Instructions</label><input value={medForm.sigText} onChange={(e) => setMedForm({ ...medForm, sigText: e.target.value })} required /></div>
                <button type="submit" className="hb-btn hb-btn-teal hb-btn-sm">Save Medication Order</button>
              </form>
            </div>

            {['PHYSICIAN', 'SPECIALIST'].includes(auth.clinician.role) && (
              <div className="hb-card">
                <h3 style={{ margin: '0 0 10px' }}>Emergency Profile Metadata & Surgical Events</h3>
                <form onSubmit={saveEmergencyBasics} style={{ marginBottom: 14, paddingBottom: 12, borderBottom: '1px solid #d2e0de' }}>
                  <div className="hb-form-row">
                    <div className="hb-field"><label>ABO Group</label><input value={emgBasics.aboGroup} onChange={(e) => setEmgBasics({ ...emgBasics, aboGroup: e.target.value })} placeholder="e.g. O+" /></div>
                    <div className="hb-field"><label>ABO Verification</label><select value={emgBasics.aboVerificationState} onChange={(e) => setEmgBasics({ ...emgBasics, aboVerificationState: e.target.value })}><option value="LAB_VERIFIED">LAB_VERIFIED</option><option value="CLINICIAN_RECORDED">CLINICIAN_RECORDED</option><option value="SELF_REPORTED">SELF_REPORTED</option><option value="UNVERIFIED">UNVERIFIED</option></select></div>
                    <div className="hb-field"><label>Set Allergy Entry (optional)</label><input value={emgBasics.allergiesText} onChange={(e) => setEmgBasics({ ...emgBasics, allergiesText: e.target.value })} placeholder="e.g. Sulfa drugs (rash)" /></div>
                    <div className="hb-field"><label>Allergy Verification</label><select value={emgBasics.allergiesVerificationState} onChange={(e) => setEmgBasics({ ...emgBasics, allergiesVerificationState: e.target.value })}><option value="LAB_VERIFIED">LAB_VERIFIED</option><option value="CLINICIAN_RECORDED">CLINICIAN_RECORDED</option><option value="SELF_REPORTED">SELF_REPORTED</option><option value="UNVERIFIED">UNVERIFIED</option></select></div>
                  </div>
                  <button type="submit" className="hb-btn hb-btn-teal hb-btn-sm">Update Emergency Basics</button>
                </form>

                {(record.surgeries || []).map((s) => (
                  <div key={s.surgery_ref} className="hb-timeline-item">
                    <strong>{s.procedure_title}</strong> <code>{s.surgery_ref}</code> · {String(s.performed_ts).slice(0, 10)} · <span className="hb-pill hb-pill-teal">{s.verification_state}</span>
                  </div>
                ))}

                <form onSubmit={addSurgery} style={{ marginTop: 10 }}>
                  <div className="hb-form-row">
                    <div className="hb-field"><label>Code</label><input value={surgForm.procedureCode} onChange={(e) => setSurgForm({ ...surgForm, procedureCode: e.target.value })} required /></div>
                    <div className="hb-field"><label>Surgery Title</label><input value={surgForm.procedureTitle} onChange={(e) => setSurgForm({ ...surgForm, procedureTitle: e.target.value })} required /></div>
                    <div className="hb-field"><label>Date Performed</label><input type="date" value={surgForm.performedDate} onChange={(e) => setSurgForm({ ...surgForm, performedDate: e.target.value })} required /></div>
                    <div className="hb-field"><label>Verification</label><select value={surgForm.verificationState} onChange={(e) => setSurgForm({ ...surgForm, verificationState: e.target.value })}><option value="CLINICIAN_RECORDED">CLINICIAN_RECORDED</option><option value="SELF_REPORTED">SELF_REPORTED</option><option value="LAB_VERIFIED">LAB_VERIFIED</option></select></div>
                  </div>
                  <button type="submit" className="hb-btn hb-btn-teal hb-btn-sm">Save Surgical Event</button>
                </form>
              </div>
            )}
          </>
        )}
      </main>

      {showRegister && (
        <div className="hb-modal-backdrop" onClick={() => setShowRegister(false)}>
          <div className="hb-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ margin: 0, color: '#0f2f31' }}>Register New Hospital B Person</h2>
              <button type="button" className="hb-btn hb-btn-ghost hb-btn-sm" onClick={() => setShowRegister(false)}><X size={15} /></button>
            </div>
            <p style={{ fontSize: 12.5, color: '#526b6d', marginTop: 0 }}>
              Generates a unique Hospital B person code (<code>HB-*</code>). Duplicate checks prevent accidental re-registration.
              Swasthya ID is <strong>optional</strong>.
            </p>
            {regError && <div className="hb-pill hb-pill-red" style={{ width: '100%', padding: '8px 10px', borderRadius: 8, marginBottom: 12 }}>{regError}</div>}
            <form onSubmit={registerPerson}>
              <div className="hb-form-row">
                <div className="hb-field"><label>Given Name *</label><input value={regForm.givenName} onChange={(e) => setRegForm({ ...regForm, givenName: e.target.value })} required /></div>
                <div className="hb-field"><label>Family Name *</label><input value={regForm.familyName} onChange={(e) => setRegForm({ ...regForm, familyName: e.target.value })} required /></div>
                <div className="hb-field"><label>Gender *</label><select value={regForm.genderCode} onChange={(e) => setRegForm({ ...regForm, genderCode: e.target.value })}><option value="male">male</option><option value="female">female</option><option value="other">other</option><option value="unknown">unknown</option></select></div>
              </div>
              <div className="hb-form-row">
                <div className="hb-field">
                  <label>Birth Date or Age *</label>
                  <div style={{ display: 'flex', gap: 6, marginBottom: 4 }}>
                    <button type="button" className={`hb-btn hb-btn-sm ${dobMode === 'dob' ? 'hb-btn-teal' : 'hb-btn-ghost'}`} onClick={() => setDobMode('dob')}>Birth Date</button>
                    <button type="button" className={`hb-btn hb-btn-sm ${dobMode === 'age' ? 'hb-btn-teal' : 'hb-btn-ghost'}`} onClick={() => setDobMode('age')}>Age</button>
                  </div>
                  {dobMode === 'dob' ? (
                    <input type="date" value={regForm.birthDate} onChange={(e) => setRegForm({ ...regForm, birthDate: e.target.value })} required />
                  ) : (
                    <input type="number" min="0" max="125" value={regForm.ageYears} onChange={(e) => setRegForm({ ...regForm, ageYears: e.target.value })} placeholder="Age in years" required />
                  )}
                </div>
                <div className="hb-field"><label>Mobile Number</label><input value={regForm.contactMobile} onChange={(e) => setRegForm({ ...regForm, contactMobile: e.target.value })} placeholder="+977-98..." /></div>
                <div className="hb-field"><label>City / Area</label><input value={regForm.cityArea} onChange={(e) => setRegForm({ ...regForm, cityArea: e.target.value })} /></div>
                <div className="hb-field"><label>ABO Group</label><input value={regForm.aboGroup} onChange={(e) => setRegForm({ ...regForm, aboGroup: e.target.value })} /></div>
              </div>
              <div className="hb-form-row">
                <div className="hb-field"><label>Postal Address</label><input value={regForm.postalAddress} onChange={(e) => setRegForm({ ...regForm, postalAddress: e.target.value })} /></div>
                <div className="hb-field"><label>Risk Flags (comma-separated)</label><input value={regForm.riskFlags} onChange={(e) => setRegForm({ ...regForm, riskFlags: e.target.value })} placeholder="e.g. asthma, diabetes" /></div>
                <div className="hb-field"><label>Emergency Contact</label><input value={regForm.emergencyContact} onChange={(e) => setRegForm({ ...regForm, emergencyContact: e.target.value })} /></div>
              </div>
              <div style={{ padding: 12, background: '#f3f7f6', border: '1px solid #d2e0de', borderRadius: 10, marginBottom: 14 }}>
                <div className="hb-field" style={{ marginBottom: 4 }}>
                  <label>Optional Swasthya ID</label>
                  <input value={regForm.swasthyaId} onChange={(e) => setRegForm({ ...regForm, swasthyaId: e.target.value })} placeholder="e.g. SW-10001 (leave blank if none)" />
                </div>
                <div style={{ fontSize: 11.5, color: '#526b6d' }}>
                  Creates a <strong>PENDING</strong> link request only; never auto-verifies ownership or grants record-sharing consent.
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="hb-btn hb-btn-ghost" onClick={() => setShowRegister(false)}>Cancel</button>
                <button type="submit" className="hb-btn hb-btn-teal" disabled={regBusy}>{regBusy ? 'Registering...' : 'Register Person'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewDoc && (
        <div className="hb-modal-backdrop" onClick={() => setPreviewDoc(null)}>
          <div className="hb-modal hb-modal-wide" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div>
                <h3 style={{ margin: 0, color: '#0f2f31' }}>{previewDoc.title}</h3>
                <div style={{ fontSize: 12, color: '#526b6d' }}>
                  {auth.hospital.name} · <code>{previewDoc.attachment_ref}</code> · {previewDoc.content_type} · {formatBytes(previewDoc.byte_length)}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <a className="hb-btn hb-btn-teal hb-btn-sm" style={{ textDecoration: 'none' }} href={`/api/hms/documents/${encodeURIComponent(previewDoc.attachment_ref)}/content?download=1`}>
                  <Download size={13} /> Download
                </a>
                <button type="button" className="hb-btn hb-btn-ghost hb-btn-sm" onClick={() => setPreviewDoc(null)}><X size={15} /></button>
              </div>
            </div>
            {previewDoc.content_type === 'application/pdf' ? (
              <iframe title={previewDoc.title} className="hb-doc-preview" src={`/api/hms/documents/${encodeURIComponent(previewDoc.attachment_ref)}/content`} />
            ) : (
              <div style={{ textAlign: 'center', background: '#f3f7f6', padding: 12, borderRadius: 10, border: '1px solid #d2e0de' }}>
                <img
                  src={`/api/hms/documents/${encodeURIComponent(previewDoc.attachment_ref)}/content`}
                  alt={previewDoc.title}
                  style={{ maxWidth: '100%', maxHeight: 540, borderRadius: 6 }}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
