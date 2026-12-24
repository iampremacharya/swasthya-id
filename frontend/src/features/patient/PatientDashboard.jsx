import { useEffect, useState } from 'react';
import { Activity, Bell, Check, FileText, HeartPulse, Home, Search, ShieldCheck, Stethoscope, Upload, X } from 'lucide-react';
import WorkspaceLayout from '../portal/WorkspaceLayout.jsx';
import Dialog from '../portal/Dialog.jsx';
import PatientOverview from './PatientOverview.jsx';

const navigation = [
  { label: 'Overview', icon: Home, href: '#overview' },
  { label: 'My health records', icon: HeartPulse, href: '#records' },
  { label: 'Sharing & consent', icon: ShieldCheck, href: '#sharing' },
  { label: 'Access history', icon: Activity, href: '#history' },
];

export default function PatientDashboard({ data, onSignOut }) {
  const [requests, setRequests] = useState(data.requests);
  const [decisions, setDecisions] = useState([]);
  const [dialog, setDialog] = useState(null);
  const [otp, setOtp] = useState('');
  const [filter, setFilter] = useState('All records');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [active, setActive] = useState('#overview');
  useEffect(() => {
    function updateView() {
      const hash = window.location.hash;
      setActive(navigation.some((item) => item.href === hash) ? hash : '#overview');
      window.scrollTo(0, 0);
    }
    updateView();
    window.addEventListener('hashchange', updateView);
    return () => window.removeEventListener('hashchange', updateView);
  }, []);
  function navigate(hash) {
    setActive(hash);
    window.location.hash = hash;
    window.scrollTo(0, 0);
  }
  const { profile, records, uploads, sources } = data;
  const categories = [...new Set(records.map((record) => record.type))];
  const visible = records.filter((record) => (filter === 'All records' || record.type === filter) && (record.title + ' ' + record.detail).toLowerCase().includes(query.toLowerCase()));
  function decide() {
    const { request, decision } = dialog;
    setRequests((items) => items.filter((item) => item.id !== request.id));
    setDecisions((items) => [{ hospital: request.hospital, decision, date: new Date().toLocaleString() }, ...items]);
    setNotice('Demo request ' + decision + ' locally. No backend consent was recorded.');
    setDialog(null);
  }
  async function copyId() {
    try { await navigator.clipboard.writeText(profile.id); setNotice('Swasthya ID copied.'); }
    catch { setNotice('Copy unavailable. Your ID is ' + profile.id + '.'); }
  }
  return <WorkspaceLayout label="Patient workspace" profile={profile.name} onSignOut={onSignOut} navigation={navigation.map((item) => ({ ...item, active: active === item.href, onClick: () => navigate(item.href) }))}>
    <header className="dashboard-header">
      <div><p className="eyebrow">{active === '#overview' ? new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) : 'Patient workspace'}</p>
        <h1 className="page-title mt-1">{active === '#overview' ? 'Welcome, ' + profile.name.split(' ')[0] : active === '#records' ? 'My health records' : active === '#sharing' ? 'Sharing & consent' : 'Access history'}</h1>
      </div>
      <button onClick={() => navigate('#sharing')} className="btn-secondary"><Bell size={17}/> Sharing requests</button>
    </header>
    <p className="muted-copy dashboard-description">Manage your health records and control who can access them.</p>
    {active === '#overview' && <PatientOverview profile={profile} records={records} uploads={uploads} sources={sources} requests={requests} onCopy={copyId} onDialog={setDialog} onNavigate={navigate}/>}
    {notice && active !== '#sharing' && <p role="status" className="info-banner mt-3">{notice}</p>}
    <section id="sharing" hidden={active !== '#sharing'} className="mt-6"><p className="eyebrow">Your permission</p><h2 className="section-title mt-1">Sharing requests</h2>
      {notice && <p role="status" className="info-banner mt-3">{notice}</p>}
      <div className="mt-3 space-y-3">{requests.length ? requests.map((request) => <article key={request.id} className="surface p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-center gap-3"><span className="rounded-xl bg-brand-50 p-2.5 text-brand-800"><Stethoscope size={20}/></span><div><h3 className="font-semibold">{request.hospital}</h3><p className="muted-copy">{request.doctor}</p></div></div><span className="status status-pending">Pending review</span></div>
        <dl className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-3">{[['Purpose', request.purpose], ['Requested records', request.scope], ['Access duration', request.expires]].map(([label, value]) => <div key={label}><dt className="text-xs font-medium text-slate-500">{label}</dt><dd className="mt-1 text-sm font-semibold">{value}</dd></div>)}</dl>
        <div className="mt-4 flex flex-wrap gap-2"><button className="btn-primary" onClick={() => { setOtp(''); setDialog({ type: 'decision', request, decision: 'approved' }); }}><Check size={16}/> Review & approve</button><button className="btn-danger" onClick={() => { setOtp(''); setDialog({ type: 'decision', request, decision: 'rejected' }); }}><X size={16}/> Decline</button></div>
      </article>) : <p className="surface p-5 muted-copy">No pending sharing requests.</p>}</div>
    </section>
    <section id="records" hidden={active !== '#records'} className="surface task-panel"><p className="eyebrow">Health information</p><h2 className="section-title mt-1">Browse records</h2>
      <div className="mt-3 flex flex-wrap gap-2"><label className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3"><Search size={17} className="text-slate-500"/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search records" aria-label="Search records" className="min-w-0 py-2.5 outline-none"/></label><select aria-label="Record category" value={filter} onChange={(event) => setFilter(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2">{['All records', ...categories].map((category) => <option key={category}>{category}</option>)}</select></div>
      <div className="record-results"><p role="status">{visible.length} of {records.length} records</p>{(query || filter !== 'All records') && <button className="text-brand-800 font-semibold underline underline-offset-4" onClick={() => { setQuery(''); setFilter('All records'); }}>Clear filters</button>}</div>
      <div className="surface mt-3 divide-y divide-slate-200">{visible.length ? visible.map((record) => <button key={record.title} onClick={() => setDialog({ type: 'record', record })} className="record-row flex w-full items-center gap-3 p-4 text-left"><span className="rounded-xl bg-teal-50 p-2.5 text-teal-800"><record.icon size={19}/></span><span className="min-w-0 flex-1"><span className="block font-semibold">{record.title}</span><span className="block text-sm text-slate-600">{record.detail}</span></span><span className="text-right text-xs text-slate-500">{record.type}<br/>{record.date}</span></button>) : <p className="muted-copy p-5">No records match your search.</p>}</div>
      <h3 className="mt-5 font-semibold">Patient uploaded</h3><p className="muted-copy">Personal files are not hospital verified.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">{uploads.map((item) => <article key={item.title} className="surface record-tile p-4"><FileText size={18} className="text-brand-700"/><p className="mt-2 font-semibold">{item.title}</p><p className="muted-copy">{item.detail}</p><span className="status mt-2 bg-slate-100 text-slate-700">Patient provided</span></article>)}</div>
      <button className="btn-secondary mt-3" onClick={() => setDialog({ type: 'upload' })}><Upload size={16}/> Add a personal report</button>
      <h3 className="mt-5 font-semibold">Connected hospitals</h3><div className="mt-3 grid gap-3 sm:grid-cols-2">{sources.map((source) => <article key={source.name} className="surface record-tile p-4"><p className="font-semibold">{source.name}</p><p className="muted-copy mt-1">{source.items}</p><p className="mt-2 text-xs text-slate-500">Demo availability · {source.count}</p></article>)}</div>
    </section>
    <section id="history" hidden={active !== '#history'} className="mt-6"><p className="eyebrow">Account activity</p><h2 className="section-title mt-1">Access history</h2><div className="surface mt-3 p-5">{decisions.length ? decisions.map((item, index) => <div key={index} className="border-b border-slate-100 py-2 text-sm"><strong>{item.hospital}</strong> · Demo {item.decision}<p className="text-xs text-slate-500">{item.date}</p></div>) : <p className="muted-copy">No demo decisions in this session.</p>}</div></section>
    {dialog && <Dialog title={dialog.type === 'decision' ? 'Confirm ' + dialog.decision : dialog.type === 'qr' ? 'Generate sharing QR' : dialog.type === 'sessions' ? 'Active sharing sessions' : dialog.type === 'record' ? dialog.record.title : 'Add a personal report'} onClose={() => setDialog(null)}>
      {dialog.type === 'decision' && <><p className="muted-copy mt-3">{dialog.request.hospital} · {dialog.request.scope} · {dialog.request.expires}</p><label className="mt-4 block text-sm font-semibold">Demo OTP<input className="control mt-2" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" placeholder="6-digit code"/></label><p className="muted-copy mt-2">Demo only. Enter any six digits. Real verification requires the backend.</p><button disabled={otp.length !== 6} onClick={decide} className="btn-primary mt-4">Confirm decision</button></>}
      {dialog.type === 'record' && <><p className="muted-copy mt-3">{dialog.record.type} · {dialog.record.date}</p><p className="mt-2 text-sm">{dialog.record.detail}</p><p className="muted-copy mt-3">Synthetic record preview.</p></>}
      {dialog.type === 'qr' && <p className="muted-copy mt-3">QR generation requires a connected sharing service. No sharing session has been created.</p>}
      {dialog.type === 'sessions' && <p className="muted-copy mt-3">No active sharing sessions are available in this demo.</p>}
      {dialog.type === 'upload' && <p className="muted-copy mt-3">Personal report uploads require the connected backend.</p>}
    </Dialog>}
  </WorkspaceLayout>;
}