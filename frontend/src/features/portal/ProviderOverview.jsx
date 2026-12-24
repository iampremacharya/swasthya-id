import { ArrowRight, ClipboardList, Clock, Search, ShieldCheck, Stethoscope, Building2 } from 'lucide-react';
import { MetricCards } from './DashboardCards.jsx';
import CareArtwork from './CareArtwork.jsx';

export default function ProviderOverview({ doctor, profile, requests, onNavigate }) {
  const RoleIcon = doctor ? Stethoscope : Building2;
  return <>
    <div className="overview-hero-grid">
      <section className="care-hero"><CareArtwork/><div className="care-hero-content">
        <span className="hero-tag"><RoleIcon size={15}/> {doctor ? 'Doctor workspace' : 'Hospital workspace'}</span>
        <h2>{profile.name}</h2><p>Find patients and request authorized access to records.</p>
        <button className="hero-button" onClick={() => onNavigate('search')}><Search size={16}/> Find a patient</button>
      </div></section>
      <section className="surface next-action"><span className="panel-icon"><ClipboardList size={20}/></span>
        <p className="eyebrow">Request tracking</p><h2 className="section-title">{requests.length ? requests.length + ' awaiting consent' : 'No requests yet'}</h2>
        <p className="muted-copy">Track the status of your patient access requests.</p>
        <button className="text-action" onClick={() => onNavigate('requests')}>View requests <ArrowRight size={16}/></button>
      </section>
    </div>
    <div className="section-heading"><div><p className="eyebrow">At a glance</p><h2 className="section-title">Access activity</h2></div></div>
    <MetricCards items={[
      { label: 'Requests created', value: requests.length, icon: ClipboardList, tone: 'brand', onClick: () => onNavigate('requests') },
      { label: 'Awaiting consent', value: requests.length, icon: Clock, tone: 'warning', onClick: () => onNavigate('requests') },
      { label: 'Access granted', value: 0, icon: ShieldCheck, tone: 'teal' },
    ]}/>
    <section className="surface workflow-panel"><p className="eyebrow">Patient authorization</p><h2 className="section-title">How access works</h2>
      <div className="workflow-grid">{['Find the patient by Swasthya ID', 'Select hospitals, scope and duration', 'Wait for patient OTP consent'].map((step, index) => <div key={step} className="workflow-step"><span>{index + 1}</span><p>{step}</p></div>)}</div>
      <button className="btn-primary mt-5" onClick={() => onNavigate('search')}><Search size={16}/> Open patient search</button>
    </section>
  </>;
}
