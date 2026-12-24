import { useEffect, useState } from 'react';
import { Activity, Bell, Check, ClipboardList, Copy, FileText, HeartPulse, Home, QrCode, Search, ShieldCheck, Stethoscope, Upload, X } from 'lucide-react';
import WorkspaceLayout from '../portal/WorkspaceLayout.jsx';
import Dialog from '../portal/Dialog.jsx';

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
    function updateActiveSection() {
      const offset = window.innerWidth < 1024 ? 110 : 40;
      const sections = ['overview', 'sharing', 'records', 'history']
        .map((id) => document.getElementById(id)).filter(Boolean);
      let current = sections[0];
      for (const section of sections) {
        if (section.getBoundingClientRect().top <= offset) current = section;
      }
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2 && window.scrollY > 0) {
        current = sections.at(-1);
      }
      if (current) setActive('#' + current.id);
    }
    updateActiveSection();
    window.addEventListener('scroll', updateActiveSection, { passive: true });
    window.addEventListener('resize', updateActiveSection);
    return () => {
      window.removeEventListener('scroll', updateActiveSection);
      window.removeEventListener('resize', updateActiveSection);
    };
  }, []);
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
  return <WorkspaceLayout label="Patient workspace" profile={profile.name} onSignOut={onSignOut} navigation={navigation.map((item) => ({ ...item, active: active === item.href, onClick: () => setActive(item.href) }))}>
    <div id="overview" className="scroll-mt-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="muted-copy">{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p><h1 className="page-title mt-1">Welcome, {profile.name.split(' ')[0]}</h1></div>
        <div className="flex items-center gap-3"><a href="#sharing" aria-label="Review sharing requests" className="btn-secondary px-3"><Bell size={19}/></a><span className="grid size-10 place-items-center rounded-full bg-brand-50 text-sm font-semibold text-brand-800">{profile.initials}</span></div>
      </header>
      <div className="info-banner mt-5"><ShieldCheck size={17} className="shrink-0"/><span><strong>Demo preview.</strong> All identities and records are fictional. Changes stay in this browser session.</span></div>
      <div className="mt-5 grid gap-4 xl:grid-cols-[1.35fr_1fr]">
        <section className="identity-card p-6 sm:p-7"><div className="flex items-start justify-between gap-3"><div><p className="text-sm text-white/75">Your Swasthya ID</p><p className="mt-2 text-2xl font-semibold tracking-wide">{profile.id}</p></div><button onClick={copyId} aria-label="Copy Swasthya ID" className="rounded-lg border border-white/25 p-2.5 text-white hover:bg-white/10"><Copy size={18}/></button></div>
          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/20 pt-5"><span className="grid size-11 place-items-center rounded-full bg-white/15 font-semibold">{profile.initials}</span><div><p className="font-semibold">{profile.name}</p><p className="text-sm text-white/75">Patient account</p></div><span className="status status-success ml-auto"><ShieldCheck size={14}/> Demo profile</span></div>
        </section>
        <section className="surface p-6"><span className="status status-pending"><Bell size={14}/> Pending review</span><h2 className="section-title mt-3">{requests.length} sharing request{requests.length === 1 ? '' : 's'}</h2><p className="muted-copy mt-2">Review who is requesting access, what they need and for how long.</p><a href="#sharing" onClick={() => setActive('#sharing')} className="btn-secondary mt-4">Review requests</a></section>
      </div>
      <section className="surface mt-4 flex flex-wrap items-center justify-between gap-4 p-5"><div className="flex items-start gap-3"><span className="rounded-xl bg-brand-50 p-3 text-brand-800"><QrCode size={21}/></span><div><h2 className="text-base font-semibold">Patient-controlled sharing</h2><p className="muted-copy mt-1">Start a QR sharing session for a care team.</p></div></div><div className="flex flex-wrap gap-2"><button className="btn-primary" onClick={() => setDialog({ type: 'qr' })}>Generate sharing QR</button><button className="btn-secondary" onClick={() => setDialog({ type: 'sessions' })}>Manage active sessions</button></div></section>
    </div>
    <section id="sharing" className="mt-8 scroll-mt-5"><p className="eyebrow">Your permission</p><h2 className="section-title mt-1">Sharing requests</h2>
      {notice && <p role="status" className="info-banner mt-3">{notice}</p>}
      <div className="mt-3 space-y-3">{requests.length ? requests.map((request) => <article key={request.id} className="surface p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex items-center gap-3"><span className="rounded-xl bg-brand-50 p-2.5 text-brand-800"><Stethoscope size={20}/></span><div><h3 className="font-semibold">{request.hospital}</h3><p className="muted-copy">{request.doctor}</p></div></div><span className="status status-pending">Pending review</span></div>
        <dl className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-3">{[['Purpose', request.purpose], ['Requested records', request.scope], ['Access duration', request.expires]].map(([label, value]) => <div key={label}><dt className="text-xs font-medium text-slate-500">{label}</dt><dd className="mt-1 text-sm font-semibold">{value}</dd></div>)}</dl>
        <div className="mt-4 flex flex-wrap gap-2"><button className="btn-primary" onClick={() => { setOtp(''); setDialog({ type: 'decision', request, decision: 'approved' }); }}><Check size={16}/> Review & approve</button><button className="btn-danger" onClick={() => { setOtp(''); setDialog({ type: 'decision', request, decision: 'rejected' }); }}><X size={16}/> Decline</button></div>
      </article>) : <p className="surface p-5 muted-copy">No pending sharing requests.</p>}</div>
    </section>
    <section id="records" className="mt-8 scroll-mt-5"><p className="eyebrow">Health information</p><h2 className="section-title mt-1">My health records</h2>
      <div className="mt-3 flex flex-wrap gap-2"><label className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3"><Search size={17} className="text-slate-500"/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search records" aria-label="Search records" className="min-w-0 py-2.5 outline-none"/></label><select aria-label="Record category" value={filter} onChange={(event) => setFilter(event.target.value)} className="rounded-xl border border-slate-200 bg-white px-3 py-2">{['All records', ...categories].map((category) => <option key={category}>{category}</option>)}</select></div>
      <div className="surface mt-3 divide-y divide-slate-200">{visible.length ? visible.map((record) => <button key={record.title} onClick={() => setDialog({ type: 'record', record })} className="flex w-full items-center gap-3 p-4 text-left hover:bg-brand-50"><span className="rounded-xl bg-teal-50 p-2.5 text-teal-800"><record.icon size={19}/></span><span className="min-w-0 flex-1"><span className="block font-semibold">{record.title}</span><span className="block text-sm text-slate-600">{record.detail}</span></span><span className="text-right text-xs text-slate-500">{record.type}<br/>{record.date}</span></button>) : <p className="muted-copy p-5">No records match your search.</p>}</div>
      <h3 className="mt-5 font-semibold">Patient uploaded</h3><p className="muted-copy">Personal files are not hospital verified.</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">{uploads.map((item) => <article key={item.title} className="surface p-4"><FileText size={18} className="text-brand-700"/><p className="mt-2 font-semibold">{item.title}</p><p className="muted-copy">{item.detail}</p><span className="status mt-2 bg-slate-100 text-slate-700">Patient provided</span></article>)}</div>
      <button className="btn-secondary mt-3" onClick={() => setDialog({ type: 'upload' })}><Upload size={16}/> Add a personal report</button>
      <h3 className="mt-5 font-semibold">Connected hospitals</h3><div className="mt-3 grid gap-3 sm:grid-cols-2">{sources.map((source) => <article key={source.name} className="surface p-4"><p className="font-semibold">{source.name}</p><p className="muted-copy mt-1">{source.items}</p><p className="mt-2 text-xs text-slate-500">Demo availability · {source.count}</p></article>)}</div>
    </section>
    <section id="history" className="mt-8 scroll-mt-5"><p className="eyebrow">Account activity</p><h2 className="section-title mt-1">Access history</h2><div className="surface mt-3 p-5">{decisions.length ? decisions.map((item, index) => <div key={index} className="border-b border-slate-100 py-2 text-sm"><strong>{item.hospital}</strong> · Demo {item.decision}<p className="text-xs text-slate-500">{item.date}</p></div>) : <p className="muted-copy">No demo decisions in this session.</p>}</div></section>
    {dialog && <Dialog title={dialog.type === 'decision' ? 'Confirm ' + dialog.decision : dialog.type === 'qr' ? 'Generate sharing QR' : dialog.type === 'sessions' ? 'Active sharing sessions' : dialog.type === 'record' ? dialog.record.title : 'Add a personal report'} onClose={() => setDialog(null)}>
      {dialog.type === 'decision' && <><p className="muted-copy mt-3">{dialog.request.hospital} · {dialog.request.scope} · {dialog.request.expires}</p><label className="mt-4 block text-sm font-semibold">Demo OTP<input className="control mt-2" value={otp} onChange={(event) => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" placeholder="6-digit code"/></label><p className="muted-copy mt-2">Demo only. Enter any six digits. Real verification requires the backend.</p><button disabled={otp.length !== 6} onClick={decide} className="btn-primary mt-4">Confirm decision</button></>}
      {dialog.type === 'record' && <><p className="muted-copy mt-3">{dialog.record.type} · {dialog.record.date}</p><p className="mt-2 text-sm">{dialog.record.detail}</p><p className="muted-copy mt-3">Synthetic record preview.</p></>}
      {dialog.type === 'qr' && <p className="muted-copy mt-3">QR generation requires a connected sharing service. No sharing session has been created.</p>}
      {dialog.type === 'sessions' && <p className="muted-copy mt-3">No active sharing sessions are available in this demo.</p>}
      {dialog.type === 'upload' && <p className="muted-copy mt-3">Personal report uploads require the connected backend.</p>}
    </Dialog>}
  </WorkspaceLayout>;
}
