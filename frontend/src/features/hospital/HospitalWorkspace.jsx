import React, { useState } from 'react';
import CityCareLayout from '../../layouts/CityCareLayout.jsx';
import HospitalIcon from '../../components/hospital/HospitalIcon.jsx';
import PatientRegistrationForm from '../../components/hospital/PatientRegistrationForm.jsx';
import LocalCareNoteForm from '../../components/hospital/LocalCareNoteForm.jsx';
import { useHospitalSession } from '../../hooks/useHospitalSession.js';
import DemoSignIn from '../../components/hospital/DemoSignIn.jsx';
import PatientDocuments from '../../components/hospital/PatientDocuments.jsx';
import { useHospitalDemoSession } from '../../hooks/useHospitalDemoSession.js';
import { useHospitalDemoDocuments } from '../../hooks/useHospitalDemoDocuments.js';
import { canDemoAccess } from './hospitalDemoWorkflow.js';
import { cityCareApi } from '../city-care/cityCareApi.js';
import { addCityCareNote, cityCareDoctors, cityCareStaff, createCityCarePatient, findCityCarePatient, cityCarePatients } from '../city-care/cityCareFixtures.js';

const demoEnabled = import.meta.env?.VITE_HOSPITAL_DEMO_DATA === 'true';
const button = 'inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700';
const input = 'mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100';

function SectionTitle({ eyebrow, title, description, action }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-blue-700">{eyebrow}</p><h1 className="mt-2 text-3xl font-bold tracking-tight">{title}</h1>{description && <p className="mt-2 text-sm text-slate-600">{description}</p>}</div>{action}</div>;
}

function SignIn({ login, onSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try { await login(username.trim(), password); setPassword(''); onSuccess(); }
    catch (err) { setError(err.message || 'Sign in failed.'); }
    finally { setBusy(false); }
  }
  return <section className="mx-auto max-w-lg rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
    <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-700"><HospitalIcon name="lock" /></div>
    <h1 className="text-2xl font-bold">City Care staff sign in</h1><p className="mt-2 text-sm leading-6 text-slate-600">Sign in through the shared doctor session service. Hospital-specific authentication endpoints are still to be agreed.</p>
    <form className="mt-6 space-y-4" onSubmit={submit}>
      <label className="block text-sm font-semibold">Username<input className={input} value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required /></label>
      <label className="block text-sm font-semibold">Password<input className={input} type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required /></label>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <button className={button} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
  </section>;
}

function Notice({ children }) {
  return <p role="status" className="mb-5 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm leading-6 text-blue-950">{children}</p>;
}

