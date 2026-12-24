import React from 'react';
import HospitalIcon from '../components/hospital/HospitalIcon.jsx';
import { canDemoAccess, DEMO_ROLES } from '../features/hospital/hospitalDemoWorkflow.js';

const links = [
  { id: 'dashboard', label: 'Overview', icon: 'grid' },
  { id: 'patients', label: 'Patients', icon: 'user' },
  { id: 'clinical', label: 'Clinical notes', icon: 'file' },
  { id: 'team', label: 'Care team', icon: 'hospital' },
  { id: 'login', label: 'Doctor sign in', icon: 'lock' },
];

export default function HospitalLayout({ page, onNavigate, user, onLogout, demoMode, demoRole, children }) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="lg:flex lg:min-h-screen">
        <aside className="border-b border-slate-200 bg-white lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
          <div className="flex items-center gap-3 px-5 py-5 lg:px-6 lg:py-7">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-700 text-white shadow-sm">
              <HospitalIcon name="hospital" className="h-6 w-6" />
            </div>
            <div><div className="text-lg font-bold tracking-tight text-slate-900">City Care</div><div className="text-xs font-medium text-blue-700">Hospital management</div></div>
          </div>
          <nav aria-label="Hospital navigation" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:block lg:space-y-1 lg:px-4 lg:pt-6">
            <p className="mb-3 hidden px-3 text-xs font-semibold uppercase tracking-widest text-slate-400 lg:block">Workspace</p>
            {links.filter((link) => demoMode
              ? canDemoAccess(demoRole, link.id === 'dashboard' ? 'overview' : link.id)
              : !(user && link.id === 'login')).map((link) => (
              <button key={link.id} type="button" onClick={() => onNavigate(link.id)} aria-current={page === link.id ? 'page' : undefined}
                className={`flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-blue-600 lg:w-full ${page === link.id ? 'bg-blue-50 text-blue-800' : 'text-slate-600 hover:bg-slate-100'}`}>
                <HospitalIcon name={link.icon} />{link.label}
              </button>
            ))}
          </nav>
          <div className="mx-5 mt-12 hidden rounded-2xl border border-blue-100 bg-blue-50 p-4 lg:block">
            <HospitalIcon name="hospital" className="mb-2 h-5 w-5 text-blue-700" />
            <p className="text-sm font-semibold text-blue-950">Care team tools</p>
            <p className="mt-1 text-xs leading-5 text-blue-800">City Care local clinic workspace.</p>
          </div>
        </aside>
        <div className="min-w-0 flex-1">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4 sm:px-8 lg:px-10">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-600"><HospitalIcon name="hospital" className="h-4 w-4 text-blue-700" />City Care Hospital · Kathmandu</div>
            {demoMode && demoRole ? <div className="flex items-center gap-3"><span className="text-sm font-semibold">Demo · {DEMO_ROLES[demoRole].label}</span><button type="button" onClick={onLogout} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium">Sign out</button></div>
              : user ? <div className="flex items-center gap-3"><span className="text-sm font-semibold">{user.displayName || user.username || 'Doctor'}</span><button type="button" onClick={onLogout} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50"><HospitalIcon name="logout" className="h-4 w-4" />Sign out</button></div>
              : <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">Signed out</span>}
          </header>
          <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 lg:px-10 lg:py-10">{children}</main>
        </div>
      </div>
    </div>
  );
}
