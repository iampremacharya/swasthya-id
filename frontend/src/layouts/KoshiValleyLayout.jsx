import React from 'react';
import HospitalIcon from '../components/hospital/HospitalIcon.jsx';
import { canDemoAccess, DEMO_ROLES } from '../features/hospital/hospitalDemoWorkflow.js';

const links = [
  { id: 'overview', label: 'Pulse board', icon: 'grid' },
  { id: 'patients', label: 'Patient desk', icon: 'user' },
  { id: 'records', label: 'Visit notes', icon: 'file' },
  { id: 'team', label: 'People', icon: 'hospital' },
  { id: 'login', label: 'Staff sign in', icon: 'lock' },
];

export default function KoshiValleyLayout({ page, onNavigate, user, onLogout, demoMode, demoRole, children }) {
  return <div className="min-h-screen bg-[#f7f3ed] text-[#292433]">
    <header className="bg-[#292433] text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#e8aa3b] text-[#292433]"><HospitalIcon name="hospital" className="h-6 w-6" /></div>
          <div><p className="text-lg font-bold tracking-tight">Koshi Valley</p><p className="text-xs text-[#e8d9c3]">Community Medical Centre</p></div>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden rounded-full border border-white/20 px-3 py-1.5 text-xs text-[#e8d9c3] sm:inline">Independent clinic system</span>
          {demoMode && demoRole ? <><span className="font-medium">Demo · {DEMO_ROLES[demoRole].label}</span><button onClick={onLogout} type="button" className="rounded-lg bg-white/10 px-3 py-2 font-semibold">Sign out</button></>
            : user ? <><span className="font-medium">{user.displayName || user.username || 'Doctor'}</span><button onClick={onLogout} type="button" className="rounded-lg bg-white/10 px-3 py-2 font-semibold hover:bg-white/20">Sign out</button></> : <span className="rounded-full bg-white/10 px-3 py-1.5 text-xs">{demoMode ? 'Demo signed out' : 'Signed out'}</span>}
        </div>
      </div>
      <nav aria-label="Koshi Valley navigation" className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-5 pb-4 sm:px-8">
        {links.filter((link) => demoMode
          ? canDemoAccess(demoRole, link.id === 'records' ? 'clinical' : link.id)
          : !(user && link.id === 'login')).map((link) => <button key={link.id} type="button" aria-current={page === link.id ? 'page' : undefined} onClick={() => onNavigate(link.id)}
          className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3c875] ${page === link.id ? 'bg-[#f4dfba] text-[#422b31]' : 'text-white/75 hover:bg-white/10 hover:text-white'}`}>
          <HospitalIcon name={link.icon} className="h-4 w-4" />{link.label}
        </button>)}
      </nav>
    </header>
    <main className="mx-auto max-w-7xl px-5 py-7 sm:px-8 sm:py-9">{children}</main>
    <footer className="mx-auto max-w-7xl px-5 pb-8 text-xs text-[#716775] sm:px-8">Koshi Valley local demo · Fictional records for interface development</footer>
  </div>;
}
