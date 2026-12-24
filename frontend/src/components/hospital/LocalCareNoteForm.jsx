import React, { useState } from 'react';

export default function LocalCareNoteForm({ localPatientId, onSave }) {
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const [error, setError] = useState('');
  function submit(event) {
    event.preventDefault();
    if (!title.trim() || !detail.trim()) { setError('Enter a note title and details.'); return; }
    onSave(localPatientId, { title: title.trim(), detail: detail.trim() });
    setTitle(''); setDetail(''); setError('');
  }
  return <form onSubmit={submit} className="mt-5 space-y-3 rounded-xl border border-slate-200 bg-white p-4">
    <h3 className="font-semibold">Add a local care note</h3>
    <p className="text-xs text-slate-600">This demo note is attached to {localPatientId}.</p>
    <label className="block text-sm font-semibold">Note title<input required value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
    <label className="block text-sm font-semibold">Details<textarea required rows="3" value={detail} onChange={(event) => setDetail(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <button type="submit" className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700">Save demo note</button>
  </form>;
}
