import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  ClipboardList,
  Download,
  Droplets,
  Eye,
  FileText,
  FileUp,
  FlaskConical,
  Image as ImageIcon,
  Link2,
  LogOut,
  Phone,
  Pill,
  Plus,
  RefreshCw,
  ScanLine,
  Scissors,
  Search,
  ShieldCheck,
  Stethoscope,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import LoginView from './components/LoginView.jsx';
import DocumentPreviewModal from './components/DocumentPreviewModal.jsx';
import RegisterPatientModal from './components/RegisterPatientModal.jsx';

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

function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString();
}

export default function App() {
  const [auth, setAuth] = useState(null);
  const [checking, setChecking] = useState(true);
  const [username, setUsername] = useState('dr.bhattarai');
  const [password, setPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [overview, setOverview] = useState(null);
  const [fhirMeta, setFhirMeta] = useState(null);
  const [patients, setPatients] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [chart, setChart] = useState(null);
  const [chartLoading, setChartLoading] = useState(false);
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

  const [openComposer, setOpenComposer] = useState(null);
  const [docTypeFilter, setDocTypeFilter] = useState('all');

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
    setChartLoading(true);
    try {
      const data = await apiFetch(`/api/hms/patients/${encodeURIComponent(id)}`);
      setChart(data);
      setEmgBasics({
        bloodType: data.patient?.blood_type || '',
        bloodTypeVerificationStatus: data.patient?.blood_type_verification_status || 'CLINICIAN_RECORDED',
        allergiesText: data.patient?.allergies_text || '',
        allergiesVerificationStatus: data.patient?.allergies_verification_status || 'SELF_REPORTED',
      });
      return data;
    } finally {
      setChartLoading(false);
    }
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
    setOpenComposer(null);
    loadChart(selectedId).catch((err) => setError(err.message));
  }, [auth, selectedId, loadChart]);

  async function handleLogin(e) {
    e.preventDefault();
    setLoginError('');
    setLoginBusy(true);
    try {
      const data = await apiFetch('/api/hms/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      setAuth(data);
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setLoginBusy(false);
    }
  }

  async function handleLogout() {
    await apiFetch('/api/hms/auth/logout', { method: 'POST' }).catch(() => {});
    setAuth(null);
    setChart(null);
    setPassword('');
    setError('');
    setNotice('');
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

  async function handleClearSearch() {
    setSearchQuery('');
    setError('');
    try {
      await loadPatientsAndOverview('');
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
          setNotice(`Registered ${result.patient.local_patient_id} locally (unlinked). Linking note: ${result.linkResult.message}`);
        }
      } else {
        setNotice(`Registered new patient ${result.patient.local_patient_id} in Hospital A (Swasthya ID optional / unlinked).`);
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
      setNotice(`Swasthya ID link status updated: ${data.patient.swasthya_link_status}`);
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
      setOpenComposer(null);
      await loadChart(selectedId);
      await loadPatientsAndOverview();
      setNotice('Consultation visit recorded in patient chart.');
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
      setOpenComposer(null);
      await loadChart(selectedId);
      setNotice('Diagnosis recorded in patient chart.');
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
      setOpenComposer(null);
      await loadChart(selectedId);
      await loadPatientsAndOverview();
      setNotice('Blood group and allergy verification metadata updated.');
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
      setOpenComposer(null);
      await loadChart(selectedId);
      setNotice('Surgical procedure saved to patient chart.');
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
      setOpenComposer(null);
      await loadChart(selectedId);
      await loadPatientsAndOverview();
      setNotice('Laboratory report added to patient chart.');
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
      setOpenComposer(null);
      await loadChart(selectedId);
      await loadPatientsAndOverview();
      setNotice('Imaging report added to patient chart.');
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
      setOpenComposer(null);
      await loadChart(selectedId);
      await loadPatientsAndOverview();
      setNotice('Prescription saved to patient chart.');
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
      setOpenComposer(null);
      await loadChart(selectedId);
      await loadPatientsAndOverview();
      setNotice('Document stored in Hospital A archive.');
    } catch (err) {
      setError(err.message);
    } finally {
      setDocBusy(false);
    }
  }

  const filteredDocs = useMemo(() => {
    const docs = chart?.documents || [];
    if (docTypeFilter === 'pdf') return docs.filter((d) => d.mime_type === 'application/pdf');
    if (docTypeFilter === 'image') return docs.filter((d) => String(d.mime_type || '').startsWith('image/'));
    return docs;
  }, [chart?.documents, docTypeFilter]);

  function toggleComposer(name) {
    setOpenComposer((prev) => (prev === name ? null : name));
  }

  function handleTabChange(nextTab) {
    setTab(nextTab);
    setOpenComposer(null);
  }

  if (checking) {
    return (
      <div className="ha-loading-screen">
        <div className="ha-loading-box">
          <Building2 size={24} color="#235d93" />
          <span>Loading Hospital A Clinical Workspace...</span>
        </div>
      </div>
    );
  }

  if (!auth) {
    return (
      <LoginView
        username={username}
        password={password}
        loginError={loginError}
        busy={loginBusy}
        onUsernameChange={setUsername}
        onPasswordChange={setPassword}
        onSubmit={handleLogin}
      />
    );
  }

  return (
    <div className="ha-app">
      <header className="ha-topbar">
        <div className="ha-brand">
          <div className="ha-brand-mark" aria-hidden="true">
            <Building2 size={20} />
          </div>
          <div>
            <div className="ha-brand-title">{auth.hospital.name}</div>
            <div className="ha-brand-sub">
              Hospital A Clinical HMS · {auth.hospital.city}
            </div>
          </div>
        </div>

        <div className="ha-topbar-right">
          <span className="ha-topbar-status" title="Hospital interoperability status">
            <ShieldCheck size={14} />
            {fhirMeta ? `Interoperability Active (FHIR ${fhirMeta.fhirVersion})` : 'Hospital Record Workspace'}
          </span>

          <button
            type="button"
            className="ha-btn ha-btn-accent"
            onClick={() => {
              setRegError('');
              setShowRegister(true);
            }}
          >
            <UserPlus size={14} /> Register Patient
          </button>

          <div className="ha-staff-chip">
            <div className="ha-staff-name">{auth.staff.fullName}</div>
            <div className="ha-staff-role">{auth.staff.role} · {auth.staff.department}</div>
          </div>

          <button type="button" className="ha-btn ha-btn-outline" onClick={handleLogout}>
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </header>

      <main className="ha-main">
        {(error || notice) && (
          <div className="ha-alerts-stack">
            {error && (
              <div className="ha-alert ha-alert-err" role="alert">
                <span>{error}</span>
                <button type="button" className="ha-alert-close" onClick={() => setError('')} aria-label="Dismiss error">
                  <X size={14} />
                </button>
              </div>
            )}
            {notice && (
              <div className="ha-alert ha-alert-ok" role="status">
                <span>{notice}</span>
                <button type="button" className="ha-alert-close" onClick={() => setNotice('')} aria-label="Dismiss notice">
                  <X size={14} />
                </button>
              </div>
            )}
          </div>
        )}

        {overview && (
          <div className="ha-kpi-row" aria-label="Hospital activity summary">
            <div className="ha-kpi">
              <div className="ha-kpi-icon"><Users size={15} /></div>
              <div>
                <div className="ha-kpi-label">Registered Patients</div>
                <div className="ha-kpi-value">{overview.counts.patients}</div>
              </div>
            </div>
            <div className="ha-kpi">
              <div className="ha-kpi-icon"><Stethoscope size={15} /></div>
              <div>
                <div className="ha-kpi-label">Visits</div>
                <div className="ha-kpi-value">{overview.counts.visits}</div>
              </div>
            </div>
            <div className="ha-kpi">
              <div className="ha-kpi-icon"><FlaskConical size={15} /></div>
              <div>
                <div className="ha-kpi-label">Lab Reports</div>
                <div className="ha-kpi-value">{overview.counts.labReports}</div>
              </div>
            </div>
            <div className="ha-kpi">
              <div className="ha-kpi-icon"><ScanLine size={15} /></div>
              <div>
                <div className="ha-kpi-label">Imaging</div>
                <div className="ha-kpi-value">{overview.counts.imaging}</div>
              </div>
            </div>
            <div className="ha-kpi">
              <div className="ha-kpi-icon"><Pill size={15} /></div>
              <div>
                <div className="ha-kpi-label">Prescriptions</div>
                <div className="ha-kpi-value">{overview.counts.prescriptions}</div>
              </div>
            </div>
            <div className="ha-kpi">
              <div className="ha-kpi-icon"><FileText size={15} /></div>
              <div>
                <div className="ha-kpi-label">Documents</div>
                <div className="ha-kpi-value">{overview.counts.documents}</div>
              </div>
            </div>
          </div>
        )}

        <div className="ha-grid">
          <aside className="ha-panel ha-sidebar-panel">
            <div className="ha-panel-header">
              <span>Patient Directory</span>
              <span className="ha-badge ha-badge-blue">{patients.length} listed</span>
            </div>

            <form className="ha-search-wrap" onSubmit={handleSearchSubmit}>
              <div className="ha-search-box">
                <Search size={14} className="ha-search-icon" aria-hidden="true" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Name, MRN (HA-*), phone, Swasthya ID"
                  aria-label="Search Hospital A patients"
                />
                {searchQuery && (
                  <button type="button" className="ha-search-clear" onClick={handleClearSearch} title="Clear search" aria-label="Clear search">
                    <X size={13} />
                  </button>
                )}
              </div>
              <button type="submit" className="ha-btn ha-btn-primary ha-btn-sm">
                Find
              </button>
            </form>

            <div className="ha-patient-list" role="listbox" aria-label="Patients">
              {patients.length === 0 ? (
                <div className="ha-empty-box">No patients match your search criteria.</div>
              ) : (
                patients.map((p) => {
                  const isActive = selectedId === p.local_patient_id;
                  return (
                    <button
                      key={p.local_patient_id}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      className={`ha-patient-row ${isActive ? 'active' : ''}`}
                      onClick={() => setSelectedId(p.local_patient_id)}
                    >
                      <div className="ha-patient-row-top">
                        <strong className="ha-patient-name">{p.full_name}</strong>
                        <code className="ha-mrn-code">{p.local_patient_id}</code>
                      </div>
                      <div className="ha-patient-row-meta">
                        <span>{p.sex}</span>
                        <span>·</span>
                        <span>Blood {p.blood_type || '—'}</span>
                        <span>·</span>
                        <span>{p.municipality || p.district || 'Local'}</span>
                      </div>
                      <div className="ha-patient-row-bottom">
                        <span className="ha-patient-counts">
                          {p.visit_count} visits · {p.lab_count} labs · {p.doc_count} docs
                        </span>
                        <span className={`ha-badge ${linkBadgeClass(p.swasthya_link_status)}`}>
                          {p.swasthya_link_status === 'VERIFIED' ? `Verified · ${p.linked_swasthya_id}` : p.swasthya_link_status}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          <section className="ha-panel ha-chart-panel">
            {!chart ? (
              <div className="ha-empty-box" style={{ padding: 48 }}>
                {chartLoading ? 'Loading patient chart...' : 'Select a patient from the directory or register a new patient.'}
              </div>
            ) : (
              <>
                <div className="ha-patient-header">
                  <div className="ha-patient-identity">
                    <div className="ha-patient-title-row">
                      <h2>{chart.patient.full_name}</h2>
                      <code className="ha-mrn-pill">{chart.patient.local_patient_id}</code>
                      <span className="ha-badge ha-badge-muted">Hospital A Record</span>
                    </div>

                    <div className="ha-patient-meta-grid">
                      <span><strong>DOB:</strong> {String(chart.patient.dob).slice(0, 10)}</span>
                      <span><strong>Sex:</strong> {chart.patient.sex}</span>
                      <span><Phone size={12} /> {chart.patient.phone_number || 'No phone recorded'}</span>
                      <span><strong>Location:</strong> {[chart.patient.municipality, chart.patient.district].filter(Boolean).join(', ') || '—'}</span>
                      {chart.patient.emergency_contact && (
                        <span><strong>Emergency Contact:</strong> {chart.patient.emergency_contact}</span>
                      )}
                    </div>

                    <div className="ha-clinical-flags">
                      <span className="ha-flag-chip ha-flag-blood">
                        <Droplets size={13} />
                        Blood Group: <strong>{chart.patient.blood_type || 'Not recorded'}</strong>
                        {chart.patient.blood_type_verification_status && (
                          <span className="ha-flag-ver">({chart.patient.blood_type_verification_status})</span>
                        )}
                      </span>
                      <span className={`ha-flag-chip ${chart.patient.allergies_text ? 'ha-flag-allergy' : 'ha-flag-neutral'}`}>
                        <AlertTriangle size={13} />
                        Allergies: <strong>{chart.patient.allergies_text || 'None documented'}</strong>
                      </span>
                    </div>
                  </div>
                </div>

                <div className="ha-link-box">
                  <div className="ha-link-status-group">
                    <Link2 size={15} color="#235d93" />
                    <strong className="ha-link-label">Swasthya ID Status:</strong>
                    <span className={`ha-badge ${linkBadgeClass(chart.patient.swasthya_link_status)}`}>
                      {chart.patient.swasthya_link_status}
                    </span>
                    {chart.patient.linked_swasthya_id && (
                      <code className="ha-sw-code">{chart.patient.linked_swasthya_id}</code>
                    )}
                    {chart.patient.swasthya_link_status === 'PENDING' && (
                      <span className="ha-link-pending-note">
                        Awaiting patient confirmation via Swasthya ID Portal.
                      </span>
                    )}
                  </div>

                  <div className="ha-link-actions">
                    {chart.patient.swasthya_link_status === 'PENDING' && (
                      <button type="button" className="ha-btn ha-btn-ghost ha-btn-sm" onClick={handleSyncLink}>
                        <RefreshCw size={13} /> Refresh Status
                      </button>
                    )}
                    {chart.patient.swasthya_link_status !== 'VERIFIED' && (
                      <form onSubmit={handleInitiateLink} className="ha-link-form">
                        <input
                          value={linkInput}
                          onChange={(e) => setLinkInput(e.target.value)}
                          placeholder="Enter Swasthya ID (e.g. SW-10001)"
                          aria-label="Swasthya ID to link"
                          required
                        />
                        <button type="submit" className="ha-btn ha-btn-primary ha-btn-sm" disabled={linkBusy}>
                          <Link2 size={13} /> {linkBusy ? 'Sending...' : 'Request Link'}
                        </button>
                      </form>
                    )}
                  </div>
                </div>

                <div className="ha-tabs" role="tablist" aria-label="Clinical chart sections">
                  <button type="button" role="tab" aria-selected={tab === 'visits'} className={`ha-tab ${tab === 'visits' ? 'active' : ''}`} onClick={() => handleTabChange('visits')}>
                    <Stethoscope size={14} /> Visits <span className="ha-tab-count">{chart.visits.length}</span>
                  </button>
                  <button type="button" role="tab" aria-selected={tab === 'diagnoses'} className={`ha-tab ${tab === 'diagnoses' ? 'active' : ''}`} onClick={() => handleTabChange('diagnoses')}>
                    <ClipboardList size={14} /> Diagnoses <span className="ha-tab-count">{chart.diagnoses.length}</span>
                  </button>
                  <button type="button" role="tab" aria-selected={tab === 'labs'} className={`ha-tab ${tab === 'labs' ? 'active' : ''}`} onClick={() => handleTabChange('labs')}>
                    <FlaskConical size={14} /> Lab Reports <span className="ha-tab-count">{chart.labs.length}</span>
                  </button>
                  <button type="button" role="tab" aria-selected={tab === 'imaging'} className={`ha-tab ${tab === 'imaging' ? 'active' : ''}`} onClick={() => handleTabChange('imaging')}>
                    <ScanLine size={14} /> Imaging <span className="ha-tab-count">{chart.imaging.length}</span>
                  </button>
                  <button type="button" role="tab" aria-selected={tab === 'rx'} className={`ha-tab ${tab === 'rx' ? 'active' : ''}`} onClick={() => handleTabChange('rx')}>
                    <Pill size={14} /> Prescriptions <span className="ha-tab-count">{chart.prescriptions.length}</span>
                  </button>
                  <button type="button" role="tab" aria-selected={tab === 'docs'} className={`ha-tab ${tab === 'docs' ? 'active' : ''}`} onClick={() => handleTabChange('docs')}>
                    <FileText size={14} /> Documents <span className="ha-tab-count">{chart.documents.length}</span>
                  </button>
                  <button type="button" role="tab" aria-selected={tab === 'emergency'} className={`ha-tab ${tab === 'emergency' ? 'active' : ''}`} onClick={() => handleTabChange('emergency')}>
                    <Scissors size={14} /> Surgeries & Basics <span className="ha-tab-count">{(chart.surgeries || []).length}</span>
                  </button>
                </div>

                <div className="ha-tab-body">
                  {tab === 'visits' && (
                    <div>
                      <div className="ha-section-toolbar">
                        <div>
                          <h3>Consultations & Encounters</h3>
                          <p>Clinical visits documented for this patient at {auth.hospital.name}.</p>
                        </div>
                        <button
                          type="button"
                          className={`ha-btn ${openComposer === 'visit' ? 'ha-btn-ghost' : 'ha-btn-primary'} ha-btn-sm`}
                          onClick={() => toggleComposer('visit')}
                        >
                          {openComposer === 'visit' ? <><X size={14} /> Close Form</> : <><Plus size={14} /> New Consultation / Visit</>}
                        </button>
                      </div>

                      {openComposer === 'visit' && (
                        <form onSubmit={submitVisit} className="ha-composer-card">
                          <div className="ha-composer-title">
                            <ClipboardList size={15} /> Create Consultation / Encounter
                          </div>
                          <div className="ha-form-grid">
                            <div className="ha-field">
                              <label>Department *</label>
                              <input value={visitForm.deptName} onChange={(e) => setVisitForm({ ...visitForm, deptName: e.target.value })} required />
                            </div>
                            <div className="ha-field">
                              <label>Visit Type *</label>
                              <select value={visitForm.visitType} onChange={(e) => setVisitForm({ ...visitForm, visitType: e.target.value })}>
                                <option>OPD</option>
                                <option>EMERGENCY</option>
                                <option>IPD</option>
                                <option>FOLLOW_UP</option>
                              </select>
                            </div>
                            <div className="ha-field">
                              <label>Chief Complaint *</label>
                              <input value={visitForm.chiefComplaint} onChange={(e) => setVisitForm({ ...visitForm, chiefComplaint: e.target.value })} placeholder="Primary presenting complaint" required />
                            </div>
                          </div>
                          <div className="ha-field">
                            <label>Consultation Notes</label>
                            <textarea rows={3} value={visitForm.clinicalNotes} onChange={(e) => setVisitForm({ ...visitForm, clinicalNotes: e.target.value })} placeholder="Assessment, vitals summary, or clinical plan" />
                          </div>
                          <div className="ha-composer-actions">
                            <button type="button" className="ha-btn ha-btn-ghost ha-btn-sm" onClick={() => setOpenComposer(null)}>Cancel</button>
                            <button type="submit" className="ha-btn ha-btn-primary ha-btn-sm"><ClipboardList size={14} /> Save Consultation</button>
                          </div>
                        </form>
                      )}

                      {chart.visits.length === 0 ? (
                        <div className="ha-empty-box">No consultation visits recorded yet.</div>
                      ) : (
                        <div className="ha-table-wrap">
                          <table className="ha-table">
                            <thead>
                              <tr>
                                <th>Visit ID</th>
                                <th>Date</th>
                                <th>Dept / Type</th>
                                <th>Chief Complaint</th>
                                <th>Clinical Notes & Author</th>
                              </tr>
                            </thead>
                            <tbody>
                              {chart.visits.map((v) => (
                                <tr key={v.visit_id}>
                                  <td><code>{v.visit_id}</code></td>
                                  <td>{formatDate(v.visit_date)}</td>
                                  <td>
                                    <div style={{ fontWeight: 600 }}>{v.dept_name}</div>
                                    <span className="ha-badge ha-badge-blue" style={{ marginTop: 4 }}>{v.visit_type}</span>
                                  </td>
                                  <td><strong>{v.chief_complaint}</strong></td>
                                  <td>
                                    <div>{v.clinical_notes || '—'}</div>
                                    <div className="ha-muted-xs">Attending: {v.attending_doctor}</div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {tab === 'diagnoses' && (
                    <div>
                      <div className="ha-section-toolbar">
                        <div>
                          <h3>Clinical Diagnoses</h3>
                          <p>Active, resolved, and critical diagnoses linked to patient encounters.</p>
                        </div>
                        <button
                          type="button"
                          className={`ha-btn ${openComposer === 'diag' ? 'ha-btn-ghost' : 'ha-btn-primary'} ha-btn-sm`}
                          onClick={() => toggleComposer('diag')}
                        >
                          {openComposer === 'diag' ? <><X size={14} /> Close Form</> : <><Plus size={14} /> Add Diagnosis</>}
                        </button>
                      </div>

                      {openComposer === 'diag' && (
                        <form onSubmit={submitDiagnosis} className="ha-composer-card">
                          <div className="ha-composer-title">
                            <Plus size={15} /> Record Diagnosis
                          </div>
                          <div className="ha-form-grid">
                            <div className="ha-field"><label>Code *</label><input value={diagForm.diagnosisCode} onChange={(e) => setDiagForm({ ...diagForm, diagnosisCode: e.target.value })} required /></div>
                            <div className="ha-field"><label>Diagnosis Title *</label><input value={diagForm.diagnosisTitle} onChange={(e) => setDiagForm({ ...diagForm, diagnosisTitle: e.target.value })} required /></div>
                            <div className="ha-field"><label>Severity</label><select value={diagForm.severity} onChange={(e) => setDiagForm({ ...diagForm, severity: e.target.value })}><option>MILD</option><option>MODERATE</option><option>SEVERE</option></select></div>
                            <div className="ha-field"><label>Status</label><select value={diagForm.clinicalStatus} onChange={(e) => setDiagForm({ ...diagForm, clinicalStatus: e.target.value })}><option>active</option><option>resolved</option><option>remission</option></select></div>
                            <div className="ha-field"><label>Associated Visit</label><select value={diagForm.visitId} onChange={(e) => setDiagForm({ ...diagForm, visitId: e.target.value })}><option value="">None</option>{chart.visits.map((v) => <option key={v.visit_id} value={v.visit_id}>{v.visit_id} — {v.dept_name}</option>)}</select></div>
                          </div>
                          <div className="ha-field"><label>Clinical Notes</label><textarea rows={2} value={diagForm.notes} onChange={(e) => setDiagForm({ ...diagForm, notes: e.target.value })} /></div>
                          <label className="ha-checkbox-row">
                            <input type="checkbox" checked={Boolean(diagForm.isCritical)} onChange={(e) => setDiagForm({ ...diagForm, isCritical: e.target.checked })} />
                            Mark as critical condition (included in emergency profile while active)
                          </label>
                          <div className="ha-composer-actions">
                            <button type="button" className="ha-btn ha-btn-ghost ha-btn-sm" onClick={() => setOpenComposer(null)}>Cancel</button>
                            <button type="submit" className="ha-btn ha-btn-primary ha-btn-sm">Save Diagnosis</button>
                          </div>
                        </form>
                      )}

                      {chart.diagnoses.length === 0 ? (
                        <div className="ha-empty-box">No diagnoses recorded yet.</div>
                      ) : (
                        <div className="ha-table-wrap">
                          <table className="ha-table">
                            <thead><tr><th>ID</th><th>Date</th><th>Code</th><th>Diagnosis</th><th>Severity / Status</th><th>Notes & Author</th></tr></thead>
                            <tbody>
                              {chart.diagnoses.map((d) => (
                                <tr key={d.diag_id}>
                                  <td><code>{d.diag_id}</code></td>
                                  <td>{String(d.diagnosed_date).slice(0, 10)}</td>
                                  <td><code>{d.diagnosis_code}</code></td>
                                  <td>
                                    <strong>{d.diagnosis_title}</strong>
                                    {d.is_critical && <span className="ha-badge ha-badge-err" style={{ marginLeft: 6 }}>CRITICAL</span>}
                                    {d.visit_id && <div className="ha-muted-xs">Visit: {d.visit_id}</div>}
                                  </td>
                                  <td>
                                    <span className="ha-badge ha-badge-blue">{d.severity}</span>{' '}
                                    <span className={`ha-badge ${d.clinical_status === 'active' ? 'ha-badge-warn' : 'ha-badge-ok'}`}>{d.clinical_status}</span>
                                  </td>
                                  <td>
                                    <div>{d.notes || '—'}</div>
                                    <div className="ha-muted-xs">Recorded by: {d.recorded_by}</div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {tab === 'labs' && (
                    <div>
                      <div className="ha-section-toolbar">
                        <div>
                          <h3>Laboratory Reports</h3>
                          <p>Pathology and biochemistry values recorded in Hospital A.</p>
                        </div>
                        <button
                          type="button"
                          className={`ha-btn ${openComposer === 'lab' ? 'ha-btn-ghost' : 'ha-btn-primary'} ha-btn-sm`}
                          onClick={() => toggleComposer('lab')}
                        >
                          {openComposer === 'lab' ? <><X size={14} /> Close Form</> : <><FlaskConical size={14} /> Add Lab Report</>}
                        </button>
                      </div>

                      {openComposer === 'lab' && (
                        <form onSubmit={submitLab} className="ha-composer-card">
                          <div className="ha-composer-title">
                            <FlaskConical size={15} /> Record Laboratory Report
                          </div>
                          <div className="ha-form-grid">
                            <div className="ha-field"><label>Test Code *</label><input value={labForm.testCode} onChange={(e) => setLabForm({ ...labForm, testCode: e.target.value })} required /></div>
                            <div className="ha-field"><label>Test Name *</label><input value={labForm.testName} onChange={(e) => setLabForm({ ...labForm, testName: e.target.value })} placeholder="e.g. WBC Count" required /></div>
                            <div className="ha-field"><label>Numeric Value</label><input type="number" step="0.01" value={labForm.resultNumeric} onChange={(e) => setLabForm({ ...labForm, resultNumeric: e.target.value })} /></div>
                            <div className="ha-field"><label>Text Result (if qualitative)</label><input value={labForm.resultText} onChange={(e) => setLabForm({ ...labForm, resultText: e.target.value })} placeholder="e.g. Negative" /></div>
                            <div className="ha-field"><label>Unit</label><input value={labForm.resultUnit} onChange={(e) => setLabForm({ ...labForm, resultUnit: e.target.value })} placeholder="e.g. 10^3/uL" /></div>
                            <div className="ha-field"><label>Reference Range</label><input value={labForm.referenceRange} onChange={(e) => setLabForm({ ...labForm, referenceRange: e.target.value })} placeholder="4.0 - 11.0" /></div>
                            <div className="ha-field"><label>Flag</label><select value={labForm.abnormalFlag} onChange={(e) => setLabForm({ ...labForm, abnormalFlag: e.target.value })}><option>NORMAL</option><option>HIGH</option><option>LOW</option><option>ABNORMAL</option></select></div>
                            <div className="ha-field"><label>Associated Visit</label><select value={labForm.visitId} onChange={(e) => setLabForm({ ...labForm, visitId: e.target.value })}><option value="">None</option>{chart.visits.map((v) => <option key={v.visit_id} value={v.visit_id}>{v.visit_id}</option>)}</select></div>
                          </div>
                          <div className="ha-composer-actions">
                            <button type="button" className="ha-btn ha-btn-ghost ha-btn-sm" onClick={() => setOpenComposer(null)}>Cancel</button>
                            <button type="submit" className="ha-btn ha-btn-primary ha-btn-sm"><Activity size={14} /> Record Lab Result</button>
                          </div>
                        </form>
                      )}

                      {chart.labs.length === 0 ? (
                        <div className="ha-empty-box">No laboratory reports recorded yet.</div>
                      ) : (
                        <div className="ha-table-wrap">
                          <table className="ha-table">
                            <thead><tr><th>Lab ID</th><th>Collected</th><th>Test</th><th>Result</th><th>Reference Range</th><th>Flag / Verified By</th></tr></thead>
                            <tbody>
                              {chart.labs.map((l) => (
                                <tr key={l.lab_id}>
                                  <td><code>{l.lab_id}</code></td>
                                  <td>{formatDate(l.collected_at)}</td>
                                  <td><strong>{l.test_name}</strong><div className="ha-muted-xs"><code>{l.test_code}</code></div></td>
                                  <td><strong>{l.result_numeric !== null ? `${l.result_numeric} ${l.result_unit}` : l.result_text}</strong></td>
                                  <td>{l.reference_range || '—'}</td>
                                  <td>
                                    <span className={`ha-badge ${l.abnormal_flag === 'NORMAL' ? 'ha-badge-ok' : 'ha-badge-err'}`}>{l.abnormal_flag}</span>
                                    <div className="ha-muted-xs">By: {l.verified_by}</div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {tab === 'imaging' && (
                    <div>
                      <div className="ha-section-toolbar">
                        <div>
                          <h3>Diagnostic & Imaging Studies</h3>
                          <p>Radiology, ultrasound, ECG, and functional diagnostic impressions.</p>
                        </div>
                        <button
                          type="button"
                          className={`ha-btn ${openComposer === 'imaging' ? 'ha-btn-ghost' : 'ha-btn-primary'} ha-btn-sm`}
                          onClick={() => toggleComposer('imaging')}
                        >
                          {openComposer === 'imaging' ? <><X size={14} /> Close Form</> : <><Plus size={14} /> Add Diagnostic Report</>}
                        </button>
                      </div>

                      {openComposer === 'imaging' && (
                        <form onSubmit={submitImaging} className="ha-composer-card">
                          <div className="ha-composer-title"><ScanLine size={15} /> Record Diagnostic / Imaging Report</div>
                          <div className="ha-form-grid">
                            <div className="ha-field"><label>Modality</label><select value={imgForm.modality} onChange={(e) => setImgForm({ ...imgForm, modality: e.target.value })}><option>X-RAY</option><option>ULTRASOUND</option><option>CT</option><option>MRI</option><option>ECG</option><option>SPIROMETRY</option></select></div>
                            <div className="ha-field"><label>Study Code *</label><input value={imgForm.studyCode} onChange={(e) => setImgForm({ ...imgForm, studyCode: e.target.value })} required /></div>
                            <div className="ha-field"><label>Study Title *</label><input value={imgForm.studyTitle} onChange={(e) => setImgForm({ ...imgForm, studyTitle: e.target.value })} required /></div>
                            <div className="ha-field"><label>Associated Visit</label><select value={imgForm.visitId} onChange={(e) => setImgForm({ ...imgForm, visitId: e.target.value })}><option value="">None</option>{chart.visits.map((v) => <option key={v.visit_id} value={v.visit_id}>{v.visit_id}</option>)}</select></div>
                          </div>
                          <div className="ha-field"><label>Findings *</label><textarea rows={2} value={imgForm.findings} onChange={(e) => setImgForm({ ...imgForm, findings: e.target.value })} required /></div>
                          <div className="ha-field"><label>Impression *</label><input value={imgForm.impression} onChange={(e) => setImgForm({ ...imgForm, impression: e.target.value })} required /></div>
                          <div className="ha-composer-actions">
                            <button type="button" className="ha-btn ha-btn-ghost ha-btn-sm" onClick={() => setOpenComposer(null)}>Cancel</button>
                            <button type="submit" className="ha-btn ha-btn-primary ha-btn-sm">Save Diagnostic Report</button>
                          </div>
                        </form>
                      )}

                      {chart.imaging.length === 0 ? (
                        <div className="ha-empty-box">No imaging or diagnostic reports recorded yet.</div>
                      ) : (
                        <div className="ha-table-wrap">
                          <table className="ha-table">
                            <thead><tr><th>Report ID</th><th>Date</th><th>Modality / Study</th><th>Findings</th><th>Impression & Author</th></tr></thead>
                            <tbody>
                              {chart.imaging.map((i) => (
                                <tr key={i.report_id}>
                                  <td><code>{i.report_id}</code></td>
                                  <td>{formatDate(i.performed_at)}</td>
                                  <td>
                                    <span className="ha-badge ha-badge-blue">{i.modality}</span>
                                    <div style={{ fontWeight: 600, marginTop: 4 }}>{i.study_title}</div>
                                  </td>
                                  <td>{i.findings}</td>
                                  <td>
                                    <strong>{i.impression}</strong>
                                    <div className="ha-muted-xs">By: {i.radiologist_name}</div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {tab === 'rx' && (
                    <div>
                      <div className="ha-section-toolbar">
                        <div>
                          <h3>Prescriptions & Medications</h3>
                          <p>Ordered medications, dosing schedules, and clinical instructions.</p>
                        </div>
                        <button
                          type="button"
                          className={`ha-btn ${openComposer === 'rx' ? 'ha-btn-ghost' : 'ha-btn-primary'} ha-btn-sm`}
                          onClick={() => toggleComposer('rx')}
                        >
                          {openComposer === 'rx' ? <><X size={14} /> Close Form</> : <><Plus size={14} /> Add Prescription</>}
                        </button>
                      </div>

                      {openComposer === 'rx' && (
                        <form onSubmit={submitPrescription} className="ha-composer-card">
                          <div className="ha-composer-title"><Pill size={15} /> Create Prescription</div>
                          <div className="ha-form-grid">
                            <div className="ha-field"><label>Drug Code *</label><input value={rxForm.drugCode} onChange={(e) => setRxForm({ ...rxForm, drugCode: e.target.value })} required /></div>
                            <div className="ha-field"><label>Medication Name *</label><input value={rxForm.drugName} onChange={(e) => setRxForm({ ...rxForm, drugName: e.target.value })} required /></div>
                            <div className="ha-field"><label>Dosage *</label><input value={rxForm.dosage} onChange={(e) => setRxForm({ ...rxForm, dosage: e.target.value })} placeholder="e.g. 500 mg" required /></div>
                            <div className="ha-field"><label>Frequency *</label><input value={rxForm.frequency} onChange={(e) => setRxForm({ ...rxForm, frequency: e.target.value })} required /></div>
                            <div className="ha-field"><label>Route *</label><input value={rxForm.route} onChange={(e) => setRxForm({ ...rxForm, route: e.target.value })} required /></div>
                            <div className="ha-field"><label>Duration (days) *</label><input type="number" min="1" max="365" value={rxForm.durationDays} onChange={(e) => setRxForm({ ...rxForm, durationDays: e.target.value })} required /></div>
                            <div className="ha-field"><label>Associated Visit</label><select value={rxForm.visitId} onChange={(e) => setRxForm({ ...rxForm, visitId: e.target.value })}><option value="">None</option>{chart.visits.map((v) => <option key={v.visit_id} value={v.visit_id}>{v.visit_id}</option>)}</select></div>
                          </div>
                          <div className="ha-field"><label>Instructions</label><input value={rxForm.instructions} onChange={(e) => setRxForm({ ...rxForm, instructions: e.target.value })} placeholder="Administration instructions for patient" /></div>
                          <div className="ha-composer-actions">
                            <button type="button" className="ha-btn ha-btn-ghost ha-btn-sm" onClick={() => setOpenComposer(null)}>Cancel</button>
                            <button type="submit" className="ha-btn ha-btn-primary ha-btn-sm">Save Prescription</button>
                          </div>
                        </form>
                      )}

                      {chart.prescriptions.length === 0 ? (
                        <div className="ha-empty-box">No prescriptions recorded yet.</div>
                      ) : (
                        <div className="ha-table-wrap">
                          <table className="ha-table">
                            <thead><tr><th>Rx ID</th><th>Date</th><th>Medication</th><th>Regimen</th><th>Instructions & Author</th><th>Status</th></tr></thead>
                            <tbody>
                              {chart.prescriptions.map((rx) => (
                                <tr key={rx.rx_id}>
                                  <td><code>{rx.rx_id}</code></td>
                                  <td>{formatDate(rx.prescribed_on)}</td>
                                  <td><strong>{rx.drug_name}</strong></td>
                                  <td>{rx.dosage} · {rx.frequency} ({rx.route}, {rx.duration_days}d)</td>
                                  <td>
                                    <div>{rx.instructions || '—'}</div>
                                    <div className="ha-muted-xs">Prescribed by: {rx.prescribed_by}</div>
                                  </td>
                                  <td><span className={`ha-badge ${rx.rx_status === 'active' ? 'ha-badge-ok' : 'ha-badge-blue'}`}>{rx.rx_status}</span></td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}

                  {tab === 'docs' && (
                    <div>
                      <div className="ha-section-toolbar">
                        <div>
                          <h3>Clinical Documents & Medical Images</h3>
                          <p>Scanned reports, diagnostic PDFs, and medical images stored in Hospital A.</p>
                        </div>
                        <button
                          type="button"
                          className={`ha-btn ${openComposer === 'doc' ? 'ha-btn-ghost' : 'ha-btn-primary'} ha-btn-sm`}
                          onClick={() => toggleComposer('doc')}
                        >
                          {openComposer === 'doc' ? <><X size={14} /> Close Upload</> : <><FileUp size={14} /> Upload Document / Image</>}
                        </button>
                      </div>

                      {openComposer === 'doc' && (
                        <form onSubmit={submitDocument} className="ha-composer-card">
                          <div className="ha-composer-title">
                            <FileUp size={15} /> Upload Medical Document or Image (PDF, JPG, PNG — max 10 MB)
                          </div>
                          <div className="ha-form-grid">
                            <div className="ha-field"><label>Document Title *</label><input value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} placeholder="e.g. Chest X-Ray PA View" required /></div>
                            <div className="ha-field"><label>Category</label><select value={docForm.category} onChange={(e) => setDocForm({ ...docForm, category: e.target.value })}>{DOC_CATEGORIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}</select></div>
                            <div className="ha-field"><label>Associated Visit</label><select value={docForm.visitId} onChange={(e) => setDocForm({ ...docForm, visitId: e.target.value })}><option value="">General (no visit)</option>{chart.visits.map((v) => <option key={v.visit_id} value={v.visit_id}>{v.visit_id} — {v.dept_name}</option>)}</select></div>
                          </div>
                          <div className="ha-field"><label>Short Description</label><input value={docForm.description} onChange={(e) => setDocForm({ ...docForm, description: e.target.value })} placeholder="Brief clinical context or findings summary" /></div>
                          <div className="ha-field">
                            <label>File (PDF, JPG/JPEG, PNG) *</label>
                            <input
                              key={fileInputKey}
                              type="file"
                              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                              onChange={(e) => setDocForm({ ...docForm, file: e.target.files?.[0] || null })}
                              required
                            />
                          </div>
                          <div className="ha-composer-actions">
                            <button type="button" className="ha-btn ha-btn-ghost ha-btn-sm" onClick={() => setOpenComposer(null)}>Cancel</button>
                            <button type="submit" className="ha-btn ha-btn-primary ha-btn-sm" disabled={docBusy}>
                              <FileUp size={14} /> {docBusy ? 'Uploading...' : 'Save Document Upload'}
                            </button>
                          </div>
                        </form>
                      )}

                      {chart.documents.length > 0 && (
                        <div className="ha-filter-pills" role="group" aria-label="Filter documents by file type">
                          <button type="button" className={`ha-filter-pill ${docTypeFilter === 'all' ? 'active' : ''}`} onClick={() => setDocTypeFilter('all')}>
                            All ({chart.documents.length})
                          </button>
                          <button type="button" className={`ha-filter-pill ${docTypeFilter === 'pdf' ? 'active' : ''}`} onClick={() => setDocTypeFilter('pdf')}>
                            PDFs ({chart.documents.filter((d) => d.mime_type === 'application/pdf').length})
                          </button>
                          <button type="button" className={`ha-filter-pill ${docTypeFilter === 'image' ? 'active' : ''}`} onClick={() => setDocTypeFilter('image')}>
                            Images ({chart.documents.filter((d) => String(d.mime_type || '').startsWith('image/')).length})
                          </button>
                        </div>
                      )}

                      {filteredDocs.length === 0 ? (
                        <div className="ha-empty-box">
                          {chart.documents.length === 0 ? 'No uploaded documents yet for this patient.' : 'No documents match the selected file filter.'}
                        </div>
                      ) : (
                        <div className="ha-doc-list">
                          {filteredDocs.map((doc) => {
                            const isPdf = doc.mime_type === 'application/pdf';
                            return (
                              <div key={doc.doc_id} className="ha-doc-row">
                                <div className={`ha-doc-type-tile ${isPdf ? 'pdf' : 'img'}`} aria-hidden="true">
                                  {isPdf ? <FileText size={18} /> : <ImageIcon size={18} />}
                                  <span>{isPdf ? 'PDF' : 'IMG'}</span>
                                </div>

                                <div className="ha-doc-row-main">
                                  <div className="ha-doc-row-title">
                                    <strong>{doc.doc_title}</strong>
                                    <span className="ha-badge ha-badge-blue">{DOC_CAT_LABEL[doc.doc_category] || doc.doc_category}</span>
                                    {doc.is_synthetic && <span className="ha-badge ha-badge-warn">Synthetic</span>}
                                  </div>
                                  <div className="ha-doc-row-meta">
                                    <code>{doc.doc_id}</code> · {doc.original_filename} · {doc.mime_type} · {formatBytes(doc.file_size_bytes)}
                                    {doc.visit_id ? ` · Visit ${doc.visit_id}` : ''}
                                  </div>
                                  <div className="ha-doc-row-sub">
                                    Uploaded {formatDate(doc.uploaded_at)} by {doc.uploaded_by}
                                  </div>
                                  {doc.description && <div className="ha-doc-row-desc">{doc.description}</div>}
                                </div>

                                <div className="ha-doc-row-actions">
                                  <button type="button" className="ha-btn ha-btn-primary ha-btn-sm" onClick={() => setPreviewDoc(doc)}>
                                    <Eye size={13} /> Preview
                                  </button>
                                  <a
                                    className="ha-btn ha-btn-ghost ha-btn-sm"
                                    href={`/api/hms/documents/${encodeURIComponent(doc.doc_id)}/content?download=1`}
                                    title="Download file"
                                  >
                                    <Download size={13} /> Download
                                  </a>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {tab === 'emergency' && (
                    <div>
                      <div className="ha-section-toolbar">
                        <div>
                          <h3>Emergency Profile Metadata & Surgical History</h3>
                          <p>Verified blood group, allergy classification, and recorded surgical procedures.</p>
                        </div>
                      </div>

                      <form onSubmit={saveEmergencyBasics} className="ha-composer-card" style={{ marginBottom: 18 }}>
                        <div className="ha-composer-title">
                          <Droplets size={15} /> Blood Group & Allergy Verification Metadata
                        </div>
                        <div className="ha-form-grid">
                          <div className="ha-field">
                            <label>Blood Group</label>
                            <input value={emgBasics.bloodType} onChange={(e) => setEmgBasics({ ...emgBasics, bloodType: e.target.value })} placeholder="e.g. A+" />
                          </div>
                          <div className="ha-field">
                            <label>Blood Verification</label>
                            <select value={emgBasics.bloodTypeVerificationStatus} onChange={(e) => setEmgBasics({ ...emgBasics, bloodTypeVerificationStatus: e.target.value })}>
                              <option value="LAB_VERIFIED">LAB_VERIFIED</option>
                              <option value="CLINICIAN_RECORDED">CLINICIAN_RECORDED</option>
                              <option value="SELF_REPORTED">SELF_REPORTED</option>
                              <option value="UNVERIFIED">UNVERIFIED</option>
                            </select>
                          </div>
                          <div className="ha-field">
                            <label>Known Allergies</label>
                            <input value={emgBasics.allergiesText} onChange={(e) => setEmgBasics({ ...emgBasics, allergiesText: e.target.value })} placeholder="Leave blank if not recorded" />
                          </div>
                          <div className="ha-field">
                            <label>Allergy Verification</label>
                            <select value={emgBasics.allergiesVerificationStatus} onChange={(e) => setEmgBasics({ ...emgBasics, allergiesVerificationStatus: e.target.value })}>
                              <option value="LAB_VERIFIED">LAB_VERIFIED</option>
                              <option value="CLINICIAN_RECORDED">CLINICIAN_RECORDED</option>
                              <option value="SELF_REPORTED">SELF_REPORTED</option>
                              <option value="UNVERIFIED">UNVERIFIED</option>
                            </select>
                          </div>
                        </div>
                        <div className="ha-composer-actions">
                          <button type="submit" className="ha-btn ha-btn-primary ha-btn-sm">Update Emergency Basics</button>
                        </div>
                      </form>

                      <div className="ha-section-toolbar">
                        <div>
                          <h4 style={{ margin: 0, color: '#16324f' }}>Surgical Procedures</h4>
                        </div>
                        {auth.staff.role === 'DOCTOR' && (
                          <button
                            type="button"
                            className={`ha-btn ${openComposer === 'surgery' ? 'ha-btn-ghost' : 'ha-btn-primary'} ha-btn-sm`}
                            onClick={() => toggleComposer('surgery')}
                          >
                            {openComposer === 'surgery' ? <><X size={14} /> Close Form</> : <><Plus size={14} /> Record Surgery</>}
                          </button>
                        )}
                      </div>

                      {openComposer === 'surgery' && auth.staff.role === 'DOCTOR' && (
                        <form onSubmit={submitSurgery} className="ha-composer-card">
                          <div className="ha-composer-title"><Scissors size={15} /> Record Surgical Procedure</div>
                          <div className="ha-form-grid">
                            <div className="ha-field"><label>Code *</label><input value={surgForm.procedureCode} onChange={(e) => setSurgForm({ ...surgForm, procedureCode: e.target.value })} required /></div>
                            <div className="ha-field"><label>Procedure Name *</label><input value={surgForm.procedureName} onChange={(e) => setSurgForm({ ...surgForm, procedureName: e.target.value })} required /></div>
                            <div className="ha-field"><label>Date Performed *</label><input type="date" value={surgForm.performedDate} onChange={(e) => setSurgForm({ ...surgForm, performedDate: e.target.value })} required /></div>
                            <div className="ha-field"><label>Verification</label><select value={surgForm.verificationStatus} onChange={(e) => setSurgForm({ ...surgForm, verificationStatus: e.target.value })}><option value="CLINICIAN_RECORDED">CLINICIAN_RECORDED</option><option value="SELF_REPORTED">SELF_REPORTED</option><option value="LAB_VERIFIED">LAB_VERIFIED</option></select></div>
                          </div>
                          <div className="ha-composer-actions">
                            <button type="button" className="ha-btn ha-btn-ghost ha-btn-sm" onClick={() => setOpenComposer(null)}>Cancel</button>
                            <button type="submit" className="ha-btn ha-btn-primary ha-btn-sm">Save Surgery</button>
                          </div>
                        </form>
                      )}

                      {(chart.surgeries || []).length === 0 ? (
                        <div className="ha-empty-box">No surgical procedures recorded.</div>
                      ) : (
                        <div className="ha-table-wrap">
                          <table className="ha-table">
                            <thead><tr><th>ID</th><th>Procedure</th><th>Performed</th><th>Classification</th><th>Verification</th></tr></thead>
                            <tbody>
                              {(chart.surgeries || []).map((s) => (
                                <tr key={s.procedure_id}>
                                  <td><code>{s.procedure_id}</code></td>
                                  <td><strong>{s.procedure_name}</strong></td>
                                  <td>{String(s.performed_date).slice(0, 10)}</td>
                                  <td>{s.is_major ? <span className="ha-badge ha-badge-warn">Major</span> : <span className="ha-badge ha-badge-muted">Minor</span>}</td>
                                  <td><span className="ha-badge ha-badge-blue">{s.verification_status}</span></td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      </main>

      <RegisterPatientModal
        open={showRegister}
        dobMode={dobMode}
        regForm={regForm}
        regBusy={regBusy}
        regError={regError}
        onDobModeChange={setDobMode}
        onFormChange={setRegForm}
        onSubmit={handleRegisterPatient}
        onClose={() => setShowRegister(false)}
      />

      <DocumentPreviewModal
        doc={previewDoc}
        hospitalName={auth.hospital.name}
        categoryLabel={previewDoc ? DOC_CAT_LABEL[previewDoc.doc_category] || previewDoc.doc_category : ''}
        formatBytes={formatBytes}
        onClose={() => setPreviewDoc(null)}
      />
    </div>
  );
}
