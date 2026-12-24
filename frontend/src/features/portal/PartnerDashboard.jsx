import { useState } from 'react';
import { Activity, ArrowRight, CheckCircle2, ClipboardList, FileSearch, Search } from 'lucide-react';
import WorkspaceLayout from './WorkspaceLayout.jsx';
import ProviderOverview from './ProviderOverview.jsx';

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
  function navigate(next) { setTab(next); setMessage(''); window.scrollTo(0, 0); }
  function submitRequest(event) {
    event.preventDefault();
    if (!selected.length || !categories.length || !purpose.trim()) return;
    setRequests((items) => [{ id: Date.now(), sources: sources.filter((source) => selected.includes(source.id)).map((source) => source.name).join(', '), categories: categories.join(', '), duration, purpose }, ...items]);
    setTab('requests');
    setMessage('Demo request created locally. Patient OTP authorization requires the backend.');
  }
  return <WorkspaceLayout label={doctor ? 'Doctor workspace' : 'Hospital workspace'} profile={profiles[role].name} onSignOut={onSignOut}
    navigation={ [['overview', 'Overview', Activity], ['search', 'Find patient', FileSearch], ['requests', 'Access requests', ClipboardList]].map(([id, label, icon]) => ({ label, icon, active: tab === id, onClick: () => navigate(id) })) }>
    <header className="dashboard-header"><div><p className="eyebrow">{doctor ? 'Clinical workspace' : 'Institutional workspace'}</p>
      <h1 className="page-title mt-1">{tab === 'overview' ? (doctor ? 'Doctor dashboard' : 'Hospital dashboard') : tab === 'search' ? 'Find a patient' : 'Access requests'}</h1>
      <p className="muted-copy mt-2">{tab === 'overview' ? 'Manage patient-authorized access from your workspace.' : tab === 'search' ? 'Find a patient and define the scope of a request.' : 'Review requests created in this demo session.'}</p>
    </div></header>
    {tab === 'overview' && <ProviderOverview doctor={doctor} profile={profiles[role]} requests={requests} onNavigate={navigate}/>}
    {tab === 'search' && <section className="surface task-panel">
      <p className="eyebrow">Patient directory</p><h2 className="section-title">Search by Swasthya ID</h2>
      <form onSubmit={(event) => { event.preventDefault(); setSearched(true); }} className="search-form">
        <label className="min-w-0 flex-1 text-sm font-semibold">Swasthya ID<input required value={input} onChange={(event) => { setInput(event.target.value); setSearched(false); }} placeholder="Enter Swasthya ID" className="control mt-2"/></label>
        <button className="btn-primary"><Search size={17}/> Search</button>
      </form>
      <p className="muted-copy mt-2">Demo ID: {patient.id}</p>
      {searched && !matched && <p role="status" className="info-banner mt-4">No matching demo patient found.</p>}
      {matched && <form onSubmit={submitRequest} className="request-form">
        <div className="patient-match"><p className="eyebrow">Patient match</p><h3 className="section-title">{patient.name}</h3><p className="muted-copy">{patient.id} · Synthetic patient</p></div>
        <fieldset><legend>Hospital sources</legend><div className="choice-grid">{sources.map((source) => <label key={source.id} className="choice-card"><input type="checkbox" checked={selected.includes(source.id)} onChange={() => toggle(selected, source.id, setSelected)}/><span><strong>{source.name}</strong><small>{source.categories}</small></span></label>)}</div></fieldset>
        <fieldset><legend>Requested categories</legend><div className="category-choices">{['Consultations', 'Lab reports', 'Prescriptions', 'Imaging reports'].map((category) => <label key={category}><input type="checkbox" checked={categories.includes(category)} onChange={() => toggle(categories, category, setCategories)}/>{category}</label>)}</div></fieldset>
        <div className="form-grid"><label>Duration<select value={duration} onChange={(event) => setDuration(event.target.value)} className="control">{['1 hour', '24 hours', '7 days'].map((value) => <option key={value}>{value}</option>)}</select></label>
        <label>Purpose<input required value={purpose} onChange={(event) => setPurpose(event.target.value)} placeholder="Continuity of care" className="control"/></label></div>
        <button disabled={!selected.length || !categories.length || !purpose.trim()} className="btn-primary">Request patient authorization <ArrowRight size={17}/></button>
      </form>}
    </section>}
    {tab === 'requests' && <section className="surface task-panel"><p className="eyebrow">Request tracking</p><h2 className="section-title">Your requests</h2>
      {message && <p role="status" className="info-banner mt-4">{message}</p>}
      {requests.length ? requests.map((request) => <article key={request.id} className="request-summary"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">{patient.name}</h3><span className="status status-pending"><CheckCircle2 size={14}/> Awaiting consent</span></div>
        <p className="muted-copy mt-2">{request.sources} · {request.categories}</p><p className="muted-copy">{request.purpose} · {request.duration}</p>
      </article>) : <div className="empty-state"><ClipboardList size={25}/><p className="font-semibold">No requests yet</p><p className="muted-copy">Find a patient to prepare your first request.</p><button className="btn-secondary" onClick={() => navigate('search')}><Search size={16}/> Find patient</button></div>}
    </section>}
    <p className="demo-footnote">Synthetic demo. Search and requests are local previews. Backend authorization and hospital adapters are pending.</p>
  </WorkspaceLayout>;
}
