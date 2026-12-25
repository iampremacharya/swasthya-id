import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Building2,
  ClipboardList,
  Database,
  Download,
  Eye,
  FileUp,
  FlaskConical,
  Link2,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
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

function linkBadgeClass(status) {
  if (status === 'VERIFIED') return 'ha-badge-ok';
  if (status === 'PENDING') return 'ha-badge-warn';
  if (status === 'REJECTED' || status === 'FAILED') return 'ha-badge-err';
  return 'ha-badge-muted';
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
  const [username, setUsername] = useState('dr.bhattarai');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  const [overview, setOverview] = useState(null);
  const [fhirMeta, setFhirMeta] = useState(null);
  const [patients, setPatients] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [chart, setChart] = useState(null);
  const [tab, setTab] = useState('visits');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [showRegister, setShowRegister] = useState(false);
  const [dobMode, setDobMode] = useState('dob');
  const [regForm, setRegForm] = useState({
    fullName: '',
    dob: '',
    ageYears: '',
    sex: 'M',
    phoneNumber: '',
    district: 'Dhading',
    municipality: '',
    addressLine: '',
    bloodType: 'O+',
    allergiesText: '',
    emergencyContact: '',
    swasthyaId: '',
  });
  const [regBusy, setRegBusy] = useState(false);
  const [regError, setRegError] = useState('');

  const [linkInput, setLinkInput] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);

  const [visitForm, setVisitForm] = useState({ deptName: 'General Medicine', visitType: 'OPD', chiefComplaint: '', clinicalNotes: '' });
  const [diagForm, setDiagForm] = useState({ visitId: '', diagnosisCode: 'SYN-HA-DX', diagnosisTitle: '', severity: 'MODERATE', clinicalStatus: 'active', notes: '', isCritical: false });
  const [labForm, setLabForm] = useState({ visitId: '', testCode: 'SYN-CBC-WBC', testName: '', resultNumeric: '', resultText: '', resultUnit: '', referenceRange: '', abnormalFlag: 'NORMAL' });
  const [imgForm, setImgForm] = useState({ visitId: '', modality: 'X-RAY', studyCode: 'SYN-IMG-DX', studyTitle: '', findings: '', impression: '' });
  const [rxForm, setRxForm] = useState({ visitId: '', drugCode: 'SYN-DRUG-NEW', drugName: '', dosage: '', frequency: 'Once daily', route: 'Oral', durationDays: 7, instructions: '', rxStatus: 'active' });

  const [docForm, setDocForm] = useState({ title: '', category: 'BLOOD_TEST', description: '', visitId: '', file: null });
  const [docBusy, setDocBusy] = useState(false);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [emgBasics, setEmgBasics] = useState({ bloodType: '', bloodTypeVerificationStatus: 'CLINICIAN_RECORDED', allergiesText: '', allergiesVerificationStatus: 'SELF_REPORTED' });
  const [surgForm, setSurgForm] = useState({ visitId: '', procedureCode: 'SYN-SURG', procedureName: '', performedDate: '', isMajor: true, outcomeSummary: '', verificationStatus: 'CLINICIAN_RECORDED' });

  const loadPatientsAndOverview = useCallback(
    async (query = searchQuery) => {
      const params = query.trim() ? `?search=${encodeURIComponent(query.trim())}` : '';
      const [ov, pts] = await Promise.all([apiFetch('/api/hms/overview'), apiFetch(`/api/hms/patients${params}`)]);
      setOverview(ov);
      setPatients(pts);
      return pts;
    },
    [searchQuery]
  );

  const loadChart = useCallback(async (id) => {
    if (!id) return null;
    const data = await apiFetch(`/api/hms/patients/${encodeURIComponent(id)}`);
    setChart(data);
    setEmgBasics({
      bloodType: data.patient?.blood_type || '',
      bloodTypeVerificationStatus: data.patient?.blood_type_verification_status || 'CLINICIAN_RECORDED',
      allergiesText: data.patient?.allergies_text || '',
      allergiesVerificationStatus: data.patient?.allergies_verification_status || 'SELF_REPORTED',
    });
    return data;
  }, []);

  useEffect(() => {
    apiFetch('/api/hms/auth/me')
      .then((data) => setAuth(data))
      .catch(() => setAuth(null))
      .finally(() => setChecking(false));
    fetch('/fhir/metadata').then((r) => r.json()).then(setFhirMeta).catch(() => {});
  }, []);

  useEffect(() => {
    if (!auth) return;
    loadPatientsAndOverview('')
      .then((pts) => {
        if (pts.length && !selectedId) setSelectedId(pts[0].local_patient_id);
      })
      .catch((err) => setError(err.message));
  }, [auth]);

  useEffect(() => {
    if (!auth || !selectedId) return;
    loadChart(selectedId).catch((err) => setError(err.message));
  }, [auth, selectedId, loadChart]);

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

  async function handleSearchSubmit(e) {
    e.preventDefault();
    setError('');
    try {
      await loadPatientsAndOverview(searchQuery);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRegisterPatient(e) {
    e.preventDefault();
    setRegError('');
    setError('');
    setNotice('');
    setRegBusy(true);
    try {
      const payload = {
        fullName: regForm.fullName,
        dob: dobMode === 'dob' ? regForm.dob : '',
        ageYears: dobMode === 'age' && regForm.ageYears !== '' ? Number(regForm.ageYears) : null,
        sex: regForm.sex,
        phoneNumber: regForm.phoneNumber,
        district: regForm.district,
        municipality: regForm.municipality,
        addressLine: regForm.addressLine,
        bloodType: regForm.bloodType,
        allergiesText: regForm.allergiesText,
        emergencyContact: regForm.emergencyContact,
        swasthyaId: regForm.swasthyaId,
      };
      const result = await apiFetch('/api/hms/patients', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setShowRegister(false);
      setRegForm({
        fullName: '',
        dob: '',
        ageYears: '',
        sex: 'M',
        phoneNumber: '',
        district: 'Dhading',
        municipality: '',
        addressLine: '',
        bloodType: 'O+',
        allergiesText: '',
        emergencyContact: '',
        swasthyaId: '',
      });
      await loadPatientsAndOverview('');
      setSearchQuery('');
      setSelectedId(result.patient.local_patient_id);
      await loadChart(result.patient.local_patient_id);
      if (result.linkResult) {
        if (result.linkResult.ok) {
          setNotice(`Registered ${result.patient.local_patient_id}. ${result.linkResult.message}`);
        } else {
          setNotice(`Registered ${result.patient.local_patient_id} locally (intact & unlinked). Linking failed: ${result.linkResult.message}`);
        }
      } else {
        setNotice(`Registered new patient ${result.patient.local_patient_id} in swasthya_hospital_a (Swasthya ID optional / not linked).`);
      }
    } catch (err) {
      setRegError(err.message);
    } finally {
      setRegBusy(false);
    }
  }

  async function handleInitiateLink(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setLinkBusy(true);
    try {
      const result = await apiFetch(`/api/hms/patients/${encodeURIComponent(selectedId)}/link-swasthya`, {
        method: 'POST',
        body: JSON.stringify({ swasthyaId: linkInput.trim().toUpperCase() }),
      });
      setLinkInput('');
      await loadChart(selectedId);
      await loadPatientsAndOverview();
      setNotice(result.linkResult.message);
    } catch (err) {
      setError(err.message);
      await loadChart(selectedId).catch(() => {});
    } finally {
      setLinkBusy(false);
    }
  }

  async function handleSyncLink() {
    setError('');
    setNotice('');
    try {
      const data = await apiFetch(`/api/hms/patients/${encodeURIComponent(selectedId)}/sync-link`, { method: 'POST' });
      await loadChart(selectedId);
      await loadPatientsAndOverview();
      setNotice(`Link status refreshed: ${data.patient.swasthya_link_status}`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function submitVisit(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/hms/visits', { method: 'POST', body: JSON.stringify({ localPatientId: selectedId, ...visitForm }) });
      setVisitForm({ deptName: 'General Medicine', visitType: 'OPD', chiefComplaint: '', clinicalNotes: '' });
      await loadChart(selectedId);
      await loadPatientsAndOverview();
      setNotice('New visit saved to swasthya_hospital_a database.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function submitDiagnosis(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/hms/diagnoses', {
        method: 'POST',
        body: JSON.stringify({ localPatientId: selectedId, ...diagForm, visitId: diagForm.visitId || null }),
      });
      setDiagForm({ visitId: '', diagnosisCode: 'SYN-HA-DX', diagnosisTitle: '', severity: 'MODERATE', clinicalStatus: 'active', notes: '', isCritical: false });
      await loadChart(selectedId);
      setNotice('Diagnosis recorded in swasthya_hospital_a.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function saveEmergencyBasics(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiFetch(`/api/hms/patients/${encodeURIComponent(selectedId)}/emergency-basics`, {
        method: 'PATCH',
        body: JSON.stringify(emgBasics),
      });
      await loadChart(selectedId);
      await loadPatientsAndOverview();
      setNotice('Emergency-profile blood group / allergy metadata saved to swasthya_hospital_a.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function submitSurgery(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/hms/surgeries', {
        method: 'POST',
        body: JSON.stringify({ localPatientId: selectedId, ...surgForm, visitId: surgForm.visitId || null }),
      });
      setSurgForm({ visitId: '', procedureCode: 'SYN-SURG', procedureName: '', performedDate: '', isMajor: true, outcomeSummary: '', verificationStatus: 'CLINICIAN_RECORDED' });
      await loadChart(selectedId);
      setNotice('Surgical procedure recorded in swasthya_hospital_a.');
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
          visitId: labForm.visitId || null,
          testCode: labForm.testCode,
          testName: labForm.testName,
          resultNumeric: labForm.resultNumeric !== '' ? Number(labForm.resultNumeric) : null,
          resultText: labForm.resultText || null,
          resultUnit: labForm.resultUnit,
          referenceRange: labForm.referenceRange,
          abnormalFlag: labForm.abnormalFlag,
        }),
      });
      setLabForm({ visitId: '', testCode: 'SYN-CBC-WBC', testName: '', resultNumeric: '', resultText: '', resultUnit: '', referenceRange: '', abnormalFlag: 'NORMAL' });
      await loadChart(selectedId);
      await loadPatientsAndOverview();
      setNotice('New lab report saved to swasthya_hospital_a database.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function submitImaging(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/hms/imaging', {
        method: 'POST',
        body: JSON.stringify({ localPatientId: selectedId, ...imgForm, visitId: imgForm.visitId || null }),
      });
      setImgForm({ visitId: '', modality: 'X-RAY', studyCode: 'SYN-IMG-DX', studyTitle: '', findings: '', impression: '' });
      await loadChart(selectedId);
      await loadPatientsAndOverview();
      setNotice('Imaging / diagnostic report saved to swasthya_hospital_a.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function submitPrescription(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await apiFetch('/api/hms/prescriptions', {
        method: 'POST',
        body: JSON.stringify({
          localPatientId: selectedId,
          ...rxForm,
          visitId: rxForm.visitId || null,
          durationDays: Number(rxForm.durationDays),
        }),
      });
      setRxForm({ visitId: '', drugCode: 'SYN-DRUG-NEW', drugName: '', dosage: '', frequency: 'Once daily', route: 'Oral', durationDays: 7, instructions: '', rxStatus: 'active' });
      await loadChart(selectedId);
      await loadPatientsAndOverview();
      setNotice('Prescription saved to swasthya_hospital_a.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function submitDocument(e) {
    e.preventDefault();
    if (!docForm.file) {
      setError('Select a PDF, JPG/JPEG, or PNG file first.');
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
      if (docForm.visitId) fd.append('visitId', docForm.visitId);
      fd.append('file', docForm.file);

      await apiFetch(`/api/hms/patients/${encodeURIComponent(selectedId)}/documents`, {
        method: 'POST',
        body: fd,
      });
      setDocForm({ title: '', category: 'BLOOD_TEST', description: '', visitId: '', file: null });
      setFileInputKey((k) => k + 1);
      await loadChart(selectedId);
      await loadPatientsAndOverview();
      setNotice('Document stored in Hospital A local file storage and metadata saved in swasthya_hospital_a.');
    } catch (err) {
      setError(err.message);
    } finally {
      setDocBusy(false);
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
            Standalone hospital management system backed exclusively by PostgreSQL database <code>swasthya_hospital_a</code> and local document storage.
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
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button className="ha-btn ha-btn-primary" style={{ background: '#2d74b8' }} onClick={() => { setRegError(''); setShowRegister(true); }}>
            <UserPlus size={14} /> Register Patient
          </button>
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
        <span>Backend API: <code>:4101</code> · Local file storage isolated from Central Swasthya ID</span>
      </div>

      <main className="ha-main">
        {error && <div className="ha-badge ha-badge-err" style={{ width: '100%', padding: '10px 14px', borderRadius: 6, marginBottom: 14 }}>{error}</div>}
        {notice && <div className="ha-badge ha-badge-ok" style={{ width: '100%', padding: '10px 14px', borderRadius: 6, marginBottom: 14 }}>{notice}</div>}

        {overview && (
          <div className="ha-kpi-row">
            <div className="ha-kpi"><div className="ha-kpi-label">Patient Master</div><div className="ha-kpi-value">{overview.counts.patients}</div></div>
            <div className="ha-kpi"><div className="ha-kpi-label">Visit History</div><div className="ha-kpi-value">{overview.counts.visits}</div></div>
            <div className="ha-kpi"><div className="ha-kpi-label">Lab Reports</div><div className="ha-kpi-value">{overview.counts.labReports}</div></div>
            <div className="ha-kpi"><div className="ha-kpi-label">Imaging</div><div className="ha-kpi-value">{overview.counts.imaging}</div></div>
            <div className="ha-kpi"><div className="ha-kpi-label">Prescriptions</div><div className="ha-kpi-value">{overview.counts.prescriptions}</div></div>
            <div className="ha-kpi"><div className="ha-kpi-label">Documents</div><div className="ha-kpi-value">{overview.counts.documents}</div></div>
          </div>
        )}

        <div className="ha-grid">
          <aside className="ha-panel">
            <div className="ha-panel-header">
              <span>Local Patient Register</span>
              <span className="ha-badge ha-badge-blue">patient_master</span>
            </div>
            <form className="ha-search-wrap" onSubmit={handleSearchSubmit}>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, MRN, phone, Swasthya ID"
                />
                <button type="submit" className="ha-btn ha-btn-ghost" title="Search"><Search size={14} /></button>
              </div>
            </form>
            <div>
              {patients.length === 0 ? (
                <div style={{ padding: 20, color: '#5b6b7d', fontSize: 13 }}>No patients match search.</div>
              ) : (
                patients.map((p) => (
                  <button
                    key={p.local_patient_id}
                    className={`ha-patient-row ${selectedId === p.local_patient_id ? 'active' : ''}`}
                    onClick={() => setSelectedId(p.local_patient_id)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ color: '#16324f' }}>{p.full_name}</strong>
                      <code style={{ fontSize: 12, color: '#235d93', fontWeight: 700 }}>{p.local_patient_id}</code>
                    </div>
                    <div style={{ fontSize: 12, color: '#5b6b7d', marginTop: 4 }}>
                      {p.sex} · Blood {p.blood_type || '—'} · {p.municipality || p.district || 'Local'}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 5 }}>
                      <span style={{ fontSize: 11, color: '#5b6b7d' }}>
                        {p.visit_count} visits · {p.lab_count} labs · {p.doc_count} docs
                      </span>
                      <span className={`ha-badge ${linkBadgeClass(p.swasthya_link_status)}`}>
                        {p.swasthya_link_status === 'VERIFIED' ? `Linked ${p.linked_swasthya_id}` : p.swasthya_link_status}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </aside>

          <section className="ha-panel">
            {!chart ? (
              <div style={{ padding: 32, color: '#5b6b7d' }}>Select or register a patient.</div>
            ) : (
              <>
                <div className="ha-panel-header">
                  <div>
                    <div style={{ fontSize: 16 }}>
                      {chart.patient.full_name} <code style={{ marginLeft: 8, fontSize: 13 }}>{chart.patient.local_patient_id}</code>
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 400, color: '#5b6b7d', marginTop: 2 }}>
                      DOB: {String(chart.patient.dob).slice(0, 10)} · {chart.patient.sex} · {chart.patient.phone_number || 'No phone'} · {chart.patient.district || '—'} · Allergies: {chart.patient.allergies_text || 'None'}
                    </div>
                  </div>
                  <span className="ha-badge ha-badge-warn">Hospital A Owned Record</span>
                </div>

                <div className="ha-link-box">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <Link2 size={15} color="#235d93" />
                    <strong style={{ color: '#16324f', fontSize: 13 }}>Swasthya ID Status:</strong>
                    <span className={`ha-badge ${linkBadgeClass(chart.patient.swasthya_link_status)}`}>
                      {chart.patient.swasthya_link_status}
                    </span>
                    {chart.patient.linked_swasthya_id && (
                      <code style={{ fontSize: 12 }}>{chart.patient.linked_swasthya_id}</code>
                    )}
                    {chart.patient.swasthya_link_status === 'PENDING' && (
                      <span style={{ fontSize: 12, color: '#92400e' }}>
                        Awaiting patient confirmation via simulated OTP in Swasthya ID Portal.
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    {chart.patient.swasthya_link_status === 'PENDING' && (
                      <button type="button" className="ha-btn ha-btn-ghost" onClick={handleSyncLink}>
                        <RefreshCw size={13} /> Refresh Status
                      </button>
                    )}
                    {chart.patient.swasthya_link_status !== 'VERIFIED' && (
                      <form onSubmit={handleInitiateLink} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <input
                          value={linkInput}
                          onChange={(e) => setLinkInput(e.target.value)}
                          placeholder="e.g. SW-10001"
                          style={{ padding: '6px 9px', border: '1px solid #d5dde7', borderRadius: 5, width: 130, fontSize: 12 }}
                          required
                        />
                        <button type="submit" className="ha-btn ha-btn-primary" disabled={linkBusy}>
                          <Link2 size={13} /> {linkBusy ? 'Sending...' : 'Request Link'}
                        </button>
                      </form>
                    )}
                  </div>
                </div>

                <div className="ha-tabs">
                  <button className={`ha-tab ${tab === 'visits' ? 'active' : ''}`} onClick={() => setTab('visits')}>Visits ({chart.visits.length})</button>
                  <button className={`ha-tab ${tab === 'diagnoses' ? 'active' : ''}`} onClick={() => setTab('diagnoses')}>Diagnoses ({chart.diagnoses.length})</button>
                  <button className={`ha-tab ${tab === 'labs' ? 'active' : ''}`} onClick={() => setTab('labs')}>Lab Reports ({chart.labs.length})</button>
                  <button className={`ha-tab ${tab === 'imaging' ? 'active' : ''}`} onClick={() => setTab('imaging')}>Imaging ({chart.imaging.length})</button>
                  <button className={`ha-tab ${tab === 'rx' ? 'active' : ''}`} onClick={() => setTab('rx')}>Prescriptions ({chart.prescriptions.length})</button>
                  <button className={`ha-tab ${tab === 'docs' ? 'active' : ''}`} onClick={() => setTab('docs')}>Documents ({chart.documents.length})</button>
                  <button className={`ha-tab ${tab === 'emergency' ? 'active' : ''}`} onClick={() => setTab('emergency')}>Surgeries & Basics ({(chart.surgeries || []).length})</button>
                </div>

                <div style={{ padding: 16 }}>
                  {tab === 'emergency' && (
                    <div>
                      <form onSubmit={saveEmergencyBasics} style={{ marginBottom: 20, paddingBottom: 16, borderBottom: '1px solid #d5dde7' }}>
                        <div style={{ fontWeight: 600, color: '#16324f', marginBottom: 8 }}>Blood Group & Allergy Verification Metadata</div>
                        <div className="ha-form-grid">
                          <div className="ha-field"><label>Blood Group</label><input value={emgBasics.bloodType} onChange={(e) => setEmgBasics({ ...emgBasics, bloodType: e.target.value })} placeholder="e.g. A+" /></div>
                          <div className="ha-field"><label>Blood Verification</label><select value={emgBasics.bloodTypeVerificationStatus} onChange={(e) => setEmgBasics({ ...emgBasics, bloodTypeVerificationStatus: e.target.value })}><option value="LAB_VERIFIED">LAB_VERIFIED</option><option value="CLINICIAN_RECORDED">CLINICIAN_RECORDED</option><option value="SELF_REPORTED">SELF_REPORTED</option><option value="UNVERIFIED">UNVERIFIED</option></select></div>
                          <div className="ha-field"><label>Known Allergies</label><input value={emgBasics.allergiesText} onChange={(e) => setEmgBasics({ ...emgBasics, allergiesText: e.target.value })} placeholder="Leave blank if not recorded" /></div>
                          <div className="ha-field"><label>Allergy Verification</label><select value={emgBasics.allergiesVerificationStatus} onChange={(e) => setEmgBasics({ ...emgBasics, allergiesVerificationStatus: e.target.value })}><option value="LAB_VERIFIED">LAB_VERIFIED</option><option value="CLINICIAN_RECORDED">CLINICIAN_RECORDED</option><option value="SELF_REPORTED">SELF_REPORTED</option><option value="UNVERIFIED">UNVERIFIED</option></select></div>
                        </div>
                        <button type="submit" className="ha-btn ha-btn-primary">Update Emergency Basics</button>
                      </form>

                      <div style={{ fontWeight: 600, color: '#16324f', marginBottom: 8 }}>Surgical Procedures</div>
                      {(chart.surgeries || []).length === 0 ? (
                        <div style={{ fontSize: 13, color: '#5b6b7d', marginBottom: 12 }}>No surgical procedures recorded.</div>
                      ) : (
                        <table className="ha-table" style={{ marginBottom: 14 }}>
                          <thead><tr><th>ID</th><th>Procedure</th><th>Performed</th><th>Major</th><th>Verification</th></tr></thead>
                          <tbody>
                            {(chart.surgeries || []).map((s) => (
                              <tr key={s.procedure_id}>
                                <td><code>{s.procedure_id}</code></td>
                                <td><strong>{s.procedure_name}</strong></td>
                                <td>{String(s.performed_date).slice(0, 10)}</td>
                                <td>{s.is_major ? 'YES' : 'No'}</td>
                                <td><span className="ha-badge ha-badge-blue">{s.verification_status}</span></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                      {auth.staff.role === 'DOCTOR' && (
                        <form onSubmit={submitSurgery} style={{ paddingTop: 12, borderTop: '1px solid #d5dde7' }}>
                          <div style={{ fontWeight: 600, color: '#16324f', marginBottom: 8 }}>Record Major Surgery</div>
                          <div className="ha-form-grid">
                            <div className="ha-field"><label>Code</label><input value={surgForm.procedureCode} onChange={(e) => setSurgForm({ ...surgForm, procedureCode: e.target.value })} required /></div>
                            <div className="ha-field"><label>Procedure Name</label><input value={surgForm.procedureName} onChange={(e) => setSurgForm({ ...surgForm, procedureName: e.target.value })} required /></div>
                            <div className="ha-field"><label>Date Performed</label><input type="date" value={surgForm.performedDate} onChange={(e) => setSurgForm({ ...surgForm, performedDate: e.target.value })} required /></div>
                            <div className="ha-field"><label>Verification</label><select value={surgForm.verificationStatus} onChange={(e) => setSurgForm({ ...surgForm, verificationStatus: e.target.value })}><option value="CLINICIAN_RECORDED">CLINICIAN_RECORDED</option><option value="SELF_REPORTED">SELF_REPORTED</option><option value="LAB_VERIFIED">LAB_VERIFIED</option></select></div>
                          </div>
                          <button type="submit" className="ha-btn ha-btn-primary">Save Surgery</button>
                        </form>
                      )}
                    </div>
                  )}

                  {tab === 'visits' && (
                    <>
                      <table className="ha-table">
                        <thead><tr><th>Visit ID</th><th>Date</th><th>Dept / Type</th><th>Complaint</th><th>Notes / Author</th></tr></thead>
                        <tbody>
                          {chart.visits.map((v) => (
                            <tr key={v.visit_id}>
                              <td><code>{v.visit_id}</code></td>
                              <td>{new Date(v.visit_date).toLocaleDateString()}</td>
                              <td>{v.dept_name}<br /><span className="ha-badge ha-badge-blue">{v.visit_type}</span></td>
                              <td>{v.chief_complaint}</td>
                              <td>{v.clinical_notes}<div style={{ fontSize: 11, color: '#5b6b7d', marginTop: 3 }}>By: {v.attending_doctor} · {auth.hospital.name}</div></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <form onSubmit={submitVisit} style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid #d5dde7' }}>
                        <div style={{ fontWeight: 600, color: '#16324f', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Plus size={15} /> Create Consultation / Encounter
                        </div>
                        <div className="ha-form-grid">
                          <div className="ha-field"><label>Department</label><input value={visitForm.deptName} onChange={(e) => setVisitForm({ ...visitForm, deptName: e.target.value })} required /></div>
                          <div className="ha-field"><label>Visit Type</label><select value={visitForm.visitType} onChange={(e) => setVisitForm({ ...visitForm, visitType: e.target.value })}><option>OPD</option><option>EMERGENCY</option><option>IPD</option><option>FOLLOW_UP</option></select></div>
                        </div>
                        <div className="ha-field"><label>Chief Complaint</label><input value={visitForm.chiefComplaint} onChange={(e) => setVisitForm({ ...visitForm, chiefComplaint: e.target.value })} required /></div>
                        <div className="ha-field"><label>Consultation Notes</label><textarea rows={2} value={visitForm.clinicalNotes} onChange={(e) => setVisitForm({ ...visitForm, clinicalNotes: e.target.value })} /></div>
                        <button type="submit" className="ha-btn ha-btn-primary"><ClipboardList size={14} /> Save Visit</button>
                      </form>
                    </>
                  )}

                  {tab === 'diagnoses' && (
                    <>
                      <table className="ha-table">
                        <thead><tr><th>ID</th><th>Date</th><th>Code</th><th>Diagnosis</th><th>Severity / Status</th><th>Notes / Author</th></tr></thead>
                        <tbody>
                          {chart.diagnoses.map((d) => (
                            <tr key={d.diag_id}>
                              <td><code>{d.diag_id}</code></td>
                              <td>{String(d.diagnosed_date).slice(0, 10)}</td>
                              <td><code>{d.diagnosis_code}</code></td>
                              <td><strong>{d.diagnosis_title}</strong>{d.visit_id && <div style={{ fontSize: 11, color: '#5b6b7d' }}>Visit: {d.visit_id}</div>}</td>
                              <td><span className="ha-badge ha-badge-blue">{d.severity}</span> <span className={`ha-badge ${d.clinical_status === 'active' ? 'ha-badge-warn' : 'ha-badge-ok'}`}>{d.clinical_status}</span></td>
                              <td>{d.notes}<div style={{ fontSize: 11, color: '#5b6b7d', marginTop: 3 }}>By: {d.recorded_by}</div></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <form onSubmit={submitDiagnosis} style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid #d5dde7' }}>
                        <div style={{ fontWeight: 600, color: '#16324f', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}><Plus size={15} /> Add Diagnosis</div>
                        <div className="ha-form-grid">
                          <div className="ha-field"><label>Code (Synthetic)</label><input value={diagForm.diagnosisCode} onChange={(e) => setDiagForm({ ...diagForm, diagnosisCode: e.target.value })} required /></div>
                          <div className="ha-field"><label>Diagnosis Title</label><input value={diagForm.diagnosisTitle} onChange={(e) => setDiagForm({ ...diagForm, diagnosisTitle: e.target.value })} required /></div>
                          <div className="ha-field"><label>Severity</label><select value={diagForm.severity} onChange={(e) => setDiagForm({ ...diagForm, severity: e.target.value })}><option>MILD</option><option>MODERATE</option><option>SEVERE</option></select></div>
                          <div className="ha-field"><label>Status</label><select value={diagForm.clinicalStatus} onChange={(e) => setDiagForm({ ...diagForm, clinicalStatus: e.target.value })}><option>active</option><option>resolved</option><option>remission</option></select></div>
                          <div className="ha-field"><label>Associated Visit</label><select value={diagForm.visitId} onChange={(e) => setDiagForm({ ...diagForm, visitId: e.target.value })}><option value="">None</option>{chart.visits.map((v) => <option key={v.visit_id} value={v.visit_id}>{v.visit_id} — {v.dept_name}</option>)}</select></div>
                        </div>
                        <div className="ha-field"><label>Notes</label><textarea rows={2} value={diagForm.notes} onChange={(e) => setDiagForm({ ...diagForm, notes: e.target.value })} /></div>
                        <label style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10, fontSize: 12.5 }}>
                          <input type="checkbox" checked={Boolean(diagForm.isCritical)} onChange={(e) => setDiagForm({ ...diagForm, isCritical: e.target.checked })} />
                          Mark as critical condition (included in emergency profile while active)
                        </label>
                        <button type="submit" className="ha-btn ha-btn-primary">Save Diagnosis</button>
                      </form>
                    </>
                  )}

                  {tab === 'labs' && (
                    <>
                      <table className="ha-table">
                        <thead><tr><th>Lab ID</th><th>Collected</th><th>Test</th><th>Result</th><th>Ref Range</th><th>Flag / Author</th></tr></thead>
                        <tbody>
                          {chart.labs.map((l) => (
                            <tr key={l.lab_id}>
                              <td><code>{l.lab_id}</code></td>
                              <td>{new Date(l.collected_at).toLocaleDateString()}</td>
                              <td><strong>{l.test_name}</strong><br /><code style={{ fontSize: 11 }}>{l.test_code}</code></td>
                              <td>{l.result_numeric !== null ? `${l.result_numeric} ${l.result_unit}` : l.result_text}</td>
                              <td>{l.reference_range}</td>
                              <td><span className={`ha-badge ${l.abnormal_flag === 'NORMAL' ? 'ha-badge-ok' : 'ha-badge-err'}`}>{l.abnormal_flag}</span><div style={{ fontSize: 11, color: '#5b6b7d', marginTop: 3 }}>By: {l.verified_by}</div></td>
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
                          <div className="ha-field"><label>Text Result (if qualitative)</label><input value={labForm.resultText} onChange={(e) => setLabForm({ ...labForm, resultText: e.target.value })} placeholder="e.g. Negative" /></div>
                          <div className="ha-field"><label>Unit</label><input value={labForm.resultUnit} onChange={(e) => setLabForm({ ...labForm, resultUnit: e.target.value })} placeholder="e.g. 10^3/uL" /></div>
                          <div className="ha-field"><label>Ref Range</label><input value={labForm.referenceRange} onChange={(e) => setLabForm({ ...labForm, referenceRange: e.target.value })} placeholder="4.0 - 11.0" /></div>
                          <div className="ha-field"><label>Flag</label><select value={labForm.abnormalFlag} onChange={(e) => setLabForm({ ...labForm, abnormalFlag: e.target.value })}><option>NORMAL</option><option>HIGH</option><option>LOW</option><option>ABNORMAL</option></select></div>
                          <div className="ha-field"><label>Associated Visit</label><select value={labForm.visitId} onChange={(e) => setLabForm({ ...labForm, visitId: e.target.value })}><option value="">None</option>{chart.visits.map((v) => <option key={v.visit_id} value={v.visit_id}>{v.visit_id}</option>)}</select></div>
                        </div>
                        <button type="submit" className="ha-btn ha-btn-primary"><Activity size={14} /> Record Lab Result</button>
                      </form>
                    </>
                  )}

                  {tab === 'imaging' && (
                    <>
                      <table className="ha-table">
                        <thead><tr><th>Report ID</th><th>Date</th><th>Modality / Study</th><th>Findings</th><th>Impression / Author</th></tr></thead>
                        <tbody>
                          {chart.imaging.map((i) => (
                            <tr key={i.report_id}>
                              <td><code>{i.report_id}</code></td>
                              <td>{new Date(i.performed_at).toLocaleDateString()}</td>
                              <td><span className="ha-badge ha-badge-blue">{i.modality}</span><br /><strong>{i.study_title}</strong></td>
                              <td>{i.findings}</td>
                              <td>{i.impression}<div style={{ fontSize: 11, color: '#5b6b7d', marginTop: 3 }}>By: {i.radiologist_name}</div></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <form onSubmit={submitImaging} style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid #d5dde7' }}>
                        <div style={{ fontWeight: 600, color: '#16324f', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}><Plus size={15} /> Add Diagnostic / Imaging Report</div>
                        <div className="ha-form-grid">
                          <div className="ha-field"><label>Modality</label><select value={imgForm.modality} onChange={(e) => setImgForm({ ...imgForm, modality: e.target.value })}><option>X-RAY</option><option>ULTRASOUND</option><option>CT</option><option>MRI</option><option>ECG</option><option>SPIROMETRY</option></select></div>
                          <div className="ha-field"><label>Study Code</label><input value={imgForm.studyCode} onChange={(e) => setImgForm({ ...imgForm, studyCode: e.target.value })} required /></div>
                          <div className="ha-field"><label>Study Title</label><input value={imgForm.studyTitle} onChange={(e) => setImgForm({ ...imgForm, studyTitle: e.target.value })} required /></div>
                          <div className="ha-field"><label>Associated Visit</label><select value={imgForm.visitId} onChange={(e) => setImgForm({ ...imgForm, visitId: e.target.value })}><option value="">None</option>{chart.visits.map((v) => <option key={v.visit_id} value={v.visit_id}>{v.visit_id}</option>)}</select></div>
                        </div>
                        <div className="ha-field"><label>Findings</label><textarea rows={2} value={imgForm.findings} onChange={(e) => setImgForm({ ...imgForm, findings: e.target.value })} required /></div>
                        <div className="ha-field"><label>Impression</label><input value={imgForm.impression} onChange={(e) => setImgForm({ ...imgForm, impression: e.target.value })} required /></div>
                        <button type="submit" className="ha-btn ha-btn-primary">Save Diagnostic Report</button>
                      </form>
                    </>
                  )}

                  {tab === 'rx' && (
                    <>
                      <table className="ha-table">
                        <thead><tr><th>Rx ID</th><th>Date</th><th>Drug</th><th>Dosage / Frequency</th><th>Instructions / Author</th><th>Status</th></tr></thead>
                        <tbody>
                          {chart.prescriptions.map((rx) => (
                            <tr key={rx.rx_id}>
                              <td><code>{rx.rx_id}</code></td>
                              <td>{new Date(rx.prescribed_on).toLocaleDateString()}</td>
                              <td><strong>{rx.drug_name}</strong></td>
                              <td>{rx.dosage} · {rx.frequency} ({rx.route}, {rx.duration_days}d)</td>
                              <td>{rx.instructions}<div style={{ fontSize: 11, color: '#5b6b7d', marginTop: 3 }}>By: {rx.prescribed_by}</div></td>
                              <td><span className={`ha-badge ${rx.rx_status === 'active' ? 'ha-badge-ok' : 'ha-badge-blue'}`}>{rx.rx_status}</span></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <form onSubmit={submitPrescription} style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid #d5dde7' }}>
                        <div style={{ fontWeight: 600, color: '#16324f', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}><Plus size={15} /> Add Prescription</div>
                        <div className="ha-form-grid">
                          <div className="ha-field"><label>Drug Code</label><input value={rxForm.drugCode} onChange={(e) => setRxForm({ ...rxForm, drugCode: e.target.value })} required /></div>
                          <div className="ha-field"><label>Medication Name</label><input value={rxForm.drugName} onChange={(e) => setRxForm({ ...rxForm, drugName: e.target.value })} required /></div>
                          <div className="ha-field"><label>Dosage</label><input value={rxForm.dosage} onChange={(e) => setRxForm({ ...rxForm, dosage: e.target.value })} placeholder="e.g. 500 mg" required /></div>
                          <div className="ha-field"><label>Frequency</label><input value={rxForm.frequency} onChange={(e) => setRxForm({ ...rxForm, frequency: e.target.value })} required /></div>
                          <div className="ha-field"><label>Route</label><input value={rxForm.route} onChange={(e) => setRxForm({ ...rxForm, route: e.target.value })} required /></div>
                          <div className="ha-field"><label>Duration (days)</label><input type="number" min="1" max="365" value={rxForm.durationDays} onChange={(e) => setRxForm({ ...rxForm, durationDays: e.target.value })} required /></div>
                          <div className="ha-field"><label>Associated Visit</label><select value={rxForm.visitId} onChange={(e) => setRxForm({ ...rxForm, visitId: e.target.value })}><option value="">None</option>{chart.visits.map((v) => <option key={v.visit_id} value={v.visit_id}>{v.visit_id}</option>)}</select></div>
                        </div>
                        <div className="ha-field"><label>Instructions</label><input value={rxForm.instructions} onChange={(e) => setRxForm({ ...rxForm, instructions: e.target.value })} /></div>
                        <button type="submit" className="ha-btn ha-btn-primary">Save Prescription</button>
                      </form>
                    </>
                  )}

                  {tab === 'docs' && (
                    <>
                      <table className="ha-table">
                        <thead><tr><th>Document</th><th>Category</th><th>Encounter</th><th>Type / Size</th><th>Uploaded</th><th>Actions</th></tr></thead>
                        <tbody>
                          {chart.documents.length === 0 ? (
                            <tr><td colSpan={6} style={{ color: '#5b6b7d' }}>No uploaded documents yet for this patient.</td></tr>
                          ) : (
                            chart.documents.map((doc) => (
                              <tr key={doc.doc_id}>
                                <td>
                                  <strong>{doc.doc_title}</strong> {doc.is_synthetic && <span className="ha-badge ha-badge-warn">Synthetic</span>}
                                  <div style={{ fontSize: 11, color: '#5b6b7d' }}><code>{doc.doc_id}</code> · {doc.original_filename}</div>
                                  {doc.description && <div style={{ fontSize: 12, color: '#5b6b7d', marginTop: 2 }}>{doc.description}</div>}
                                </td>
                                <td><span className="ha-badge ha-badge-blue">{DOC_CAT_LABEL[doc.doc_category] || doc.doc_category}</span></td>
                                <td>{doc.visit_id ? <code>{doc.visit_id}</code> : '—'}</td>
                                <td>{doc.mime_type}<div style={{ fontSize: 11, color: '#5b6b7d' }}>{formatBytes(doc.file_size_bytes)}</div></td>
                                <td>{new Date(doc.uploaded_at).toLocaleDateString()}<div style={{ fontSize: 11, color: '#5b6b7d' }}>{doc.uploaded_by} · {auth.hospital.name}</div></td>
                                <td style={{ whiteSpace: 'nowrap' }}>
                                  <button type="button" className="ha-btn ha-btn-ghost" style={{ padding: '5px 8px', marginRight: 4 }} onClick={() => setPreviewDoc(doc)}>
                                    <Eye size={13} /> View
                                  </button>
                                  <a className="ha-btn ha-btn-ghost" style={{ padding: '5px 8px', textDecoration: 'none' }} href={`/api/hms/documents/${encodeURIComponent(doc.doc_id)}/content?download=1`}>
                                    <Download size={13} />
                                  </a>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>

                      <form onSubmit={submitDocument} style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid #d5dde7' }}>
                        <div style={{ fontWeight: 600, color: '#16324f', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                          <FileUp size={15} /> Upload Medical Document / Image (PDF, JPG, PNG — stored locally in Hospital A)
                        </div>
                        <div className="ha-form-grid">
                          <div className="ha-field"><label>Document Title</label><input value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} placeholder="e.g. Chest X-Ray PA View" required /></div>
                          <div className="ha-field"><label>Category</label><select value={docForm.category} onChange={(e) => setDocForm({ ...docForm, category: e.target.value })}>{DOC_CATEGORIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}</select></div>
                          <div className="ha-field"><label>Associated Visit</label><select value={docForm.visitId} onChange={(e) => setDocForm({ ...docForm, visitId: e.target.value })}><option value="">General (no visit)</option>{chart.visits.map((v) => <option key={v.visit_id} value={v.visit_id}>{v.visit_id} — {v.dept_name}</option>)}</select></div>
                        </div>
                        <div className="ha-field"><label>Short Description</label><input value={docForm.description} onChange={(e) => setDocForm({ ...docForm, description: e.target.value })} placeholder="Brief context or findings summary" /></div>
                        <div className="ha-field">
                          <label>Select File (PDF, JPG/JPEG, PNG — max 10 MB)</label>
                          <input
                            key={fileInputKey}
                            type="file"
                            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                            onChange={(e) => setDocForm({ ...docForm, file: e.target.files?.[0] || null })}
                            required
                          />
                        </div>
                        <button type="submit" className="ha-btn ha-btn-primary" disabled={docBusy}>
                          <FileUp size={14} /> {docBusy ? 'Uploading...' : 'Save Document Upload'}
                        </button>
                      </form>
                    </>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      </main>

      {showRegister && (
        <div className="ha-modal-backdrop" onClick={() => setShowRegister(false)}>
          <div className="ha-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: 18, color: '#16324f' }}>Register New Hospital A Patient</h2>
              <button type="button" className="ha-btn ha-btn-ghost" onClick={() => setShowRegister(false)}><X size={15} /></button>
            </div>
            <p style={{ fontSize: 12.5, color: '#5b6b7d', marginTop: 0 }}>
              Generates a unique Hospital A MRN (<code>HA-*</code>). Duplicate checks prevent accidental re-registration.
              Swasthya ID is <strong>optional</strong> — entering one creates a pending linking request that the patient must confirm.
            </p>
            {regError && <div className="ha-badge ha-badge-err" style={{ width: '100%', padding: '8px 10px', borderRadius: 5, marginBottom: 12 }}>{regError}</div>}
            <form onSubmit={handleRegisterPatient}>
              <div className="ha-form-grid">
                <div className="ha-field"><label>Full Name *</label><input value={regForm.fullName} onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })} required /></div>
                <div className="ha-field"><label>Gender *</label><select value={regForm.sex} onChange={(e) => setRegForm({ ...regForm, sex: e.target.value })}><option value="M">Male (M)</option><option value="F">Female (F)</option><option value="O">Other (O)</option></select></div>
                <div className="ha-field">
                  <label>DOB or Age *</label>
                  <div style={{ display: 'flex', gap: 6, marginBottom: 4 }}>
                    <button type="button" className={`ha-btn ${dobMode === 'dob' ? 'ha-btn-primary' : 'ha-btn-ghost'}`} style={{ padding: '4px 8px', fontSize: 11 }} onClick={() => setDobMode('dob')}>DOB</button>
                    <button type="button" className={`ha-btn ${dobMode === 'age' ? 'ha-btn-primary' : 'ha-btn-ghost'}`} style={{ padding: '4px 8px', fontSize: 11 }} onClick={() => setDobMode('age')}>Age</button>
                  </div>
                  {dobMode === 'dob' ? (
                    <input type="date" value={regForm.dob} onChange={(e) => setRegForm({ ...regForm, dob: e.target.value })} required />
                  ) : (
                    <input type="number" min="0" max="125" value={regForm.ageYears} onChange={(e) => setRegForm({ ...regForm, ageYears: e.target.value })} placeholder="Age in years" required />
                  )}
                </div>
              </div>
              <div className="ha-form-grid">
                <div className="ha-field"><label>Phone Number</label><input value={regForm.phoneNumber} onChange={(e) => setRegForm({ ...regForm, phoneNumber: e.target.value })} placeholder="+977-98..." /></div>
                <div className="ha-field"><label>District</label><input value={regForm.district} onChange={(e) => setRegForm({ ...regForm, district: e.target.value })} /></div>
                <div className="ha-field"><label>Municipality / Ward</label><input value={regForm.municipality} onChange={(e) => setRegForm({ ...regForm, municipality: e.target.value })} /></div>
                <div className="ha-field"><label>Blood Type</label><input value={regForm.bloodType} onChange={(e) => setRegForm({ ...regForm, bloodType: e.target.value })} /></div>
              </div>
              <div className="ha-field"><label>Address</label><input value={regForm.addressLine} onChange={(e) => setRegForm({ ...regForm, addressLine: e.target.value })} /></div>
              <div className="ha-form-grid">
                <div className="ha-field"><label>Allergies (summary)</label><input value={regForm.allergiesText} onChange={(e) => setRegForm({ ...regForm, allergiesText: e.target.value })} placeholder="None known" /></div>
                <div className="ha-field"><label>Emergency Contact</label><input value={regForm.emergencyContact} onChange={(e) => setRegForm({ ...regForm, emergencyContact: e.target.value })} /></div>
              </div>
              <div style={{ padding: 12, background: '#f4f8fc', border: '1px solid #d5dde7', borderRadius: 6, marginBottom: 14 }}>
                <div className="ha-field" style={{ marginBottom: 4 }}>
                  <label>Optional Swasthya ID (leave blank if patient does not have one)</label>
                  <input value={regForm.swasthyaId} onChange={(e) => setRegForm({ ...regForm, swasthyaId: e.target.value })} placeholder="e.g. SW-10001" />
                </div>
                <div style={{ fontSize: 11.5, color: '#5b6b7d' }}>
                  Entering an ID creates a <strong>PENDING</strong> linking request only — never automatic ownership verification or record-sharing consent.
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className="ha-btn ha-btn-ghost" onClick={() => setShowRegister(false)}>Cancel</button>
                <button type="submit" className="ha-btn ha-btn-primary" disabled={regBusy}>{regBusy ? 'Registering...' : 'Register Patient'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewDoc && (
        <div className="ha-modal-backdrop" onClick={() => setPreviewDoc(null)}>
          <div className="ha-modal ha-modal-wide" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div>
                <h3 style={{ margin: 0, color: '#16324f' }}>{previewDoc.doc_title}</h3>
                <div style={{ fontSize: 12, color: '#5b6b7d' }}>
                  {auth.hospital.name} · <code>{previewDoc.doc_id}</code> · {previewDoc.mime_type} · {formatBytes(previewDoc.file_size_bytes)}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <a className="ha-btn ha-btn-primary" style={{ textDecoration: 'none' }} href={`/api/hms/documents/${encodeURIComponent(previewDoc.doc_id)}/content?download=1`}>
                  <Download size={14} /> Download
                </a>
                <button type="button" className="ha-btn ha-btn-ghost" onClick={() => setPreviewDoc(null)}><X size={15} /></button>
              </div>
            </div>
            {previewDoc.mime_type === 'application/pdf' ? (
              <iframe title={previewDoc.doc_title} className="ha-doc-preview" src={`/api/hms/documents/${encodeURIComponent(previewDoc.doc_id)}/content`} />
            ) : (
              <div style={{ textAlign: 'center', background: '#f7f9fc', padding: 12, borderRadius: 6, border: '1px solid #d5dde7' }}>
                <img
                  src={`/api/hms/documents/${encodeURIComponent(previewDoc.doc_id)}/content`}
                  alt={previewDoc.doc_title}
                  style={{ maxWidth: '100%', maxHeight: 540, borderRadius: 4 }}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
