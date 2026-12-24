import React, { useState } from 'react';
import KoshiValleyLayout from '../../layouts/KoshiValleyLayout.jsx';
import HospitalIcon from '../../components/hospital/HospitalIcon.jsx';
import PatientRegistrationForm from '../../components/hospital/PatientRegistrationForm.jsx';
import LocalCareNoteForm from '../../components/hospital/LocalCareNoteForm.jsx';
import { useHospitalSession } from '../../hooks/useHospitalSession.js';
import DemoSignIn from '../../components/hospital/DemoSignIn.jsx';
import PatientDocuments from '../../components/hospital/PatientDocuments.jsx';
import { useHospitalDemoSession } from '../../hooks/useHospitalDemoSession.js';
import { useHospitalDemoDocuments } from '../../hooks/useHospitalDemoDocuments.js';
import { canDemoAccess } from '../hospital/hospitalDemoWorkflow.js';
import { addKoshiNote, createKoshiPatient, findKoshiPatient, koshiClinicians, koshiPatients, koshiStaff } from './koshiValleyFixtures.js';
import { koshiValleyApi } from './koshiValleyApi.js';

const demoEnabled = import.meta.env?.VITE_HOSPITAL_DEMO_DATA === 'true';
const demoNote = 'Simulated demo session · Fictional Koshi Valley local data. No real authentication or live record exchange.';

function Heading({ label, title, detail, action }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#935018]">{label}</p><h1 className="mt-2 font-serif text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>{detail && <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6d6269]">{detail}</p>}</div>{action}</div>;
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
  return <section className="mx-auto max-w-lg rounded-[1.75rem] bg-white p-7 shadow-[0_14px_50px_rgba(41,36,51,0.08)]">
    <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#935018]">Koshi Valley team access</p><h1 className="mt-3 font-serif text-3xl font-bold">Staff sign in</h1><p className="mt-3 text-sm leading-6 text-[#6d6269]">Uses the shared doctor session service. A hospital-specific sign-in endpoint has not yet been agreed.</p>
    <form onSubmit={submit} className="mt-6 space-y-4"><label className="block text-sm font-semibold">Username<input required autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} className="mt-2 w-full rounded-xl border border-[#d9d0c7] px-4 py-3 outline-none focus:border-[#9d5830] focus:ring-2 focus:ring-[#f2e3d2]" /></label><label className="block text-sm font-semibold">Password<input required type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border border-[#d9d0c7] px-4 py-3 outline-none focus:border-[#9d5830] focus:ring-2 focus:ring-[#f2e3d2]" /></label>{error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}<button disabled={busy} className="w-full rounded-xl bg-[#9a5632] px-4 py-3 text-sm font-bold text-white hover:bg-[#81452a]">{busy ? 'Signing in…' : 'Continue to team desk'}</button></form>
  </section>;
}