function Overview({ navigate, patients }) {
  const arrivals = patients.slice(0, 3);
  return <>
    <SectionTitle eyebrow="City Care Hospital" title="Good morning, care team" description="Outpatient overview and patient flow for today." />
    {!demoEnabled && <Notice>Hospital-local API integration is pending. Patient and staff totals below are hidden until the City Care service is available. Enable the synthetic demo flag to preview its isolated fixtures.</Notice>}
    {demoEnabled && <Notice>Simulated demo session · City Care sample data only. No real authentication or live record exchange.</Notice>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {[
        ['Today’s appointments', demoEnabled ? '18' : '—', 'Across 3 outpatient clinics', 'grid'],
        ['Checked in', demoEnabled ? '08' : '—', 'Patients in the clinic queue', 'user'],
        ['Care team', demoEnabled ? cityCareDoctors.length + cityCareStaff.length : '—', 'Doctors and clinic staff', 'hospital'],
        ['Clinical notes', demoEnabled ? patients.length : '—', 'Local demo patient records', 'file'],
      ].map(([label, value, detail, icon]) => <article key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><p className="text-sm font-semibold text-slate-600">{label}</p><HospitalIcon name={icon} className="h-5 w-5 text-blue-700" /></div><p className="mt-3 text-3xl font-bold">{value}</p><p className="mt-1 text-xs text-slate-500">{detail}</p></article>)}
    </div>
    <div className="mt-7 grid gap-5 xl:grid-cols-[1.5fr_1fr]">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Clinic arrivals</h2><p className="mt-1 text-sm text-slate-500">City Care local patient queue</p></div><button onClick={() => navigate('patients')} className="text-sm font-semibold text-blue-700 hover:underline">Patient desk →</button></div>
        {demoEnabled ? <div className="mt-4 divide-y divide-slate-100">{arrivals.map((patient) => <button key={patient.localPatientId} onClick={() => navigate('patients', patient.localPatientId)} className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-blue-50/50"><span><span className="block text-sm font-semibold">{patient.name}</span><span className="mt-1 block text-xs text-slate-500">{patient.department} · {patient.localPatientId}</span></span><span className={`rounded-full px-3 py-1 text-xs font-semibold ${patient.visitStatus === 'In clinic' ? 'bg-blue-100 text-blue-800' : 'bg-slate-100 text-slate-700'}`}>{patient.visitStatus}</span></button>)}</div> : <p className="mt-5 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Connect the City Care patient-list endpoint to load today’s local queue.</p>}
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-lg font-bold">Clinic departments</h2><p className="mt-1 text-sm text-slate-500">City Care outpatient services</p><div className="mt-4 space-y-3">{['Cardiology', 'General Medicine', 'Orthopaedics'].map((department, index) => <div key={department} className="flex items-center justify-between rounded-xl bg-blue-50/70 px-4 py-3"><span className="text-sm font-semibold">{department}</span><span className="text-xs text-blue-800">{demoEnabled ? `${[6, 8, 4][index]} visits` : 'Local clinic'}</span></div>)}</div></section>
    </div>
  </>;
}

function Patients({ initialId, patients, onRegister, onSaveNote, can, documents }) {
  const [query, setQuery] = useState(initialId || '');
  const [selectedId, setSelectedId] = useState(initialId || '');
  const selected = demoEnabled ? findCityCarePatient(selectedId, patients) : null;
  const [message, setMessage] = useState('');
  const [registering, setRegistering] = useState(false);
  function search(event) {
    event.preventDefault();
    const id = query.trim().toUpperCase();
    if (!demoEnabled) { setSelectedId(''); setMessage(`City Care API placeholder: ${cityCareApi.routes.patients}. No live patient endpoint is configured.`); return; }
    const match = findCityCarePatient(id, patients);
    setSelectedId(match?.localPatientId || '');
    setMessage(match ? '' : 'No City Care synthetic patient matches that ID.');
  }
  return <>
    <SectionTitle eyebrow="City Care · Patient desk" title="Patient directory" description="Search City Care charts by local Patient ID or an optional Swasthya ID." />
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <form onSubmit={search} className="flex flex-col items-end gap-3 sm:flex-row"><label className="w-full text-sm font-semibold">Local Patient ID or Swasthya ID<input className={input} placeholder="CCA-1025 or SWASTHYA-0001" value={query} onChange={(event) => setQuery(event.target.value)} required /></label><button className={`${button} w-full sm:w-auto`}><HospitalIcon name="search" className="h-4 w-4" />Search local records</button></form>
      {message && <p role="status" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{message}</p>}
    </section>
    {demoEnabled && can('register') && <div className="mb-4"><button type="button" onClick={() => setRegistering(!registering)} className="text-sm font-semibold text-blue-700 hover:underline">{registering ? "Close registration" : "Register local patient"}</button></div>}
    {registering && <PatientRegistrationForm onCancel={() => setRegistering(false)} onRegister={(input) => { const patient = onRegister(input); setSelectedId(patient.localPatientId); setQuery(patient.localPatientId); setMessage(""); setRegistering(false); }} />}
    {demoEnabled && !selected && <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 px-5 py-4"><h2 className="font-bold">City Care patient list</h2></div><div className="overflow-x-auto"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-5 py-3">Patient</th><th className="px-5 py-3">Clinic</th><th className="px-5 py-3">Local visit no.</th><th className="px-5 py-3">Today</th><th className="px-5 py-3">Open</th></tr></thead><tbody className="divide-y divide-slate-100">{patients.map((patient) => <tr key={patient.localPatientId}><td className="px-5 py-3"><b>{patient.name}</b><span className="block text-xs text-slate-500">{patient.localPatientId} · {patient.swasthyaId || 'Swasthya ID not assigned'} · {patient.age} years</span></td><td className="px-5 py-3">{patient.department}</td><td className="px-5 py-3">{patient.localNumber || 'No visit'}</td><td className="px-5 py-3">{patient.visitStatus}</td><td className="px-5 py-3"><button onClick={() => setSelectedId(patient.localPatientId)} className="font-semibold text-blue-700 hover:underline">View</button></td></tr>)}</tbody></table></div></section>}
    {selected && <article className="mt-5 rounded-2xl border border-blue-200 bg-white p-6 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-blue-700">City Care local chart</p><h2 className="mt-2 text-2xl font-bold">{selected.name}</h2><p className="mt-1 text-sm text-slate-600">Local Patient ID {selected.localPatientId} · Swasthya ID {selected.swasthyaId || 'Not assigned'} · {selected.age} years · {selected.sex} · Local number {selected.localNumber}</p></div><button onClick={() => setSelectedId('')} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">Back to directory</button></div><div className="mt-5 grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-blue-50 p-4"><p className="text-xs text-blue-800">Clinic</p><p className="mt-1 font-semibold">{selected.department}</p></div><div className="rounded-xl bg-blue-50 p-4"><p className="text-xs text-blue-800">Visit status</p><p className="mt-1 font-semibold">{selected.visitStatus}</p></div><div className="rounded-xl bg-blue-50 p-4"><p className="text-xs text-blue-800">Last visit</p><p className="mt-1 font-semibold">{selected.lastVisit}</p></div></div>{can('clinical') && <><h3 className="mt-6 font-bold">Recent City Care notes</h3><div className="mt-3 space-y-3">{selected.localNotes.length === 0 && <p className="mt-3 text-sm text-slate-600">No local clinical notes yet.</p>}{selected.localNotes.map((note) => <div key={note.id || note.time} className="rounded-xl border border-slate-100 p-4"><div className="flex flex-wrap justify-between gap-2"><p className="font-semibold">{note.title}</p><p className="text-xs text-slate-500">{note.time}</p></div><p className="mt-2 text-sm leading-6 text-slate-600">{note.detail}</p></div>)}</div><LocalCareNoteForm key={selected.localPatientId} localPatientId={selected.localPatientId} onSave={onSaveNote} /></>}{demoEnabled && can('documents') && <PatientDocuments key={selected.localPatientId} localPatientId={selected.localPatientId} documents={documents.forPatient(selected.localPatientId)} onAdd={documents.add} onRemove={documents.remove} />}</article>}
  </>;
}

function ClinicalNotes({ patients }) {
  return <><SectionTitle eyebrow="City Care · Clinical workflow" title="Recent clinical notes" description="Fictional notes from the City Care local record system." />{!demoEnabled ? <Notice>Clinical record API placeholder: {cityCareApi.routes.patient}. No live records are connected.</Notice> : <div className="space-y-4">{patients.flatMap((patient) => patient.localNotes.map((note) => <article key={patient.localPatientId + (note.id || note.time)} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-2"><div><h2 className="font-bold">{note.title}</h2><p className="mt-1 text-sm text-slate-600">{patient.name} · {patient.localPatientId} · {patient.department}</p></div><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">{note.time}</span></div><p className="mt-4 border-l-2 border-blue-300 pl-3 text-sm leading-6 text-slate-700">{note.detail}</p></article>))}</div>}</>;
}

function Team() {
  return <><SectionTitle eyebrow="City Care · People" title="Care team directory" description="Doctors and staff assigned to City Care Hospital." />{!demoEnabled && <Notice>Directory API placeholders: {cityCareApi.routes.doctors} and {cityCareApi.routes.staff}.</Notice>}<div className="grid gap-6 lg:grid-cols-2"><section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-lg font-bold">Doctors</h2><div className="mt-4 space-y-3">{cityCareDoctors.map((doctor) => <div key={doctor.id} className="flex gap-3 rounded-xl bg-blue-50/70 p-4"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-700 text-sm font-bold text-white">{doctor.name.split(' ').slice(-1)[0][0]}</div><div><p className="font-semibold">{doctor.name}</p><p className="text-sm text-slate-600">{doctor.role} · {doctor.department}</p><p className="mt-1 text-xs text-slate-500">{doctor.hours}</p></div></div>)}</div></section><section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="text-lg font-bold">Hospital staff</h2><div className="mt-4 space-y-3">{cityCareStaff.map((staff) => <div key={staff.id} className="rounded-xl border border-slate-100 p-4"><p className="font-semibold">{staff.name}</p><p className="mt-1 text-sm text-slate-600">{staff.role}</p><p className="mt-1 text-xs text-blue-700">{staff.unit}</p></div>)}</div></section></div></>;
}

export default function HospitalWorkspace() {
  const session = useHospitalSession();
  const [page, setPage] = useState('dashboard');
  const [patientId, setPatientId] = useState('');
  const [patients, setPatients] = useState(cityCarePatients);
  const demo = useHospitalDemoSession();
  const documents = useHospitalDemoDocuments('city-care', patients);
  const can = (view) => !demoEnabled || canDemoAccess(demo.role, view);
  function saveNote(id, note) { setPatients((current) => addCityCareNote(current, id, note)); }
  function registerPatient(input) {
    const patient = createCityCarePatient(patients, input);
    setPatients((current) => [...current, patient]);
    return patient;
  }
  function navigate(next, id = '') {
    const view = next === 'dashboard' ? 'overview' : next === 'clinical' ? 'clinical' : next;
    if (demoEnabled && !can(view)) return;
    setPage(next); setPatientId(id);
  }
  function demoSignOut() { demo.signOut(); setPage('dashboard'); setPatientId(''); }
  async function logout() { try { await session.logout(); } catch (err) { console.error('City Care sign-out failed', err); } }
  return <CityCareLayout page={page} onNavigate={navigate} user={session.user} onLogout={demoEnabled ? demoSignOut : logout} demoMode={demoEnabled} demoRole={demo.role}>
    {session.error && <p role="status" className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{session.error}</p>}
    {demoEnabled && !demo.role ? <DemoSignIn hospitalName="City Care Hospital" onSignIn={(role) => { demo.signIn(role); setPage('dashboard'); }} />
      : session.loading ? <p role="status" className="py-16 text-center text-sm text-slate-600">Checking staff session…</p>
      : page === 'patients' ? <Patients key={patientId} initialId={patientId} patients={patients} onRegister={registerPatient} onSaveNote={saveNote} can={can} documents={documents} />
      : page === 'clinical' ? <ClinicalNotes patients={patients} />
      : page === 'team' ? <Team />
      : page === 'login' ? <SignIn login={session.login} onSuccess={() => setPage('dashboard')} />
      : <Overview navigate={navigate} patients={patients} />}
  </CityCareLayout>;
}
