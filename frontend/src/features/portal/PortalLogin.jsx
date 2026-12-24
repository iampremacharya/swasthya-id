import { useState } from 'react';
import { ArrowRight, Building2, Eye, EyeOff, LockKeyhole, Stethoscope, UserRound } from 'lucide-react';
import { Brand } from './WorkspaceLayout.jsx';
import CareArtwork from './CareArtwork.jsx';

const portals = [
  { id: 'patient', label: 'Patient', description: 'Manage your records and sharing permissions.', icon: UserRound, username: 'asha.demo' },
  { id: 'doctor', label: 'Doctor', description: 'Request patient-authorized access to records.', icon: Stethoscope, username: 'doctor.demo' },
  { id: 'hospital', label: 'Hospital', description: 'Coordinate institutional access requests.', icon: Building2, username: 'hospital.demo' },
];

export default function PortalLogin({ onLogin }) {
  const [role, setRole] = useState('patient');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const selected = portals.find((portal) => portal.id === role);
  return <main className="login-shell">
    <section className="login-brand">
      <Brand/>
      <div className="login-story"><span className="hero-tag">Connected care</span>
        <h1>Health records, shared with permission.</h1>
        <p>One workspace for patients and care providers to coordinate access to health information.</p>
      </div>
      <CareArtwork/>
      <p className="login-foot">Swasthya ID · Synthetic demonstration</p>
    </section>
    <section className="login-form-area"><div className="login-form">
      <div className="login-mobile-brand"><Brand/></div>
      <p className="eyebrow">Portal access</p><h2 className="page-title">Welcome back</h2>
      <p className="muted-copy">Choose the workspace you want to enter.</p>
      <div className="role-options" role="group" aria-label="Choose portal">
        {portals.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-pressed={role === id} onClick={() => { setRole(id); setPasswordVisible(false); }}><Icon size={22}/>{label}</button>)}
      </div>
      <p className="muted-copy">{selected.description}</p>
      <form key={role} onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget); onLogin({ role, username: form.get('username'), password: form.get('password') }); }} className="login-fields">
        <label>{role === 'hospital' ? 'Hospital account' : role === 'doctor' ? 'Doctor username' : 'Email or username'}<input name="username" className="control" required defaultValue={selected.username} autoComplete="username"/></label>
        <label>Password<span className="password-field"><input name="password" className="control" required type={passwordVisible ? 'text' : 'password'} defaultValue="demo-only" autoComplete="current-password"/><button type="button" onClick={() => setPasswordVisible(!passwordVisible)} aria-label={passwordVisible ? 'Hide password' : 'Show password'}>{passwordVisible ? <EyeOff size={18}/> : <Eye size={18}/>}</button></span></label>
        <button className="btn-primary" type="submit">Continue as {role} <ArrowRight size={17}/></button>
      </form>
      <div className="info-banner"><LockKeyhole size={17}/><span><strong>Demo login.</strong> Authentication is not connected. Do not enter real patient information.</span></div>
    </div></section>
  </main>;
}