function Overview({ navigate, patients }) {
  return <>
    <Heading label="Koshi Valley · morning handover" title="A steady start to the day" detail="A local clinic board for arrivals, round assignments, and today’s follow-up." />
    <div className="grid gap-5 lg:grid-cols-[1.25fr_0.75fr]">
      <section className="overflow-hidden rounded-[1.75rem] bg-[#392e40] p-6 text-white sm:p-8"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.2em] text-[#edc47f]">Care board · today</p><h2 className="mt-3 max-w-xl font-serif text-3xl font-bold leading-tight">Care moves at the pace of the people in the room.</h2><p className="mt-3 max-w-lg text-sm leading-6 text-white/70">Clinic rounds and local follow-up notes in one hospital workspace.</p></div><div className="rounded-2xl bg-[#e7ac4a] p-3 text-[#392e40]"><HospitalIcon name="grid" className="h-6 w-6" /></div></div>
        <div className="mt-7 grid grid-cols-3 gap-3">{[['Patients', demoEnabled ? patients.length : '—'], ['Clinicians', demoEnabled ? koshiClinicians.length : '—'], ['Today’s rounds', demoEnabled ? '06' : '—']].map(([label, value]) => <div key={label} className="rounded-2xl bg-white/10 p-4"><p className="text-2xl font-bold">{value}</p><p className="mt-1 text-xs text-white/70">{label}</p></div>)}</div>
      </section>
      <section className="rounded-[1.75rem] bg-[#efdfc5] p-6 sm:p-7"><p className="text-xs font-bold uppercase tracking-[0.18em] text-[#824c32]">Independent local system</p><h2 className="mt-3 font-serif text-2xl font-bold text-[#392e40]">Koshi Valley, its own clinic record.</h2><p className="mt-3 text-sm leading-6 text-[#66585a]">{demoEnabled ? demoNote : 'Turn on synthetic demo data to preview local clinic activity. The Koshi Valley API contract remains a placeholder.'}</p><button onClick={() => navigate('patients')} className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#9a5632] px-4 py-3 text-sm font-bold text-white hover:bg-[#81452a]">Go to patient desk <HospitalIcon name="arrow" className="h-4 w-4" /></button></section>
    </div>
    <div className="mt-6 grid gap-5 xl:grid-cols-[1fr_1fr]">
      <section className="rounded-[1.5rem] bg-white p-5 shadow-[0_8px_32px_rgba(41,36,51,0.05)]"><div className="flex items-end justify-between"><div><p className="text-xs font-bold uppercase tracking-widest text-[#935018]">Front desk</p><h2 className="mt-1 font-serif text-xl font-bold">Today’s patient flow</h2></div><button onClick={() => navigate('patients')} className="text-sm font-bold text-[#935018] hover:underline">Patient desk →</button></div>{demoEnabled ? <div className="mt-4 space-y-2">{patients.map((patient) => <button key={patient.localPatientId} onClick={() => navigate('patients', patient.localPatientId)} className="flex w-full items-center justify-between rounded-xl border border-[#eee8e1] px-4 py-3 text-left hover:bg-[#fcf8f1]"><span><span className="block text-sm font-bold">{patient.name}</span><span className="mt-1 block text-xs text-[#716775]">{patient.careUnit} · {patient.arrivalWindow}</span></span><span className="rounded-full bg-[#f4ead9] px-3 py-1 text-xs font-bold text-[#824c32]">{patient.queueState}</span></button>)}</div> : <p className="mt-4 rounded-xl bg-[#f7f3ed] p-4 text-sm text-[#6d6269]">Patient feed placeholder: {koshiValleyApi.routes.patients}.</p>}</section>
      <section className="rounded-[1.5rem] bg-white p-5 shadow-[0_8px_32px_rgba(41,36,51,0.05)]"><p className="text-xs font-bold uppercase tracking-widest text-[#935018]">Round assignments</p><h2 className="mt-1 font-serif text-xl font-bold">Clinician board</h2><div className="mt-4 grid gap-2 sm:grid-cols-2">{demoEnabled ? koshiClinicians.map((doctor) => <div key={doctor.id} className="rounded-xl bg-[#f7f3ed] p-4"><p className="text-sm font-bold">{doctor.name}</p><p className="mt-1 text-xs text-[#6d6269]">{doctor.speciality}</p><p className="mt-2 text-xs font-semibold text-[#935018]">{doctor.roster}</p></div>) : <p className="text-sm text-[#6d6269]">Roster placeholder: {koshiValleyApi.routes.clinicians}.</p>}</div></section>
    </div>
  </>;
}

