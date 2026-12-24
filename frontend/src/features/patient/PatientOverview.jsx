import { ArrowRight, Bell, Building2, Copy, FileText, QrCode, ShieldCheck, Upload } from 'lucide-react';
import CareArtwork from '../portal/CareArtwork.jsx';
import { MetricCards, RecordActivityChart } from '../portal/DashboardCards.jsx';

export default function PatientOverview({ profile, records, uploads, sources, requests, onCopy, onDialog, onNavigate }) {
  return <>
    <div className="overview-hero-grid">
      <section className="care-hero">
        <CareArtwork/>
        <div className="care-hero-content"><span className="hero-tag"><ShieldCheck size={15}/> Your Swasthya ID</span>
          <h2>{profile.id}</h2><p>Your identifier for connecting health records.</p>
          <button className="hero-button" onClick={onCopy}><Copy size={16}/> Copy ID</button>
        </div>
      </section>
      <section className="surface next-action"><span className="panel-icon warning-icon"><Bell size={20}/></span>
        <p className="eyebrow">Your attention</p><h2 className="section-title">{requests.length ? requests.length + ' sharing request' + (requests.length === 1 ? '' : 's') : 'No pending requests'}</h2>
        <p className="muted-copy">Review who is requesting your records and what they want to see.</p>
        <button className="text-action" onClick={() => onNavigate('#sharing')}>Review sharing <ArrowRight size={16}/></button>
      </section>
    </div>
    <div className="section-heading"><div><p className="eyebrow">At a glance</p><h2 className="section-title">Your health workspace</h2></div></div>
    <MetricCards items={[
      { label: 'Health records', value: records.length, icon: FileText, tone: 'brand', onClick: () => onNavigate('#records') },
      { label: 'Connected hospitals', value: sources.length, icon: Building2, tone: 'teal', onClick: () => onNavigate('#records') },
      { label: 'Personal files', value: uploads.length, icon: Upload, tone: 'neutral', onClick: () => onNavigate('#records') },
      { label: 'Pending requests', value: requests.length, icon: Bell, tone: 'warning', onClick: () => onNavigate('#sharing') },
    ]}/>
    <div className="overview-detail-grid"><RecordActivityChart records={records}/>
      <section className="surface recent-panel"><div className="section-heading"><div><p className="eyebrow">Health records</p><h2 className="section-title">Recently added</h2></div></div>
        {records.slice(0, 3).map((record) => <button key={record.title} className="recent-record" onClick={() => onDialog({ type: 'record', record })}><span><strong>{record.title}</strong><small>{record.type} · {record.date}</small></span><ArrowRight size={16}/></button>)}
        {!records.length && <p className="muted-copy">No records available.</p>}
        <button className="text-action" onClick={() => onNavigate('#records')}>View all records <ArrowRight size={16}/></button>
      </section>
    </div>
    <section className="sharing-strip"><span className="panel-icon teal-icon"><QrCode size={20}/></span><div><h2 className="section-title">Share with a QR session</h2><p className="muted-copy">Explore patient-controlled sharing options.</p></div><div className="sharing-actions"><button className="btn-secondary" onClick={() => onDialog({ type: 'sessions' })}>Sessions</button><button className="btn-primary" onClick={() => onDialog({ type: 'qr' })}>Generate QR</button></div></section>
  </>;
}
