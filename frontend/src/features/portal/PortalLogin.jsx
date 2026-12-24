import { useState } from 'react';
import { Building2, Eye, EyeOff, HeartPulse, LockKeyhole, Stethoscope, UserRound } from 'lucide-react';

const portals = [
  { id: 'patient', label: 'Patient', description: 'Manage your health records', icon: UserRound, username: 'asha.demo' },
  { id: 'doctor', label: 'Doctor', description: 'Access patient-authorized records', icon: Stethoscope, username: 'doctor.demo' },
  { id: 'hospital', label: 'Hospital', description: 'Manage institutional integration', icon: Building2, username: 'hospital.demo' },
];

export default function PortalLogin({ onLogin }) {
  const [role, setRole] = useState('patient');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const selected = portals.find((portal) => portal.id === role);
  return <main className="app-shell grid lg:grid-cols-[minmax(0,1fr)_minmax(480px,1fr)]">
    <section className="brand-panel relative hidden min-h-screen overflow-hidden p-10 text-white lg:flex lg:flex-col lg:justify-between xl:p-14">
      <div className="relative z-10 flex items-center gap-3"><div className="grid size-11 place-items-center rounded-xl border border-white/25 bg-white/10"><HeartPulse size={24}/></div><span className="text-xl font-semibold tracking-tight">Swasthya ID</span></div>
      <div className="relative z-10 max-w-xl py-12"><p className="mb-4 text-xs font-semibold uppercase tracking-[.18em] text-brand-200">Connected health</p><h1 className="text-4xl font-semibold leading-[1.12] tracking-tight xl:text-5xl">Your health story, in your hands.</h1><p className="mt-5 max-w-md text-base leading-7 text-white/85">A secure place to manage health information and coordinate patient-authorized sharing.</p></div>
      <p className="relative z-10 text-sm text-white/80">Your health information. Your permission. Your control.</p>
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-48 -right-40 size-[32rem] rounded-full border border-white/10"/>
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-36 -right-28 size-[26rem] rounded-full border border-white/15"/>
    </section>
    <section className="flex min-h-screen items-center justify-center bg-white px-5 py-10 sm:px-10">
      <div className="w-full max-w-[460px]">
        <div className="mb-8 flex items-center gap-2 lg:hidden"><div className="brand-mark"><HeartPulse size={21}/></div><span className="text-lg font-semibold">Swasthya ID</span></div>
        <p className="eyebrow">Swasthya ID portal</p>
        <h2 className="page-title mt-2">Welcome back</h2>
        <p className="muted-copy mt-2">Choose your portal to continue to your workspace.</p>
        <div className="mt-6 grid grid-cols-3 gap-2" role="group" aria-label="Choose portal">
          {portals.map(({ id, label, icon: Icon }) => <button key={id} type="button" aria-pressed={role === id} onClick={() => { setRole(id); setPasswordVisible(false); }} className={`flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border text-sm font-semibold ${role === id ? 'border-brand-800 bg-brand-50 text-brand-800' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}><Icon size={21}/>{label}</button>)}
        </div>
        <p className="muted-copy mt-2">{selected.description}</p>
        <div className="info-banner mt-5"><LockKeyhole size={17} className="mt-0.5 shrink-0"/><span><strong>Demo login.</strong> Authentication is not connected yet.</span></div>
        <form key={role} onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget); onLogin({ role, username: form.get('username'), password: form.get('password') }); }} className="mt-6 space-y-4">
          <label className="block text-sm font-semibold">{role === 'hospital' ? 'Hospital account' : role === 'doctor' ? 'Doctor username' : 'Email or username'}<input name="username" className="control mt-2" required defaultValue={selected.username} autoComplete="username"/></label>
          <label className="block text-sm font-semibold">Password<span className="relative mt-2 block"><input name="password" className="control pr-12" required type={passwordVisible ? 'text' : 'password'} defaultValue="demo-only" autoComplete="current-password"/><button type="button" onClick={() => setPasswordVisible(!passwordVisible)} aria-label={passwordVisible ? 'Hide password' : 'Show password'} className="absolute inset-y-0 right-2 px-2 text-slate-500">{passwordVisible ? <EyeOff size={18}/> : <Eye size={18}/>}</button></span></label>
          <button className="btn-primary min-h-12 w-full" type="submit">Continue as {role}</button>
        </form>
        <p className="mt-5 text-center text-xs leading-5 text-slate-500">Fictional prototype. Do not enter real patient information.</p>
      </div>
    </section>
  </main>;
}