export function PatientDesk({ initialId, patients, onRegister, onSaveNote, can, documents }) {
  const [search, setSearch] = useState(initialId || '');
  const [activeId, setActiveId] = useState(initialId || '');
  const active = demoEnabled ? findKoshiPatient(activeId, patients) : null;
  const [message, setMessage] = useState('');
  const [registering, setRegistering] = useState(false);
  function submit(event) { event.preventDefault(); if (!demoEnabled) { setActiveId(''); setMessage(`Koshi Valley API placeholder: ${koshiValleyApi.routes.patients}. No live endpoint is connected.`); return; } const match = findKoshiPatient(search, patients); setActiveId(match?.localPatientId || ''); setMessage(match ? '' : 'No synthetic match in the Koshi Valley local register.'); }
  return <><Heading label="Koshi Valley · front desk" title="Patient desk" detail="Search the local register by Patient ID or an optional Swasthya ID." action={demoEnabled && can('register') && <button type="button" aria-expanded={registering} onClick={() => setRegistering(!registering)} className="inline-flex items-center justify-center rounded-xl bg-[#9a5632] px-4 py-3 text-sm font-bold text-white hover:bg-[#81452a] focus-visible:outline-2 focus-visible:outline-offset-2">{registering ? 'Close registration' : 'Add New Patient'}</button>} /><form onSubmit={submit} className="mb-5 flex flex-col items-end gap-3 rounded-2xl bg-white p-5 shadow-sm sm:flex-row"><label className="w-full text-sm font-semibold">Local Patient ID or Swasthya ID<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="KVM-2089 or SWASTHYA-0001" required className="mt-2 w-full rounded-xl border border-[#d9d0c7] px-4 py-3 outline-none focus:border-[#9a5632]" /></label><button className="w-full rounded-xl bg-[#9a5632] px-4 py-3 text-sm font-bold text-white hover:bg-[#81452a] sm:w-auto">Find local patient</button></form>{message && <p role="status" className="mb-4 rounded-xl bg-[#efdfc5] p-3 text-sm text-[#593d35]">{message}</p>}
    {registering && <PatientRegistrationForm variant="koshi" onCancel={() => setRegistering(false)} onRegister={(input) => { const patient = onRegister(input); setActiveId(patient.localPatientId); setSearch(patient.localPatientId); setMessage(""); setRegistering(false); }} />}
    {demoEnabled && !active && <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{patients.map((patient) => <button key={patient.localPatientId} onClick={() => setActiveId(patient.localPatientId)} className="rounded-2xl bg-white p-5 text-left shadow-sm ring-1 ring-[#e8e0d7] hover:ring-[#c78b54]"><div className="flex items-start justify-between"><div><p className="font-serif text-lg font-bold">{patient.name}</p><p className="mt-1 text-xs text-[#716775]">{patient.localPatientId} · {patient.swasthyaId || 'Swasthya ID not assigned'} · {patient.years} years</p></div><span className="rounded-full bg-[#f4ead9] px-3 py-1 text-xs font-bold text-[#824c32]">{patient.queueState}</span></div><div className="mt-4 border-t border-[#eee8e1] pt-3 text-sm"><p>{patient.careUnit}</p><p className="mt-1 text-xs text-[#716775]">Visit {patient.visitCode} · arrival {patient.arrivalWindow}</p></div></button>)}</div>}
    {active && <section className="rounded-[1.5rem] bg-white p-6 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-[#935018]">Koshi Valley local chart</p><h2 className="mt-2 font-serif text-2xl font-bold">{active.name}</h2><p className="mt-1 text-sm text-[#6d6269]">{active.localPatientId} · Swasthya ID {active.swasthyaId || 'Not assigned'} · {active.years} years · local visit {active.visitCode || 'None'}</p></div><button onClick={() => setActiveId('')} className="rounded-xl border border-[#d9d0c7] px-3 py-2 text-sm font-semibold">Back to patient list</button></div><div className="mt-5 grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-[#f7f3ed] p-4"><p className="text-xs uppercase text-[#716775]">Care unit</p><p className="mt-1 font-bold">{active.careUnit}</p></div><div className="rounded-xl bg-[#f7f3ed] p-4"><p className="text-xs uppercase text-[#716775]">Queue state</p><p className="mt-1 font-bold">{active.queueState}</p></div><div className="rounded-xl bg-[#f7f3ed] p-4"><p className="text-xs uppercase text-[#716775]">Clinician</p><p className="mt-1 font-bold">{active.clinician}</p></div></div>{can('clinical') && <><article className="mt-5 rounded-2xl border border-[#eee8e1] p-5"><p className="text-xs font-bold uppercase tracking-widest text-[#935018]">Koshi Valley encounter note</p><h3 className="mt-2 font-serif text-lg font-bold">{active.encounterNote?.heading || 'No visit notes yet'}</h3><p className="mt-2 text-sm leading-6 text-[#544a52]">{active.encounterNote?.summary || 'This local chart has no visits yet.'}</p><p className="mt-3 rounded-xl bg-[#f7f3ed] p-3 text-sm font-semibold">{active.encounterNote?.observations || 'No observations recorded'}</p><p className="mt-3 text-xs text-[#716775]">Local follow-up: {active.homePlan || 'No follow-up recorded'}</p></article>{(active.additionalNotes || []).map((note) => <article key={note.id} className="mt-3 rounded-2xl border border-[#eee8e1] p-5"><h3 className="font-serif text-lg font-bold">{note.heading}</h3><p className="mt-2 text-sm">{note.summary}</p></article>)}<LocalCareNoteForm key={active.localPatientId} localPatientId={active.localPatientId} onSave={onSaveNote} /></>}{demoEnabled && can('documents') && <PatientDocuments key={active.localPatientId} localPatientId={active.localPatientId} documents={documents.forPatient(active.localPatientId)} onAdd={documents.add} onRemove={documents.remove} />}</section>}
  </>;
}

