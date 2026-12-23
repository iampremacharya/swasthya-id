import React, { useState } from 'react';
import HospitalLayout from '../../layouts/HospitalLayout.jsx';
import HospitalIcon from '../../components/hospital/HospitalIcon.jsx';
import { useHospitalSession } from '../../hooks/useHospitalSession.js';
import { usePatientSearch } from '../../hooks/usePatientSearch.js';
import { hospitalDemoEnabled } from '../../services/hospitalDemoData.js';

const primary = 'inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:cursor-not-allowed disabled:opacity-60';
const field = 'mt-2 w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100';

function Dashboard({ user, navigate }) {
  return <>
    <p className="text-xs font-bold uppercase tracking-widest text-teal-700">Clinical workspace</p>
    <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Hospital dashboard</h1>
    <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">Find a synthetic patient and prepare for consent-based record sharing.</p>
    <section className="mt-8 overflow-hidden rounded-3xl bg-teal-800 p-6 text-white shadow-sm sm:p-8">
      <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
        <div>
          <div className="mb-4 inline-flex rounded-xl bg-white/15 p-3"><HospitalIcon name="search" className="h-6 w-6" /></div>
          <h2 className="text-2xl font-bold">Find a patient</h2>
          <p className="mt-2 max-w-lg text-sm leading-6 text-teal-50">Search with a fictional Demo Health ID to locate a patient for the sharing workflow.</p>
        </div>
        <button type="button" onClick={() => navigate(user || hospitalDemoEnabled ? 'search' : 'login')} className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-teal-900 hover:bg-teal-50">
          {user || hospitalDemoEnabled ? 'Open patient search' : 'Sign in to search'} <HospitalIcon name="arrow" className="h-4 w-4" />
        </button>
      </div>
    </section>
    <section className="mt-8">
      <h2 className="text-xl font-bold tracking-tight">Workspace guide</h2>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {[
          ['user', 'Patient matching', 'Use a demo ID to find the minimal patient summary.'],
          ['shield', 'Patient consent', 'Record access requires a patient-approved scope and expiry.'],
          ['file', 'Protected records', 'Authorized histories and documents will be available in a later phase.'],
        ].map(([icon, title, description]) => <article key={title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 inline-flex rounded-xl bg-teal-50 p-2.5 text-teal-700"><HospitalIcon name={icon} /></div>
          <h3 className="font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
        </article>)}
      </div>
    </section>
    <p className="mt-8 text-xs leading-5 text-slate-500">Hackathon prototype · Synthetic data only · No connection to national Health ID systems</p>
  </>;
}

function DoctorLogin({ login, onSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError('');
    try { await login(username.trim(), password); setPassword(''); onSuccess(); }
    catch (err) { setError(err.message || 'Sign in failed.'); }
    finally { setBusy(false); }
  }
  return <section className="mx-auto max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
    <div className="inline-flex rounded-2xl bg-teal-50 p-3 text-teal-700"><HospitalIcon name="lock" className="h-6 w-6" /></div>
    <h1 className="mt-4 text-3xl font-bold tracking-tight">Doctor sign in</h1>
    <p className="mt-2 text-sm leading-6 text-slate-600">Use your assigned demo doctor account to access the hospital workspace.</p>
    <form onSubmit={submit} className="mt-6 space-y-5">
      <label className="block text-sm font-semibold">Username<input className={field} autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} /></label>
      <label className="block text-sm font-semibold">Password<input className={field} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
      <button disabled={busy} className={`${primary} w-full`}>{busy ? 'Signing in…' : 'Sign in'} <HospitalIcon name="arrow" className="h-4 w-4" /></button>
    </form>
  </section>;
}

function PatientSearch() {
  const [value, setValue] = useState('');
  const { result, error, loading, search } = usePatientSearch();
  return <>
    <p className="text-xs font-bold uppercase tracking-widest text-teal-700">Patient discovery</p>
    <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">Patient search</h1>
    <p className="mt-3 text-sm leading-6 text-slate-600">Find a minimal patient summary using a fictional Demo Health ID.</p>
    {hospitalDemoEnabled && <p className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Temporary demo fixtures are enabled. Try DEMO-NHI-0001 or DEMO-NHI-0002. Results are synthetic.</p>}
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <form onSubmit={(event) => { event.preventDefault(); search(value); }} className="flex flex-col items-start gap-4 sm:flex-row sm:items-end">
        <label className="block w-full flex-1 text-sm font-semibold">Demo Health ID<input className={field} placeholder="DEMO-NHI-0001" value={value} onChange={(e) => setValue(e.target.value)} required autoComplete="off" /></label>
        <button disabled={loading} className={`${primary} w-full sm:w-auto`}><HospitalIcon name="search" className="h-4 w-4" />{loading ? 'Searching…' : 'Search'}</button>
      </form>
      {error && <p role="alert" className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    </section>
    {result && <section aria-live="polite" className="mt-5 rounded-2xl border border-teal-200 bg-white p-6">
      <p className="text-xs font-bold uppercase tracking-widest text-teal-700">Patient match</p>
      <div className="mt-3 flex items-center gap-3"><div className="rounded-xl bg-teal-50 p-3 text-teal-700"><HospitalIcon name="user" /></div>
        <div><h2 className="text-lg font-bold">{result.displayName || result.name || 'Matched patient'}</h2><p className="text-sm text-slate-600">{result.demoId || result.patientDemoId}</p></div>
      </div>
      <p className="mt-4 text-sm text-slate-600">Medical records remain protected until the patient grants scoped consent.</p>
    </section>}
  </>;
}

export default function HospitalWorkspace() {
  const session = useHospitalSession();
  const [page, setPage] = useState('dashboard');
  const [notice, setNotice] = useState('');
  function navigate(next) {
    setNotice('');
    if (next === 'search' && !session.user && !hospitalDemoEnabled) setPage('login');
    else setPage(next);
  }
  async function logout() {
    try { await session.logout(); setPage('dashboard'); setNotice(''); }
    catch (err) { setNotice(err.message || 'Sign out failed.'); }
  }
  return <HospitalLayout page={page} onNavigate={navigate} user={session.user} onLogout={logout}>
    {notice && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-800">{notice}</p>}
    {session.error && <p role="status" className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{session.error}</p>}
    {session.loading ? <p role="status" className="text-sm text-slate-600">Checking session…</p>
      : page === 'login' && !session.user ? <DoctorLogin login={session.login} onSuccess={() => setPage('dashboard')} />
      : page === 'search' && (session.user || hospitalDemoEnabled) ? <PatientSearch />
      : <Dashboard user={session.user} navigate={navigate} />}
  </HospitalLayout>;
}
