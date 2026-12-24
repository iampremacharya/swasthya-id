import React, { useState } from 'react';

export default function PatientRegistrationForm({ onRegister, onCancel, variant = 'city' }) {
  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [swasthyaId, setSwasthyaId] = useState('');
  const [error, setError] = useState('');
  const accent = variant === 'city' ? 'bg-blue-700 hover:bg-blue-800' : 'bg-[#9a5632] hover:bg-[#81452a]';
  const field = 'mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:outline-2 focus:outline-offset-1';

  function submit(event) {
    event.preventDefault();
    setError('');
    try {
      onRegister({ name, age, swasthyaId });
    } catch (err) {
      setError(err.message);
    }
  }

  return <form onSubmit={submit} className="mb-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <h2 className="text-lg font-bold">Register a local patient</h2>
    <p className="mt-1 text-sm text-slate-600">A hospital Patient ID is assigned automatically. A Swasthya ID is optional. Demo registrations last until the page is refreshed.</p>
    <div className="mt-4 grid gap-4 sm:grid-cols-2">
      <label className="text-sm font-semibold">Patient name<input required className={field} value={name} onChange={(event) => setName(event.target.value)} /></label>
      <label className="text-sm font-semibold">Age<input required type="number" min="0" max="120" step="1" className={field} value={age} onChange={(event) => setAge(event.target.value)} /></label>
      <label className="text-sm font-semibold sm:col-span-2">Swasthya ID (optional)<input className={field} placeholder="SWASTHYA-0001" value={swasthyaId} onChange={(event) => setSwasthyaId(event.target.value)} /></label>
    </div>
    {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
    <div className="mt-4 flex gap-3">
      <button type="submit" className={`rounded-xl px-4 py-2.5 text-sm font-semibold text-white ${accent}`}>Register patient</button>
      <button type="button" onClick={onCancel} className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold">Cancel</button>
    </div>
  </form>;
}