function VisitNotes({ patients }) {
  const notes = patients.flatMap((patient) => [
    ...(patient.encounterNote ? [{ ...patient.encounterNote, id: patient.visitCode }] : []),
    ...(patient.additionalNotes || []),
  ].map((note) => ({ ...note, patient })));
  return <><Heading label="Koshi Valley · visit record" title="Local visit notes" detail="Encounter notes in the Koshi Valley system’s own field structure." />
    {!demoEnabled && <p role="status" className="mb-5 rounded-xl bg-[#efdfc5] p-4 text-sm">Records API placeholder: {koshiValleyApi.routes.patient}.</p>}
    {demoEnabled && <div className="space-y-4">{notes.map((note) => <article key={note.id} className="rounded-[1.5rem] bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-serif text-xl font-bold">{note.heading}</h2><p className="mt-1 text-sm text-[#6d6269]">{note.patient.name} · {note.patient.localPatientId}{note.patient.visitCode ? ` · ${note.patient.visitCode}` : ""}</p></div><span className="rounded-full bg-[#f4ead9] px-3 py-1 text-xs font-bold text-[#824c32]">{note.patient.careUnit}</span></div>
      <p className="mt-4 text-sm leading-6">{note.summary}</p>
      {note.observations && <p className="mt-3 text-xs">{note.observations}</p>}
    </article>)}</div>}
  </>;
}
function People() {
  return <><Heading label="Koshi Valley · team roster" title="People and rounds" detail="Hospital-local clinician and staff assignments." />{!demoEnabled && <p role="status" className="mb-5 rounded-xl bg-[#efdfc5] p-4 text-sm">Roster placeholders: {koshiValleyApi.routes.clinicians} and {koshiValleyApi.routes.staff}.</p>}<div className="grid gap-5 lg:grid-cols-2"><section className="rounded-[1.5rem] bg-white p-5 shadow-sm"><p className="text-xs font-bold uppercase tracking-widest text-[#935018]">Clinical team</p><div className="mt-4 space-y-2">{koshiClinicians.map((person) => <div key={person.id} className="flex items-center justify-between gap-3 rounded-xl bg-[#f7f3ed] p-4"><div><p className="text-sm font-bold">{person.name}</p><p className="mt-1 text-xs text-[#6d6269]">{person.speciality}</p></div><span className="text-xs font-semibold text-[#935018]">{person.roster}</span></div>)}</div></section><section className="rounded-[1.5rem] bg-white p-5 shadow-sm"><p className="text-xs font-bold uppercase tracking-widest text-[#935018]">Hospital staff</p><div className="mt-4 space-y-2">{koshiStaff.map((person) => <div key={person.id} className="rounded-xl border border-[#eee8e1] p-4"><p className="text-sm font-bold">{person.name}</p><p className="mt-1 text-sm text-[#6d6269]">{person.responsibility}</p><p className="mt-2 text-xs font-semibold text-[#935018]">{person.station}</p></div>)}</div></section></div></>;
}

export default function KoshiValleyHospital() {
  const session = useHospitalSession();
  const [page, setPage] = useState('overview');
  const [patientId, setPatientId] = useState('');
  const [patients, setPatients] = useState(koshiPatients);
  const demo = useHospitalDemoSession();
  const documents = useHospitalDemoDocuments('koshi-valley', patients);
  const can = (view) => !demoEnabled || canDemoAccess(demo.role, view);
  function saveNote(id, note) { setPatients((current) => addKoshiNote(current, id, note)); }
  function registerPatient(input) {
    const patient = createKoshiPatient(patients, input);
    setPatients((current) => [...current, patient]);
    return patient;
  }
  function navigate(next, id = '') {
    const view = next === 'records' ? 'clinical' : next;
    if (demoEnabled && !can(view)) return;
    setPage(next); setPatientId(id);
  }
  function demoSignOut() { demo.signOut(); setPage('overview'); setPatientId(''); }
  async function logout() { try { await session.logout(); } catch (err) { console.error('Koshi Valley sign-out failed', err); } }
  return <KoshiValleyLayout page={page} onNavigate={navigate} user={session.user} onLogout={demoEnabled ? demoSignOut : logout} demoMode={demoEnabled} demoRole={demo.role}>
    <div className="mb-5 rounded-2xl border border-[#e7d4b6] bg-[#fffaf2] px-4 py-3 text-xs leading-5 text-[#664f43]"><span className="font-bold">DEMO DATA · </span>{demoEnabled ? demoNote : 'Synthetic fixtures are available by setting VITE_HOSPITAL_DEMO_DATA=true.'} <span className="ml-1">API: placeholder only.</span></div>
    {session.error && <p role="status" className="mb-4 rounded-xl bg-[#efdfc5] p-3 text-sm text-[#593d35]">{session.error}</p>}
    {demoEnabled && !demo.role ? <DemoSignIn variant="koshi" hospitalName="Koshi Valley Medical Centre" onSignIn={(role) => { demo.signIn(role); setPage('overview'); }} />
      : session.loading ? <p role="status" className="py-16 text-center text-sm text-[#6d6269]">Checking staff session…</p>
      : page === 'patients' ? <PatientDesk key={patientId} initialId={patientId} patients={patients} onRegister={registerPatient} onSaveNote={saveNote} can={can} documents={documents} />
      : page === 'records' ? <VisitNotes patients={patients} />
      : page === 'team' ? <People />
      : page === 'login' ? <SignIn login={session.login} onSuccess={() => setPage('overview')} />
      : <Overview navigate={navigate} patients={patients} />}
  </KoshiValleyLayout>;
}
