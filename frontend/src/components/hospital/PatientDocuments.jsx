import React, { useEffect, useState } from 'react';

function DocumentPreview({ document }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const previewUrl = URL.createObjectURL(document.file);
    setUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [document.file]);
  if (!url) return null;
  return document.type === 'application/pdf'
    ? <iframe title={`Preview of ${document.name}`} src={url} className="mt-3 h-96 w-full rounded-lg border border-slate-200" />
    : <img src={url} alt={`Preview of ${document.name}`} className="mt-3 max-h-96 max-w-full rounded-lg object-contain" />;
}

export default function PatientDocuments({ localPatientId, documents, onAdd, onRemove }) {
  const [selectedId, setSelectedId] = useState('');
  const [errors, setErrors] = useState([]);
  const selected = documents.find((document) => document.id === selectedId);
  function upload(event) {
    const files = Array.from(event.target.files || []);
    setErrors(onAdd(localPatientId, files));
    event.target.value = '';
  }
  return <section className="mt-6 rounded-xl border border-slate-200 bg-white p-4">
    <h3 className="font-semibold">Documents</h3>
    <p className="mt-1 text-xs text-slate-600">Simulated upload for {localPatientId}. Use synthetic files only. PDF, PNG or JPEG, up to 10 MB each. Files disappear on refresh.</p>
    <label className="mt-3 block text-sm font-semibold">Select documents
      <input type="file" multiple accept="application/pdf,image/png,image/jpeg" onChange={upload} className="mt-2 block w-full text-sm" />
    </label>
    {errors.length > 0 && <ul role="alert" className="mt-2 space-y-1 text-sm text-red-700">{errors.map((error, index) => <li key={index}>{error}</li>)}</ul>}
    {documents.length === 0 && <p className="mt-3 text-sm text-slate-600">No demo documents attached.</p>}
    <ul className="mt-3 space-y-2">{documents.map((document) => <li key={document.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-3">
      <span className="min-w-0 break-all text-sm">{document.name} · {document.type}</span>
      <span className="flex gap-3 text-sm font-semibold">
        <button type="button" onClick={() => setSelectedId(document.id)} className="text-blue-700 hover:underline">Preview</button>
        <button type="button" onClick={() => { if (selectedId === document.id) setSelectedId(''); onRemove(localPatientId, document.id); }} className="text-red-700 hover:underline">Remove</button>
      </span>
    </li>)}</ul>
    {selected && <DocumentPreview key={selected.id} document={selected} />}
  </section>;
}
