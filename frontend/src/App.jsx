import React from 'react';
import HospitalIcon from './components/hospital/HospitalIcon.jsx';
import CityCareHospitalPage from './pages/hospital/HospitalPage.jsx';
import KoshiValleyHospitalPage from './pages/koshi-valley/KoshiValleyHospitalPage.jsx';

function HospitalChooser() {
  return <main className="min-h-screen bg-slate-50 px-5 py-12 text-slate-900 sm:py-20">
    <div className="mx-auto max-w-5xl">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-500">Swasthya ID · hospital systems</p>
      <h1 className="mt-3 text-4xl font-bold tracking-tight">Choose a hospital workspace</h1>
      <p className="mt-3 max-w-2xl leading-7 text-slate-600">Two independent fictional hospital systems. Each workspace has its own interface and local synthetic demo data.</p>
      <div className="mt-9 grid gap-5 md:grid-cols-2">
        <a href="/hospital-a" className="group rounded-[1.75rem] border border-blue-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:p-8">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-700 text-white"><HospitalIcon name="hospital" /></div><p className="mt-6 text-xs font-bold uppercase tracking-widest text-blue-700">Hospital A · Blue</p><h2 className="mt-2 text-2xl font-bold">City Care Hospital</h2><p className="mt-3 text-sm leading-6 text-slate-600">Professional sidebar, outpatient patient desk, clinic notes, and care team directory.</p><span className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-blue-700">Enter City Care <HospitalIcon name="arrow" className="h-4 w-4" /></span>
        </a>
        <a href="/hospital-b" className="group rounded-[1.75rem] border border-[#e6d5ba] bg-[#fffaf2] p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9a5632] sm:p-8">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#392e40] text-[#efc777]"><HospitalIcon name="hospital" /></div><p className="mt-6 text-xs font-bold uppercase tracking-widest text-[#935018]">Hospital B · Koshi Valley</p><h2 className="mt-2 font-serif text-2xl font-bold">Koshi Valley Medical Centre</h2><p className="mt-3 text-sm leading-6 text-[#6d6269]">A warm community clinic board, its own patient desk, visit notes, clinicians, and staff.</p><span className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-[#935018]">Enter Koshi Valley <HospitalIcon name="arrow" className="h-4 w-4" /></span>
        </a>
      </div>
      <p className="mt-8 text-xs leading-5 text-slate-500">UI prototype · Synthetic data only · Hospital APIs are placeholders pending team contract agreement.</p>
    </div>
  </main>;
}

export default function App() {
  const path = window.location.pathname.replace(/\/$/, '') || '/';
  if (path === '/hospital-a' || path === '/hospital') return <CityCareHospitalPage />;
  if (path === '/hospital-b') return <KoshiValleyHospitalPage />;
  return <HospitalChooser />;
}
