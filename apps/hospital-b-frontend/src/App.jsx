import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ClipboardList,
  Download,
  Droplets,
  Eye,
  FileText,
  FileUp,
  FlaskConical,
  HeartPulse,
  Image as ImageIcon,
  LayoutDashboard,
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
  TestTube,
  UserPlus,
  X,
} from 'lucide-react';
import LoginView from './components/LoginView.jsx';
import DocumentPreviewModal from './components/DocumentPreviewModal.jsx';
import RegisterPersonModal from './components/RegisterPersonModal.jsx';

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

function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return d.toLocaleDateString();
}

export default function App() {
  const [auth, setAuth] = useState(null);
  const [checking, setChecking] = useState(true);
  const [email, setEmail] = useState('dr.adhikari@kmch.demo');
  const [password, setPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [dashboard, setDashboard] = useState(null);
  const [fhirMeta, setFhirMeta] = useState(null);
  const [persons, setPersons] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCode, setSelectedCode] = useState(null);
  const [record, setRecord] = useState(null);
  const [recordLoading, setRecordLoading] = useState(false);
  const [tab, setTab] = useState('overview');
  const [openComposer, setOpenComposer] = useState(null);
  const [docFilter, setDocFilter] = useState('all');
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
    setRecordLoading(true);
    try {
      const data = await apiFetch(`/api/hms/persons/${encodeURIComponent(code)}`);
      setRecord(data);
      setEmgBasics({
        aboGroup: data.person?.abo_group || '',
        aboVerificationState: data.person?.abo_verification_state || 'CLINICIAN_RECORDED',
        allergiesText: '',
        allergiesVerificationState: 'CLINICIAN_RECORDED',
      });
      return data;
    } finally {
      setRecordLoading(false);
    }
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
    setOpenComposer(null);
    loadRecord(selectedCode).catch((err) => setError(err.message));
  }, [auth, selectedCode, loadRecord]);

  async function login(e) {
    e.preventDefault();
    setLoginError('');
    setLoginBusy(true);
    try {
      setAuth(await apiFetch('/api/hms/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }));
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setLoginBusy(false);
    }
  }

  async function logout() {
    await apiFetch('/api/hms/auth/logout', { method: 'POST' }).catch(() => {});
    setAuth(null);
    setRecord(null);
    setPassword('');
    setError('');
    setNotice('');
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

  async function handleClearSearch() {
    setSearchQuery('');
    setError('');
    try {
      await loadPersonsAndDash('');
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
            : `Registered ${result.person.person_code} locally (unlinked). Linking note: ${result.linkResult.message}`
        );
      } else {
        setNotice(`Registered new person ${result.person.person_code} in Hospital B (Swasthya ID optional / unlinked).`);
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
      setNotice(`Swasthya ID link status updated: ${data.person.identity_link_state}`);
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
      setOpenComposer(null);
      await loadRecord(selectedCode);
      await loadPersonsAndDash();
      setNotice('Encounter recorded in person chart.');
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
      setOpenComposer(null);
      await loadRecord(selectedCode);
      setNotice('Condition recorded in person chart.');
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
      setNotice('Emergency-profile ABO and allergy metadata updated.');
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
      setOpenComposer(null);
      await loadRecord(selectedCode);
      setNotice('Surgical event added to person chart.');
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
      setOpenComposer(null);
      await loadRecord(selectedCode);
      await loadPersonsAndDash();
      setNotice('Laboratory test result saved to person chart.');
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
      setOpenComposer(null);
      await loadRecord(selectedCode);
      await loadPersonsAndDash();
      setNotice('Diagnostic study saved to person chart.');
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
      setOpenComposer(null);
      await loadRecord(selectedCode);
      await loadPersonsAndDash();
      setNotice('Medication order saved to person chart.');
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
      setOpenComposer(null);
      await loadRecord(selectedCode);
      await loadPersonsAndDash();
      setNotice('Document uploaded to Hospital B archive.');
    } catch (err) {
      setError(err.message);
    } finally {
      setDocBusy(false);
    }
  }

  const filteredDocuments = useMemo(() => {
    const docs = record?.documents || [];
    if (docFilter === 'pdf') return docs.filter((d) => d.content_type === 'application/pdf');
    if (docFilter === 'image') return docs.filter((d) => String(d.content_type || '').startsWith('image/'));
    if (docFilter === 'labs_rx') {
      return docs.filter((d) => ['BLOOD_TEST', 'RADIOLOGY_REPORT', 'PRESCRIPTION'].includes(d.category_code));
    }
    return docs;
  }, [record?.documents, docFilter]);

  function toggleComposer(name) {
    setOpenComposer((prev) => (prev === name ? null : name));
  }

  function switchTab(nextTab, composer = null) {
    setTab(nextTab);
    setOpenComposer(composer);
  }

  if (checking) {
    return (
      <div className="hb-loading-screen">
        <div className="hb-loading-box">
          <HeartPulse size={24} color="#147a74" />
          <span>Loading KMCH CareOS Clinical Workstation...</span>
        </div>
      </div>
    );
  }

  if (!auth) {
    return (
      <LoginView
        email={email}
        password={password}
        loginError={loginError}
        busy={loginBusy}
        onEmailChange={setEmail}
        onPasswordChange={setPassword}
        onSubmit={login}
      />
    );
  }

  const canEditEmergency = ['PHYSICIAN', 'SPECIALIST'].includes(auth.clinician.role);
  const activeConditions = (record?.conditions || []).filter((c) => c.lifecycle_state === 'active');

  return (
    <div className="hb-shell">
      <aside className="hb-rail">
        <div className="hb-rail-brand">
          <div className="hb-rail-logo" aria-hidden="true">
            <HeartPulse size={22} />
          </div>
          <div>
            <div className="hb-rail-title">KMCH CareOS</div>
            <div className="hb-rail-sub">Hospital B Workstation</div>
          </div>
        </div>

        <button
          type="button"
          className="hb-btn hb-btn-teal hb-btn-block"
          onClick={() => {
            setRegError('');
            setShowRegister(true);
          }}
        >
          <UserPlus size={15} /> Register New Person
        </button>

        <form onSubmit={handleSearch} className="hb-rail-search-form">
          <div className="hb-rail-search-wrap">
            <Search size={13} className="hb-rail-search-icon" aria-hidden="true" />
            <input
              className="hb-search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, HB-*, phone"
              aria-label="Search Hospital B persons"
            />
            {searchQuery && (
              <button type="button" className="hb-rail-search-clear" onClick={handleClearSearch} title="Clear search" aria-label="Clear search">
                <X size={12} />
              </button>
            )}
          </div>
          <button type="submit" className="hb-btn hb-btn-rail-ghost hb-btn-sm">
            Find
          </button>
        </form>

        <div className="hb-rail-section-label">
          <span>Person Registry</span>
          <span>{persons.length}</span>
        </div>

        <div className="hb-rail-list" role="listbox" aria-label="Registered persons">
          {persons.length === 0 ? (
            <div className="hb-rail-empty">No matching person records found.</div>
          ) : (
            persons.map((p) => {
              const active = selectedCode === p.person_code;
              return (
                <button
                  key={p.person_code}
                  type="button"
                  role="option"
                  aria-selected={active}
                  className={`hb-rail-item ${active ? 'active' : ''}`}
                  onClick={() => setSelectedCode(p.person_code)}
                >
                  <div className="hb-rail-item-top">
                    <span className="hb-rail-person-name">{p.given_name} {p.family_name}</span>
                    <code>{p.person_code}</code>
                  </div>
                  <div className="hb-rail-item-meta">
                    {p.encounter_count} enc · {p.result_count} labs · {p.doc_count} docs
                  </div>
                  <div className="hb-rail-item-link">
                    <span className={`hb-rail-link-dot ${p.identity_link_state === 'VERIFIED' ? 'ok' : p.identity_link_state === 'PENDING' ? 'warn' : ''}`} />
                    {p.identity_link_state === 'VERIFIED' ? `Verified · ${p.swasthya_link_ref}` : p.identity_link_state}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="hb-rail-footer">
          <div className="hb-rail-clinician-name">{auth.clinician.displayName}</div>
          <div className="hb-rail-clinician-role">{auth.clinician.role} · {auth.clinician.unitCode}</div>
          <button type="button" className="hb-btn hb-btn-rail-ghost hb-btn-block" onClick={logout}>
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </aside>

      <main className="hb-content">
        <header className="hb-header">
          <div>
            <h1>{auth.hospital.name}</h1>
            <div className="hb-header-meta">
              <span className="hb-pill hb-pill-teal">
                <ShieldCheck size={12} /> {fhirMeta ? `Interoperability Ready (FHIR ${fhirMeta.fhirVersion})` : 'Clinical Record Workspace'}
              </span>
              <span className="hb-pill hb-pill-muted">Hospital B Local Clinical Chart</span>
            </div>
          </div>
        </header>

        {(error || notice) && (
          <div className="hb-alerts-stack">
            {error && (
              <div className="hb-alert hb-alert-err" role="alert">
                <span>{error}</span>
                <button type="button" className="hb-alert-close" onClick={() => setError('')} aria-label="Dismiss error">
                  <X size={14} />
                </button>
              </div>
            )}
            {notice && (
              <div className="hb-alert hb-alert-ok" role="status">
                <span>{notice}</span>
                <button type="button" className="hb-alert-close" onClick={() => setNotice('')} aria-label="Dismiss notice">
                  <X size={14} />
                </button>
              </div>
            )}
          </div>
        )}

        {dashboard && (
          <div className="hb-metrics" aria-label="Hospital activity summary">
            <div className="hb-metric"><div className="hb-metric-label">Persons</div><div className="hb-metric-val">{dashboard.metrics.persons}</div></div>
            <div className="hb-metric"><div className="hb-metric-label">Encounters</div><div className="hb-metric-val">{dashboard.metrics.encounters}</div></div>
            <div className="hb-metric"><div className="hb-metric-label">Test Results</div><div className="hb-metric-val">{dashboard.metrics.testResults}</div></div>
            <div className="hb-metric"><div className="hb-metric-label">Studies</div><div className="hb-metric-val">{dashboard.metrics.studies}</div></div>
            <div className="hb-metric"><div className="hb-metric-label">Med Orders</div><div className="hb-metric-val">{dashboard.metrics.medicationOrders}</div></div>
            <div className="hb-metric"><div className="hb-metric-label">Documents</div><div className="hb-metric-val">{dashboard.metrics.documents}</div></div>
          </div>
        )}

        {!record ? (
          <div className="hb-card hb-empty-state">
            {recordLoading ? 'Loading selected person record...' : 'Select a person from the registry or register a new person.'}
          </div>
        ) : (
          <>
            <section className="hb-card hb-identity-card">
              <div className="hb-identity-top">
                <div>
                  <div className="hb-identity-title-row">
                    <h2>{record.person.given_name} {record.person.family_name}</h2>
                    <code className="hb-person-code">{record.person.person_code}</code>
                    <span className="hb-pill hb-pill-muted">Hospital B Record</span>
                  </div>
                  <div className="hb-identity-meta">
                    <span><strong>Birth Date:</strong> {String(record.person.birth_date).slice(0, 10)}</span>
                    <span><strong>Gender:</strong> {record.person.gender_code}</span>
                    <span><Phone size={12} /> {record.person.contact_mobile || 'No mobile recorded'}</span>
                    <span><strong>Location:</strong> {[record.person.city_area, record.person.postal_address].filter(Boolean).join(' · ') || '—'}</span>
                  </div>
                </div>

                <div className="hb-identity-flags">
                  <span className="hb-flag-chip hb-flag-abo">
                    <Droplets size={13} />
                    ABO: <strong>{record.person.abo_group || '—'}</strong>
                    {record.person.abo_verification_state && (
                      <span className="hb-flag-sub">({record.person.abo_verification_state})</span>
                    )}
                  </span>
                  {(record.person.risk_flags || []).map((f) => (
                    <span key={f} className="hb-flag-chip hb-flag-risk">
                      <AlertTriangle size={12} /> {f}
                    </span>
                  ))}
                </div>
              </div>

              <div className="hb-link-strip">
                <div className="hb-link-status">
                  <Link2 size={15} color="#147a74" />
                  <strong>Swasthya ID Status:</strong>
                  <span className={`hb-pill ${linkPillClass(record.person.identity_link_state)}`}>{record.person.identity_link_state}</span>
                  {record.person.swasthya_link_ref && <code className="hb-sw-ref">{record.person.swasthya_link_ref}</code>}
                  {record.person.identity_link_state === 'PENDING' && (
                    <span className="hb-link-pending">Awaiting patient confirmation in Swasthya ID Portal.</span>
                  )}
                </div>

                <div className="hb-link-actions">
                  {record.person.identity_link_state === 'PENDING' && (
                    <button type="button" className="hb-btn hb-btn-ghost hb-btn-sm" onClick={syncLink}>
                      <RefreshCw size={13} /> Sync Status
                    </button>
                  )}
                  {record.person.identity_link_state !== 'VERIFIED' && (
                    <form onSubmit={initiateLink} className="hb-link-form">
                      <input
                        value={linkInput}
                        onChange={(e) => setLinkInput(e.target.value)}
                        placeholder="Enter Swasthya ID (e.g. SW-10001)"
                        aria-label="Swasthya ID to link"
                        required
                      />
                      <button type="submit" className="hb-btn hb-btn-teal hb-btn-sm" disabled={linkBusy}>
                        <Link2 size={13} /> {linkBusy ? 'Sending...' : 'Request Link'}
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </section>

            <nav className="hb-tabs" role="tablist" aria-label="Clinical chart sections">
              <button type="button" role="tab" aria-selected={tab === 'overview'} className={`hb-tab ${tab === 'overview' ? 'active' : ''}`} onClick={() => switchTab('overview')}>
                <LayoutDashboard size={14} /> Overview
              </button>
              <button type="button" role="tab" aria-selected={tab === 'encounters'} className={`hb-tab ${tab === 'encounters' ? 'active' : ''}`} onClick={() => switchTab('encounters')}>
                <Stethoscope size={14} /> Encounters & Conditions <span className="hb-tab-count">{record.encounters.length + record.conditions.length}</span>
              </button>
              <button type="button" role="tab" aria-selected={tab === 'documents'} className={`hb-tab ${tab === 'documents' ? 'active' : ''}`} onClick={() => switchTab('documents')}>
                <FileText size={14} /> Documents & Imaging <span className="hb-tab-count">{record.documents.length}</span>
              </button>
              <button type="button" role="tab" aria-selected={tab === 'labs'} className={`hb-tab ${tab === 'labs' ? 'active' : ''}`} onClick={() => switchTab('labs')}>
                <TestTube size={14} /> Lab & Diagnostic Studies <span className="hb-tab-count">{record.testResults.length + record.studies.length}</span>
              </button>
              <button type="button" role="tab" aria-selected={tab === 'medications'} className={`hb-tab ${tab === 'medications' ? 'active' : ''}`} onClick={() => switchTab('medications')}>
                <Pill size={14} /> Medications <span className="hb-tab-count">{record.medicationOrders.length}</span>
              </button>
              <button type="button" role="tab" aria-selected={tab === 'emergency'} className={`hb-tab ${tab === 'emergency' ? 'active' : ''}`} onClick={() => switchTab('emergency')}>
                <Scissors size={14} /> Emergency & Surgical <span className="hb-tab-count">{(record.surgeries || []).length}</span>
              </button>
            </nav>

            {tab === 'overview' && (
              <div className="hb-overview-grid">
                <div className="hb-card">
                  <div className="hb-card-head">
                    <h3><Stethoscope size={16} /> Recent Encounters & Active Conditions</h3>
                    <button type="button" className="hb-btn hb-btn-ghost hb-btn-sm" onClick={() => switchTab('encounters')}>
                      Manage <ArrowRight size={13} />
                    </button>
                  </div>

                  {activeConditions.length > 0 && (
                    <div className="hb-chip-row">
                      {activeConditions.map((c) => (
                        <span key={c.condition_ref} className={`hb-pill ${c.criticality_level === 'CRITICAL' ? 'hb-pill-red' : 'hb-pill-warn'}`}>
                          {c.label} {c.criticality_level === 'CRITICAL' ? '· CRITICAL' : ''}
                        </span>
                      ))}
                    </div>
                  )}

                  {record.encounters.length === 0 ? (
                    <div className="hb-empty-inline">No encounters recorded yet.</div>
                  ) : (
                    <div className="hb-stack-sm">
                      {record.encounters.slice(0, 3).map((enc) => (
                        <div key={enc.encounter_ref} className="hb-timeline-item">
                          <div className="hb-timeline-top">
                            <strong>{enc.reason_summary}</strong>
                            <span className="hb-pill hb-pill-teal">{enc.care_class}</span>
                          </div>
                          <div className="hb-muted-sm">
                            {new Date(enc.occurred_start).toLocaleDateString()} · {enc.service_unit} · {enc.lead_clinician}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="hb-card">
                  <div className="hb-card-head">
                    <h3><FileText size={16} /> Recent Documents & Imaging</h3>
                    <button type="button" className="hb-btn hb-btn-ghost hb-btn-sm" onClick={() => switchTab('documents')}>
                      Open Archive ({record.documents.length}) <ArrowRight size={13} />
                    </button>
                  </div>

                  {record.documents.length === 0 ? (
                    <div className="hb-empty-inline">No documents or medical images uploaded yet.</div>
                  ) : (
                    <div className="hb-stack-sm">
                      {record.documents.slice(0, 3).map((doc) => {
                        const isPdf = doc.content_type === 'application/pdf';
                        return (
                          <div key={doc.attachment_ref} className="hb-mini-doc-row">
                            <div className={`hb-doc-badge-tile ${isPdf ? 'pdf' : 'img'}`}>
                              {isPdf ? <FileText size={15} /> : <ImageIcon size={15} />}
                            </div>
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div className="hb-truncate"><strong>{doc.title}</strong></div>
                              <div className="hb-muted-sm">
                                {DOC_CAT_LABEL[doc.category_code] || doc.category_code} · {formatDate(doc.created_ts)}
                              </div>
                            </div>
                            <button type="button" className="hb-btn hb-btn-ghost hb-btn-sm" onClick={() => setPreviewDoc(doc)}>
                              <Eye size={13} /> View
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="hb-card">
                  <div className="hb-card-head">
                    <h3><TestTube size={16} /> Latest Lab Results & Diagnostic Studies</h3>
                    <button type="button" className="hb-btn hb-btn-ghost hb-btn-sm" onClick={() => switchTab('labs')}>
                      View All <ArrowRight size={13} />
                    </button>
                  </div>

                  {record.testResults.length === 0 && record.studies.length === 0 ? (
                    <div className="hb-empty-inline">No test results or diagnostic studies recorded yet.</div>
                  ) : (
                    <div className="hb-stack-sm">
                      {record.testResults.slice(0, 3).map((t) => (
                        <div key={t.result_ref} className="hb-kv-row">
                          <div>
                            <strong>{t.analyte_name}</strong>
                            <div className="hb-muted-sm">{t.lab_unit} · {formatDate(t.sampled_ts)}</div>
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <strong>{t.measurement?.value} {t.measurement?.unit}</strong>
                            <div>
                              <span className={`hb-pill ${t.interpretation === 'normal' ? 'hb-pill-teal' : 'hb-pill-red'}`}>{t.interpretation}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                      {record.studies.slice(0, 1).map((s) => (
                        <div key={s.study_ref} className="hb-timeline-item">
                          <strong>{s.study_name}</strong>
                          <div className="hb-muted-sm">{s.conclusion}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="hb-card">
                  <div className="hb-card-head">
                    <h3><Pill size={16} /> Medication Orders & Surgical Summary</h3>
                    <button type="button" className="hb-btn hb-btn-ghost hb-btn-sm" onClick={() => switchTab('medications')}>
                      Medications <ArrowRight size={13} />
                    </button>
                  </div>

                  {record.medicationOrders.length === 0 ? (
                    <div className="hb-empty-inline">No medication orders recorded yet.</div>
                  ) : (
                    <div className="hb-stack-sm">
                      {record.medicationOrders.slice(0, 4).map((m) => (
                        <div key={m.order_ref} className="hb-kv-row">
                          <div>
                            <strong>{m.medication_label}</strong>
                            <div className="hb-muted-sm">{m.dose_value} {m.dose_unit} · {m.schedule_code} · {m.course_days}d</div>
                          </div>
                          <span className="hb-pill hb-pill-teal">{m.order_state}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {(record.surgeries || []).length > 0 && (
                    <div className="hb-overview-subfooter">
                      <span><strong>Recorded Surgeries:</strong> {(record.surgeries || []).length}</span>
                      <button type="button" className="hb-link-btn" onClick={() => switchTab('emergency')}>
                        View Emergency & Surgical History
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'encounters' && (
              <div className="hb-stack-lg">
                <section className="hb-card">
                  <div className="hb-section-toolbar">
                    <div>
                      <h3><Stethoscope size={16} /> Clinical Encounters ({record.encounters.length})</h3>
                      <p>Consultations, inpatient admissions, emergency visits, and telehealth follow-ups.</p>
                    </div>
                    <button
                      type="button"
                      className={`hb-btn ${openComposer === 'encounter' ? 'hb-btn-ghost' : 'hb-btn-teal'} hb-btn-sm`}
                      onClick={() => toggleComposer('encounter')}
                    >
                      {openComposer === 'encounter' ? <><X size={14} /> Close Form</> : <><Plus size={14} /> New Encounter</>}
                    </button>
                  </div>

                  {openComposer === 'encounter' && (
                    <form onSubmit={addEncounter} className="hb-composer-card">
                      <div className="hb-composer-title"><Plus size={14} /> Create Encounter / Consultation Note</div>
                      <div className="hb-form-row">
                        <div className="hb-field"><label>Care Class</label><select value={encForm.careClass} onChange={(e) => setEncForm({ ...encForm, careClass: e.target.value })}><option value="ambulatory">ambulatory</option><option value="emergency">emergency</option><option value="inpatient">inpatient</option><option value="telehealth">telehealth</option></select></div>
                        <div className="hb-field"><label>Service Unit *</label><input value={encForm.serviceUnit} onChange={(e) => setEncForm({ ...encForm, serviceUnit: e.target.value })} required /></div>
                        <div className="hb-field"><label>Facility Branch *</label><input value={encForm.facilityBranch} onChange={(e) => setEncForm({ ...encForm, facilityBranch: e.target.value })} required /></div>
                      </div>
                      <div className="hb-field"><label>Reason / Consultation Notes *</label><textarea rows={2} value={encForm.reasonSummary} onChange={(e) => setEncForm({ ...encForm, reasonSummary: e.target.value })} placeholder="Chief complaint, clinical assessment, and follow-up plan" required /></div>
                      <div className="hb-composer-actions">
                        <button type="button" className="hb-btn hb-btn-ghost hb-btn-sm" onClick={() => setOpenComposer(null)}>Cancel</button>
                        <button type="submit" className="hb-btn hb-btn-teal hb-btn-sm">Save Encounter</button>
                      </div>
                    </form>
                  )}

                  {record.encounters.length === 0 ? (
                    <div className="hb-empty-inline">No encounters recorded yet for this person.</div>
                  ) : (
                    <div className="hb-stack-sm">
                      {record.encounters.map((enc) => (
                        <div key={enc.encounter_ref} className="hb-timeline-item">
                          <div className="hb-timeline-top">
                            <strong>{enc.reason_summary}</strong>
                            <span className="hb-pill hb-pill-teal">{enc.care_class} · {enc.encounter_ref}</span>
                          </div>
                          <div className="hb-muted-sm" style={{ marginTop: 4 }}>
                            {new Date(enc.occurred_start).toLocaleString()} · {enc.service_unit} ({enc.facility_branch}) · Clinician: {enc.lead_clinician}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="hb-card">
                  <div className="hb-section-toolbar">
                    <div>
                      <h3><ClipboardList size={16} /> Diagnoses & Conditions ({record.conditions.length})</h3>
                      <p>Active, resolved, and critical clinical conditions tracked at Hospital B.</p>
                    </div>
                    <button
                      type="button"
                      className={`hb-btn ${openComposer === 'condition' ? 'hb-btn-ghost' : 'hb-btn-teal'} hb-btn-sm`}
                      onClick={() => toggleComposer('condition')}
                    >
                      {openComposer === 'condition' ? <><X size={14} /> Close Form</> : <><Plus size={14} /> Add Condition</>}
                    </button>
                  </div>

                  {openComposer === 'condition' && (
                    <form onSubmit={addCondition} className="hb-composer-card">
                      <div className="hb-composer-title"><Plus size={14} /> Record Condition / Diagnosis</div>
                      <div className="hb-form-row">
                        <div className="hb-field"><label>Code *</label><input value={condForm.icdSyntheticCode} onChange={(e) => setCondForm({ ...condForm, icdSyntheticCode: e.target.value })} required /></div>
                        <div className="hb-field"><label>Condition Label *</label><input value={condForm.label} onChange={(e) => setCondForm({ ...condForm, label: e.target.value })} required /></div>
                        <div className="hb-field"><label>Lifecycle State</label><select value={condForm.lifecycleState} onChange={(e) => setCondForm({ ...condForm, lifecycleState: e.target.value })}><option value="active">active</option><option value="resolved">resolved</option><option value="recurrence">recurrence</option></select></div>
                        <div className="hb-field"><label>Associated Encounter</label><select value={condForm.encounterRef} onChange={(e) => setCondForm({ ...condForm, encounterRef: e.target.value })}><option value="">None</option>{record.encounters.map((e) => <option key={e.encounter_ref} value={e.encounter_ref}>{e.encounter_ref}</option>)}</select></div>
                      </div>
                      <div className="hb-field"><label>Clinician Note</label><input value={condForm.clinicianNote} onChange={(e) => setCondForm({ ...condForm, clinicianNote: e.target.value })} /></div>
                      <label className="hb-checkbox-row">
                        <input type="checkbox" checked={condForm.criticalityLevel === 'CRITICAL'} onChange={(e) => setCondForm({ ...condForm, criticalityLevel: e.target.checked ? 'CRITICAL' : 'NON_CRITICAL' })} />
                        Mark as CRITICAL condition (included in emergency profile while active)
                      </label>
                      <div className="hb-composer-actions">
                        <button type="button" className="hb-btn hb-btn-ghost hb-btn-sm" onClick={() => setOpenComposer(null)}>Cancel</button>
                        <button type="submit" className="hb-btn hb-btn-teal hb-btn-sm">Save Condition</button>
                      </div>
                    </form>
                  )}

                  {record.conditions.length === 0 ? (
                    <div className="hb-empty-inline">No conditions documented yet.</div>
                  ) : (
                    <div className="hb-table-wrap">
                      <table className="hb-table">
                        <thead><tr><th>Ref</th><th>Code</th><th>Condition</th><th>State / Criticality</th><th>Clinician Note</th></tr></thead>
                        <tbody>
                          {record.conditions.map((c) => (
                            <tr key={c.condition_ref}>
                              <td><code>{c.condition_ref}</code></td>
                              <td><code>{c.icd_synthetic_code || '—'}</code></td>
                              <td><strong>{c.label}</strong></td>
                              <td>
                                <span className={`hb-pill ${c.lifecycle_state === 'active' ? 'hb-pill-warn' : 'hb-pill-teal'}`}>{c.lifecycle_state}</span>{' '}
                                {c.criticality_level === 'CRITICAL' && <span className="hb-pill hb-pill-red">CRITICAL</span>}
                              </td>
                              <td>{c.clinician_note || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            )}

            {tab === 'documents' && (
              <section className="hb-card">
                <div className="hb-section-toolbar">
                  <div>
                    <h3><FileText size={16} /> Clinical Documents & Medical Images ({record.documents.length})</h3>
                    <p>PDF reports, X-rays, prescriptions, and clinical attachments stored in Hospital B.</p>
                  </div>
                  <button
                    type="button"
                    className={`hb-btn ${openComposer === 'doc' ? 'hb-btn-ghost' : 'hb-btn-teal'} hb-btn-sm`}
                    onClick={() => toggleComposer('doc')}
                  >
                    {openComposer === 'doc' ? <><X size={14} /> Close Upload</> : <><FileUp size={14} /> Upload Document / Image</>}
                  </button>
                </div>

                {openComposer === 'doc' && (
                  <form onSubmit={uploadDocument} className="hb-composer-card">
                    <div className="hb-composer-title"><FileUp size={14} /> Upload PDF, JPG/JPEG, or PNG (max 10 MB)</div>
                    <div className="hb-form-row">
                      <div className="hb-field"><label>Document Title *</label><input value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} placeholder="e.g. ECG Tracing" required /></div>
                      <div className="hb-field"><label>Category</label><select value={docForm.category} onChange={(e) => setDocForm({ ...docForm, category: e.target.value })}>{DOC_CATEGORIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}</select></div>
                      <div className="hb-field"><label>Associated Encounter</label><select value={docForm.encounterRef} onChange={(e) => setDocForm({ ...docForm, encounterRef: e.target.value })}><option value="">General (no encounter)</option>{record.encounters.map((e) => <option key={e.encounter_ref} value={e.encounter_ref}>{e.encounter_ref} — {e.service_unit}</option>)}</select></div>
                    </div>
                    <div className="hb-field"><label>Summary / Description</label><input value={docForm.description} onChange={(e) => setDocForm({ ...docForm, description: e.target.value })} placeholder="Clinical context or findings note" /></div>
                    <div className="hb-field">
                      <label>Select File (PDF, JPG/JPEG, PNG) *</label>
                      <input key={fileInputKey} type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(e) => setDocForm({ ...docForm, file: e.target.files?.[0] || null })} required />
                    </div>
                    <div className="hb-composer-actions">
                      <button type="button" className="hb-btn hb-btn-ghost hb-btn-sm" onClick={() => setOpenComposer(null)}>Cancel</button>
                      <button type="submit" className="hb-btn hb-btn-teal hb-btn-sm" disabled={docBusy}><FileUp size={14} /> {docBusy ? 'Uploading...' : 'Save Document'}</button>
                    </div>
                  </form>
                )}

                {record.documents.length > 0 && (
                  <div className="hb-filter-pills" role="group" aria-label="Filter documents">
                    <button type="button" className={`hb-filter-pill ${docFilter === 'all' ? 'active' : ''}`} onClick={() => setDocFilter('all')}>
                      All ({record.documents.length})
                    </button>
                    <button type="button" className={`hb-filter-pill ${docFilter === 'pdf' ? 'active' : ''}`} onClick={() => setDocFilter('pdf')}>
                      PDFs ({record.documents.filter((d) => d.content_type === 'application/pdf').length})
                    </button>
                    <button type="button" className={`hb-filter-pill ${docFilter === 'image' ? 'active' : ''}`} onClick={() => setDocFilter('image')}>
                      Medical Images ({record.documents.filter((d) => String(d.content_type || '').startsWith('image/')).length})
                    </button>
                    <button type="button" className={`hb-filter-pill ${docFilter === 'labs_rx' ? 'active' : ''}`} onClick={() => setDocFilter('labs_rx')}>
                      Labs, Radiology & Rx ({record.documents.filter((d) => ['BLOOD_TEST', 'RADIOLOGY_REPORT', 'PRESCRIPTION'].includes(d.category_code)).length})
                    </button>
                  </div>
                )}

                {filteredDocuments.length === 0 ? (
                  <div className="hb-empty-inline">
                    {record.documents.length === 0 ? 'No uploaded documents yet for this person.' : 'No documents match the selected category filter.'}
                  </div>
                ) : (
                  <div className="hb-doc-list">
                    {filteredDocuments.map((doc) => {
                      const isPdf = doc.content_type === 'application/pdf';
                      return (
                        <div key={doc.attachment_ref} className="hb-doc-row">
                          <div className={`hb-doc-type-tile ${isPdf ? 'pdf' : 'img'}`} aria-hidden="true">
                            {isPdf ? <FileText size={18} /> : <ImageIcon size={18} />}
                            <span>{isPdf ? 'PDF' : 'IMG'}</span>
                          </div>

                          <div className="hb-doc-main">
                            <div className="hb-doc-title-row">
                              <strong>{doc.title}</strong>
                              <span className="hb-pill hb-pill-teal">{DOC_CAT_LABEL[doc.category_code] || doc.category_code}</span>
                              {doc.synthetic_flag && <span className="hb-pill hb-pill-warn">Synthetic</span>}
                            </div>
                            <div className="hb-muted-sm" style={{ marginTop: 3 }}>
                              <code>{doc.attachment_ref}</code> · {doc.display_filename} · {doc.content_type} · {formatBytes(doc.byte_length)}
                              {doc.encounter_ref ? ` · Encounter ${doc.encounter_ref}` : ''}
                            </div>
                            <div className="hb-muted-xs">
                              Uploaded {formatDate(doc.created_ts)} by {doc.authored_by}
                            </div>
                            {doc.summary_note && <div className="hb-doc-summary">{doc.summary_note}</div>}
                          </div>

                          <div className="hb-doc-actions">
                            <button type="button" className="hb-btn hb-btn-teal hb-btn-sm" onClick={() => setPreviewDoc(doc)}>
                              <Eye size={13} /> Preview
                            </button>
                            <a
                              className="hb-btn hb-btn-ghost hb-btn-sm"
                              href={`/api/hms/documents/${encodeURIComponent(doc.attachment_ref)}/content?download=1`}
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
              </section>
            )}

            {tab === 'labs' && (
              <div className="hb-stack-lg">
                <section className="hb-card">
                  <div className="hb-section-toolbar">
                    <div>
                      <h3><FlaskConical size={16} /> Laboratory Test Results ({record.testResults.length})</h3>
                      <p>Quantitative measurements, reference interpretations, and collection dates.</p>
                    </div>
                    <button
                      type="button"
                      className={`hb-btn ${openComposer === 'result' ? 'hb-btn-ghost' : 'hb-btn-teal'} hb-btn-sm`}
                      onClick={() => toggleComposer('result')}
                    >
                      {openComposer === 'result' ? <><X size={14} /> Close Form</> : <><Plus size={14} /> Add Test Result</>}
                    </button>
                  </div>

                  {openComposer === 'result' && (
                    <form onSubmit={addResult} className="hb-composer-card">
                      <div className="hb-composer-title"><TestTube size={14} /> Record Laboratory Test Result</div>
                      <div className="hb-form-row">
                        <div className="hb-field"><label>Panel Code *</label><input value={resForm.panelCode} onChange={(e) => setResForm({ ...resForm, panelCode: e.target.value })} required /></div>
                        <div className="hb-field"><label>Analyte Name *</label><input value={resForm.analyteName} onChange={(e) => setResForm({ ...resForm, analyteName: e.target.value })} placeholder="e.g. Ferritin" required /></div>
                        <div className="hb-field"><label>Value *</label><input type="number" step="0.01" value={resForm.value} onChange={(e) => setResForm({ ...resForm, value: e.target.value })} required /></div>
                        <div className="hb-field"><label>Unit *</label><input value={resForm.unit} onChange={(e) => setResForm({ ...resForm, unit: e.target.value })} placeholder="ng/mL" required /></div>
                        <div className="hb-field"><label>Interpretation</label><select value={resForm.interpretation} onChange={(e) => setResForm({ ...resForm, interpretation: e.target.value })}><option value="normal">normal</option><option value="high">high</option><option value="low">low</option><option value="critical">critical</option></select></div>
                        <div className="hb-field"><label>Encounter</label><select value={resForm.encounterRef} onChange={(e) => setResForm({ ...resForm, encounterRef: e.target.value })}><option value="">None</option>{record.encounters.map((e) => <option key={e.encounter_ref} value={e.encounter_ref}>{e.encounter_ref}</option>)}</select></div>
                      </div>
                      <div className="hb-composer-actions">
                        <button type="button" className="hb-btn hb-btn-ghost hb-btn-sm" onClick={() => setOpenComposer(null)}>Cancel</button>
                        <button type="submit" className="hb-btn hb-btn-teal hb-btn-sm"><Activity size={13} /> Save Test Result</button>
                      </div>
                    </form>
                  )}

                  {record.testResults.length === 0 ? (
                    <div className="hb-empty-inline">No laboratory test results recorded yet.</div>
                  ) : (
                    <div className="hb-table-wrap">
                      <table className="hb-table">
                        <thead><tr><th>Ref</th><th>Analyte</th><th>Lab Unit / Section</th><th>Sampled</th><th>Measurement</th><th>Interpretation</th></tr></thead>
                        <tbody>
                          {record.testResults.map((t) => (
                            <tr key={t.result_ref}>
                              <td><code>{t.result_ref}</code></td>
                              <td><strong>{t.analyte_name}</strong></td>
                              <td>{t.lab_unit}</td>
                              <td>{formatDate(t.sampled_ts)}</td>
                              <td><strong>{t.measurement?.value} {t.measurement?.unit}</strong></td>
                              <td><span className={`hb-pill ${t.interpretation === 'normal' ? 'hb-pill-teal' : 'hb-pill-red'}`}>{t.interpretation}</span></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <section className="hb-card">
                  <div className="hb-section-toolbar">
                    <div>
                      <h3><ScanLine size={16} /> Diagnostic & Imaging Studies ({record.studies.length})</h3>
                      <p>Radiology, cardiology, and specialist study conclusions.</p>
                    </div>
                    <button
                      type="button"
                      className={`hb-btn ${openComposer === 'study' ? 'hb-btn-ghost' : 'hb-btn-teal'} hb-btn-sm`}
                      onClick={() => toggleComposer('study')}
                    >
                      {openComposer === 'study' ? <><X size={14} /> Close Form</> : <><Plus size={14} /> Add Diagnostic Study</>}
                    </button>
                  </div>

                  {openComposer === 'study' && (
                    <form onSubmit={addStudy} className="hb-composer-card">
                      <div className="hb-composer-title"><ScanLine size={14} /> Record Diagnostic Study</div>
                      <div className="hb-form-row">
                        <div className="hb-field"><label>Category *</label><input value={studyForm.categoryCode} onChange={(e) => setStudyForm({ ...studyForm, categoryCode: e.target.value })} required /></div>
                        <div className="hb-field"><label>Study Name *</label><input value={studyForm.studyName} onChange={(e) => setStudyForm({ ...studyForm, studyName: e.target.value })} required /></div>
                        <div className="hb-field"><label>Encounter</label><select value={studyForm.encounterRef} onChange={(e) => setStudyForm({ ...studyForm, encounterRef: e.target.value })}><option value="">None</option>{record.encounters.map((e) => <option key={e.encounter_ref} value={e.encounter_ref}>{e.encounter_ref}</option>)}</select></div>
                      </div>
                      <div className="hb-field"><label>Conclusion *</label><input value={studyForm.conclusion} onChange={(e) => setStudyForm({ ...studyForm, conclusion: e.target.value })} required /></div>
                      <div className="hb-field"><label>Narrative *</label><textarea rows={2} value={studyForm.narrative} onChange={(e) => setStudyForm({ ...studyForm, narrative: e.target.value })} required /></div>
                      <div className="hb-composer-actions">
                        <button type="button" className="hb-btn hb-btn-ghost hb-btn-sm" onClick={() => setOpenComposer(null)}>Cancel</button>
                        <button type="submit" className="hb-btn hb-btn-teal hb-btn-sm">Save Study</button>
                      </div>
                    </form>
                  )}

                  {record.studies.length === 0 ? (
                    <div className="hb-empty-inline">No diagnostic studies recorded yet.</div>
                  ) : (
                    <div className="hb-stack-sm">
                      {record.studies.map((s) => (
                        <div key={s.study_ref} className="hb-timeline-item">
                          <div className="hb-timeline-top">
                            <strong>{s.study_name}</strong>
                            <div style={{ display: 'flex', gap: 6 }}>
                              {s.category_code && <span className="hb-pill hb-pill-muted">{s.category_code}</span>}
                              <code>{s.study_ref}</code>
                            </div>
                          </div>
                          <div style={{ fontSize: 13, marginTop: 4 }}><strong>{s.conclusion}</strong></div>
                          <div className="hb-muted-sm" style={{ marginTop: 2 }}>{s.narrative}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            )}

            {tab === 'medications' && (
              <section className="hb-card">
                <div className="hb-section-toolbar">
                  <div>
                    <h3><Pill size={16} /> Medication Orders ({record.medicationOrders.length})</h3>
                    <p>Prescribed medications, dose schedules, duration, and active order status.</p>
                  </div>
                  <button
                    type="button"
                    className={`hb-btn ${openComposer === 'med' ? 'hb-btn-ghost' : 'hb-btn-teal'} hb-btn-sm`}
                    onClick={() => toggleComposer('med')}
                  >
                    {openComposer === 'med' ? <><X size={14} /> Close Form</> : <><Plus size={14} /> Add Medication Order</>}
                  </button>
                </div>

                {openComposer === 'med' && (
                  <form onSubmit={addMedOrder} className="hb-composer-card">
                    <div className="hb-composer-title"><Pill size={14} /> Create Medication Order</div>
                    <div className="hb-form-row">
                      <div className="hb-field"><label>Med Code *</label><input value={medForm.medCode} onChange={(e) => setMedForm({ ...medForm, medCode: e.target.value })} required /></div>
                      <div className="hb-field"><label>Medication *</label><input value={medForm.medicationLabel} onChange={(e) => setMedForm({ ...medForm, medicationLabel: e.target.value })} required /></div>
                      <div className="hb-field"><label>Dose *</label><input value={medForm.doseValue} onChange={(e) => setMedForm({ ...medForm, doseValue: e.target.value })} placeholder="e.g. 500" required /></div>
                      <div className="hb-field"><label>Unit *</label><input value={medForm.doseUnit} onChange={(e) => setMedForm({ ...medForm, doseUnit: e.target.value })} required /></div>
                      <div className="hb-field"><label>Schedule *</label><input value={medForm.scheduleCode} onChange={(e) => setMedForm({ ...medForm, scheduleCode: e.target.value })} required /></div>
                      <div className="hb-field"><label>Duration (Days) *</label><input type="number" min="1" max="365" value={medForm.courseDays} onChange={(e) => setMedForm({ ...medForm, courseDays: e.target.value })} required /></div>
                      <div className="hb-field"><label>Encounter</label><select value={medForm.encounterRef} onChange={(e) => setMedForm({ ...medForm, encounterRef: e.target.value })}><option value="">None</option>{record.encounters.map((e) => <option key={e.encounter_ref} value={e.encounter_ref}>{e.encounter_ref}</option>)}</select></div>
                    </div>
                    <div className="hb-field"><label>Sig / Instructions *</label><input value={medForm.sigText} onChange={(e) => setMedForm({ ...medForm, sigText: e.target.value })} required /></div>
                    <div className="hb-composer-actions">
                      <button type="button" className="hb-btn hb-btn-ghost hb-btn-sm" onClick={() => setOpenComposer(null)}>Cancel</button>
                      <button type="submit" className="hb-btn hb-btn-teal hb-btn-sm">Save Medication Order</button>
                    </div>
                  </form>
                )}

                {record.medicationOrders.length === 0 ? (
                  <div className="hb-empty-inline">No medication orders recorded yet.</div>
                ) : (
                  <div className="hb-table-wrap">
                    <table className="hb-table">
                      <thead><tr><th>Order Ref</th><th>Medication</th><th>Dose & Schedule</th><th>Course</th><th>Sig / Instructions</th><th>Status</th></tr></thead>
                      <tbody>
                        {record.medicationOrders.map((m) => (
                          <tr key={m.order_ref}>
                            <td><code>{m.order_ref}</code></td>
                            <td><strong>{m.medication_label}</strong></td>
                            <td>{m.dose_value} {m.dose_unit} · {m.schedule_code}</td>
                            <td>{m.course_days} days</td>
                            <td>{m.sig_text}</td>
                            <td><span className="hb-pill hb-pill-teal">{m.order_state}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {tab === 'emergency' && (
              <div className="hb-stack-lg">
                <section className="hb-card">
                  <div className="hb-section-toolbar">
                    <div>
                      <h3><Droplets size={16} /> Emergency Profile Metadata</h3>
                      <p>Blood group verification status, risk flags, and documented allergies.</p>
                    </div>
                  </div>

                  <div className="hb-emergency-summary">
                    <div className="hb-emg-stat">
                      <span className="hb-muted-xs">ABO BLOOD GROUP</span>
                      <strong>{record.person.abo_group || 'Not recorded'}</strong>
                      <span className="hb-pill hb-pill-teal">{record.person.abo_verification_state || 'UNVERIFIED'}</span>
                    </div>
                    <div className="hb-emg-stat">
                      <span className="hb-muted-xs">RISK FLAGS</span>
                      <div className="hb-chip-row" style={{ marginTop: 4 }}>
                        {(record.person.risk_flags || []).length === 0 ? (
                          <span className="hb-muted-sm">None listed</span>
                        ) : (
                          (record.person.risk_flags || []).map((f) => (
                            <span key={f} className="hb-pill hb-pill-warn">{f}</span>
                          ))
                        )}
                      </div>
                    </div>
                  </div>

                  {canEditEmergency ? (
                    <form onSubmit={saveEmergencyBasics} className="hb-composer-card" style={{ marginTop: 14, marginBottom: 0 }}>
                      <div className="hb-composer-title">Update Emergency Basics</div>
                      <div className="hb-form-row">
                        <div className="hb-field"><label>ABO Group</label><input value={emgBasics.aboGroup} onChange={(e) => setEmgBasics({ ...emgBasics, aboGroup: e.target.value })} placeholder="e.g. O+" /></div>
                        <div className="hb-field"><label>ABO Verification</label><select value={emgBasics.aboVerificationState} onChange={(e) => setEmgBasics({ ...emgBasics, aboVerificationState: e.target.value })}><option value="LAB_VERIFIED">LAB_VERIFIED</option><option value="CLINICIAN_RECORDED">CLINICIAN_RECORDED</option><option value="SELF_REPORTED">SELF_REPORTED</option><option value="UNVERIFIED">UNVERIFIED</option></select></div>
                        <div className="hb-field"><label>Set Allergy Entry (optional)</label><input value={emgBasics.allergiesText} onChange={(e) => setEmgBasics({ ...emgBasics, allergiesText: e.target.value })} placeholder="e.g. Sulfa drugs (rash)" /></div>
                        <div className="hb-field"><label>Allergy Verification</label><select value={emgBasics.allergiesVerificationState} onChange={(e) => setEmgBasics({ ...emgBasics, allergiesVerificationState: e.target.value })}><option value="LAB_VERIFIED">LAB_VERIFIED</option><option value="CLINICIAN_RECORDED">CLINICIAN_RECORDED</option><option value="SELF_REPORTED">SELF_REPORTED</option><option value="UNVERIFIED">UNVERIFIED</option></select></div>
                      </div>
                      <div className="hb-composer-actions">
                        <button type="submit" className="hb-btn hb-btn-teal hb-btn-sm">Update Emergency Basics</button>
                      </div>
                    </form>
                  ) : (
                    <div className="hb-muted-sm" style={{ marginTop: 12 }}>
                      Emergency profile edits require Physician or Specialist permissions.
                    </div>
                  )}
                </section>

                <section className="hb-card">
                  <div className="hb-section-toolbar">
                    <div>
                      <h3><Scissors size={16} /> Surgical History ({(record.surgeries || []).length})</h3>
                      <p>Documented surgical procedures and verification levels.</p>
                    </div>
                    {canEditEmergency && (
                      <button
                        type="button"
                        className={`hb-btn ${openComposer === 'surgery' ? 'hb-btn-ghost' : 'hb-btn-teal'} hb-btn-sm`}
                        onClick={() => toggleComposer('surgery')}
                      >
                        {openComposer === 'surgery' ? <><X size={14} /> Close Form</> : <><Plus size={14} /> Record Surgical Event</>}
                      </button>
                    )}
                  </div>

                  {canEditEmergency && openComposer === 'surgery' && (
                    <form onSubmit={addSurgery} className="hb-composer-card">
                      <div className="hb-composer-title"><Scissors size={14} /> Record Surgical Event</div>
                      <div className="hb-form-row">
                        <div className="hb-field"><label>Code *</label><input value={surgForm.procedureCode} onChange={(e) => setSurgForm({ ...surgForm, procedureCode: e.target.value })} required /></div>
                        <div className="hb-field"><label>Surgery Title *</label><input value={surgForm.procedureTitle} onChange={(e) => setSurgForm({ ...surgForm, procedureTitle: e.target.value })} required /></div>
                        <div className="hb-field"><label>Date Performed *</label><input type="date" value={surgForm.performedDate} onChange={(e) => setSurgForm({ ...surgForm, performedDate: e.target.value })} required /></div>
                        <div className="hb-field"><label>Verification</label><select value={surgForm.verificationState} onChange={(e) => setSurgForm({ ...surgForm, verificationState: e.target.value })}><option value="CLINICIAN_RECORDED">CLINICIAN_RECORDED</option><option value="SELF_REPORTED">SELF_REPORTED</option><option value="LAB_VERIFIED">LAB_VERIFIED</option></select></div>
                      </div>
                      <div className="hb-composer-actions">
                        <button type="button" className="hb-btn hb-btn-ghost hb-btn-sm" onClick={() => setOpenComposer(null)}>Cancel</button>
                        <button type="submit" className="hb-btn hb-btn-teal hb-btn-sm">Save Surgical Event</button>
                      </div>
                    </form>
                  )}

                  {(record.surgeries || []).length === 0 ? (
                    <div className="hb-empty-inline">No surgical events recorded for this person.</div>
                  ) : (
                    <div className="hb-table-wrap">
                      <table className="hb-table">
                        <thead><tr><th>Ref</th><th>Procedure</th><th>Date Performed</th><th>Verification</th></tr></thead>
                        <tbody>
                          {(record.surgeries || []).map((s) => (
                            <tr key={s.surgery_ref}>
                              <td><code>{s.surgery_ref}</code></td>
                              <td><strong>{s.procedure_title}</strong></td>
                              <td>{String(s.performed_ts).slice(0, 10)}</td>
                              <td><span className="hb-pill hb-pill-teal">{s.verification_state}</span></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            )}
          </>
        )}
      </main>

      <RegisterPersonModal
        open={showRegister}
        dobMode={dobMode}
        regForm={regForm}
        regBusy={regBusy}
        regError={regError}
        onDobModeChange={setDobMode}
        onFormChange={setRegForm}
        onSubmit={registerPerson}
        onClose={() => setShowRegister(false)}
      />

      <DocumentPreviewModal
        doc={previewDoc}
        hospitalName={auth.hospital.name}
        categoryLabel={previewDoc ? DOC_CAT_LABEL[previewDoc.category_code] || previewDoc.category_code : ''}
        formatBytes={formatBytes}
        onClose={() => setPreviewDoc(null)}
      />
    </div>
  );
}
