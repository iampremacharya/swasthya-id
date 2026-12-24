import React from 'react';
import CityCareHospitalPage from './pages/hospital/HospitalPage.jsx';
import KoshiValleyHospitalPage from './pages/koshi-valley/KoshiValleyHospitalPage.jsx';

export default function App() {
  const path = window.location.pathname.replace(/\/$/, '') || '/';

  if (import.meta.env.MODE === 'koshi-valley') {
    if (path === '/' || path === '/hospital-b') return <KoshiValleyHospitalPage />;
  } else if (path === '/' || path === '/hospital-a' || path === '/hospital') {
    return <CityCareHospitalPage />;
  }

  return <main className="p-6 text-sm text-slate-700">Page not found.</main>;
}
