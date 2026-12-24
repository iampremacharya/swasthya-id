import { useState } from 'react';
import { Activity, Building2, CheckCircle2, ClipboardList, Clock, FileSearch, Search, ShieldCheck, Stethoscope } from 'lucide-react';
import WorkspaceLayout from './WorkspaceLayout.jsx';

export default function PartnerDashboard({ role, data, onSignOut }) {
  const doctor = role === 'doctor';
  const { sources, patient, profiles } = data;
  const [input, setInput] = useState('');
  const [searched, setSearched] = useState(false);
  const [selected, setSelected] = useState(['a']);
  const [categories, setCategories] = useState(['Consultations']);
  const [duration, setDuration] = useState('24 hours');
  const [purpose, setPurpose] = useState('');
  const [requests, setRequests] = useState([]);
  const [tab, setTab] = useState('overview');
  const [message, setMessage] = useState('');
  const matched = searched && input.trim().toUpperCase() === patient.id.toUpperCase();
  const toggle = (items, value, setter) => setter(items.includes(value) ? items.filter((item) => item !== value) : [...items, value]);
  function submitRequest(event) {
    event.preventDefault();
    if (!selected.length || !categories.length || !purpose.trim()) return;
    setRequests((items) => [{ id: Date.now(), sources: sources.filter((source) => selected.includes(source.id)).map((source) => source.name).join(', '), categories: categories.join(', '), duration, purpose }, ...items]);
    setMessage('Demo request created locally. Patient OTP authorization requires the backend.');
    setTab('requests');
  }
  return <WorkspaceLayout label={doctor ? 'Doctor workspace' : 'Hospital workspace'} profile={profiles[role].name} onSignOut={onSignOut}
    navigation={ [['overview', 'Overview', Activity], ['search', 'Find patient', FileSearch], ['requests', 'Access requests', ClipboardList]].map(([id, label, icon]) => ({ label, icon, active: tab === id, onClick: () => { setTab(id); setMessage(''); } })) }>
      <header className="flex flex-wrap items-center justify-between gap-3"><div><p className="m-0 text-sm font-semibold text-brand-700">{doctor ? 'Clinical workspace' : 'Provider workspace'}</p><h1 className="mb-0 mt-1 text-3xl font-bold">{doctor ? 'Doctor dashboard' : 'Hospital dashboard'}</h1></div><span className="rounded-full bg-brand-100 px-3 py-1.5 text-xs font-semibold text-brand-900">Demo session</span></header>
      <p className="info-banner mt-4"><ShieldCheck size={17} className="shrink-0"/>Synthetic preview. Search and requests are local until backend integration.</p>
      <section className="identity-card mt-6 p-6 sm:p-7"><div className="flex items-start justify-between gap-4"><div><p className="text-sm text-white/75">{profiles[role].name}</p><h2 className="mt-2 text-2xl font-semibold">{doctor ? 'Patient care workspace' : 'Provider access workspace'}</h2><p className="mt-2 max-w-xl text-sm leading-6 text-white/85">{doctor ? 'Find a patient and request the records needed for a consultation.' : 'Coordinate access to records held by connected hospitals.'}</p></div><div className="rounded-xl bg-white/15 p-3">{doctor ? <Stethoscope size={24}/> : <Building2 size={24}/>}</div></div><button onClick={() => setTab('search')} className="mt-5 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-brand-900"><Search size={16} className="mr-2 inline"/> Find a patient</button></section>
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        {[['Requests created', requests.length, ClipboardList], ['Awaiting consent', requests.length, Clock], ['Access granted', 0, ShieldCheck]].map(([label, value, Icon]) => <article key={label} className="rounded-2xl border border-brand-100 bg-white p-5"><div className="inline-flex rounded-xl bg-brand-50 p-2.5 text-brand-700"><Icon size={19}/></div><p className="mb-0 mt-3 text-2xl font-bold">{value}</p><p className="mb-0 mt-1 text-sm text-slate-500">{label}</p></article>)}
      </div>
      {tab === 'overview' && <section className="mt-7 rounded-2xl border border-brand-100 bg-white p-6"><h2 className="m-0 text-lg font-bold">Access workflow</h2><div className="mt-4 grid gap-3 md:grid-cols-3">{['Find the patient by Swasthya ID', 'Select hospitals, scope and duration', 'Wait for patient OTP consent'].map((step, index) => <div key={step} className="rounded-xl bg-[#f7f5f8] p-4 text-sm"><span className="font-bold text-brand-700">0{index + 1}</span><p className="mb-0 mt-2 font-medium">{step}</p></div>)}</div></section>}
      {tab === 'search' && <section className="mt-7 rounded-2xl border border-brand-100 bg-white p-5 sm:p-7"><h2 className="m-0 text-xl font-bold">Find a patient</h2><p className="text-sm text-slate-500">Search the demo directory using a Swasthya ID.</p><form onSubmit={(event) => { event.preventDefault(); setSearched(true); }} className="flex flex-col gap-3 sm:flex-row"><input required value={input} onChange={(event) => { setInput(event.target.value); setSearched(false); }} placeholder="Enter Swasthya ID" className="min-w-0 flex-1 rounded-xl border border-slate-300 px-4 py-3"/><button className="rounded-xl bg-brand-800 px-5 py-3 font-semibold text-white">Search</button></form>
        {searched && !matched && <p role="status" className="mt-4 rounded-xl bg-amber-50 p-4 text-sm text-amber-900">No matching demo patient found.</p>}
        {matched && <form onSubmit={submitRequest} className="mt-5 space-y-4"><div className="rounded-xl bg-brand-50 p-4"><p className="m-0 font-bold">{patient.name}</p><p className="mb-0 mt-1 text-sm text-brand-800">{patient.id} · Synthetic patient</p></div><fieldset><legend className="font-semibold">Hospital sources</legend><div className="mt-2 grid gap-2 sm:grid-cols-2">{sources.map((source) => <label key={source.id} className="flex gap-3 rounded-xl border border-slate-200 p-3 text-sm"><input type="checkbox" checked={selected.includes(source.id)} onChange={() => toggle(selected, source.id, setSelected)} className="accent-brand-700"/><span><strong>{source.name}</strong><br/><span className="text-slate-500">{source.categories}</span></span></label>)}</div></fieldset>
          <fieldset><legend className="font-semibold">Requested categories</legend><div className="mt-2 flex flex-wrap gap-3">{['Consultations', 'Lab reports', 'Prescriptions', 'Imaging reports'].map((category) => <label key={category} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={categories.includes(category)} onChange={() => toggle(categories, category, setCategories)} className="accent-brand-700"/>{category}</label>)}</div></fieldset>
          <label className="block text-sm font-semibold">Duration<select value={duration} onChange={(event) => setDuration(event.target.value)} className="mt-2 block w-full rounded-xl border border-slate-300 bg-white p-3">{['1 hour', '24 hours', '7 days'].map((value) => <option key={value}>{value}</option>)}</select></label>
          <label className="block text-sm font-semibold">Purpose<input required value={purpose} onChange={(event) => setPurpose(event.target.value)} placeholder="Continuity of care" className="mt-2 block w-full rounded-xl border border-slate-300 p-3 font-normal"/></label>
          <button disabled={!selected.length || !categories.length || !purpose.trim()} className="rounded-xl bg-brand-800 px-5 py-3 font-semibold text-white disabled:opacity-40">Request patient authorization</button></form>}
      </section>}
      {tab === 'requests' && <section className="mt-7 rounded-2xl border border-brand-100 bg-white p-6"><h2 className="m-0 text-xl font-bold">Access requests</h2>{message && <p role="status" className="rounded-xl bg-brand-50 p-3 text-sm text-brand-900">{message}</p>}{requests.length ? requests.map((request) => <article key={request.id} className="mt-3 rounded-xl border border-slate-200 p-4"><div className="flex items-center gap-2 font-bold"><CheckCircle2 size={17} className="text-brand-700"/> {patient.name}</div><p className="mb-0 mt-2 text-sm text-slate-600">{request.sources} · {request.categories}</p><p className="mb-0 mt-1 text-sm text-slate-600">{request.purpose} · {request.duration}</p><span className="mt-2 inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">Awaiting consent</span></article>) : <p className="text-sm text-slate-500">No requests yet. Find a patient to prepare one.</p>}</section>}
      <p className="mt-6 text-xs text-slate-500">Synthetic demo. Search and requests are local previews. Backend authorization and hospital adapters are pending.</p>
  </WorkspaceLayout>;
}
