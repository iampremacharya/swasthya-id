import React, { useEffect, useState } from 'react';
import { Plus, RefreshCw, X } from 'lucide-react';
import { RecordList, SourceStatusBanner } from '../../components/RecordList.jsx';
import { CATEGORY_OPTIONS, SOURCE_META, api, formatDateTime } from '../../services/api.js';

export function HealthWalletPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ category: 'LAB_REPORT', display: '', value: '', unit: '', summary: '' });

  const load = async () => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams();
    if (sourceFilter) params.set('source', sourceFilter);
    if (categoryFilter) params.set('category', categoryFilter);
    try {
      const res = await api(`/api/patients/me/records?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [sourceFilter, categoryFilter]);

  async function addSelfRecord(e) {
    e.preventDefault();
    setError('');
    try {
      await api('/api/patients/me/records', { method: 'POST', body: JSON.stringify(form) });
      setForm({ category: 'LAB_REPORT', display: '', value: '', unit: '', summary: '' });
      setShowAdd(false);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="sw-stack">
      <div className="sw-between">
        <div>
          <h1 style={{ fontSize: 25 }}>My Health Records Wallet</h1>
          <p className="sw-muted" style={{ margin: '4px 0 0' }}>
            Live normalized view across Swasthya ID database and authenticated hospital FHIR adapters.
          </p>
        </div>
        <div className="sw-row">
          <button className="sw-btn sw-btn-ghost sw-btn-sm" onClick={load}><RefreshCw size={14} /> Refresh</button>
          <button className="sw-btn sw-btn-primary sw-btn-sm" onClick={() => setShowAdd((v) => !v)}>
            <Plus size={14} /> Add Self-Log Entry
          </button>
        </div>
      </div>

      {showAdd && (
        <form className="sw-card" onSubmit={addSelfRecord}>
          <h3 style={{ marginBottom: 12 }}>Add Record to Swasthya ID Wallet (swasthya_id DB)</h3>
          <div className="sw-grid-3">
            <div className="sw-field">
              <label>Category</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {CATEGORY_OPTIONS.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
              </select>
            </div>
            <div className="sw-field">
              <label>Title / Observation</label>
              <input value={form.display} onChange={(e) => setForm({ ...form, display: e.target.value })} placeholder="e.g. Home Heart Rate" required />
            </div>
            <div className="sw-field">
              <label>Value & Unit</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} placeholder="72" />
                <input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="bpm" style={{ width: 90 }} />
              </div>
            </div>
          </div>
          <div className="sw-field">
            <label>Notes / Summary</label>
            <input value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} />
          </div>
          <div className="sw-row">
            <button type="submit" className="sw-btn sw-btn-primary sw-btn-sm">Save to Wallet</button>
            <button type="button" className="sw-btn sw-btn-ghost sw-btn-sm" onClick={() => setShowAdd(false)}>Cancel</button>
          </div>
        </form>
      )}

      <div className="sw-card">
        <div className="sw-row">
          <div style={{ minWidth: 200 }}>
            <label className="sw-muted" htmlFor="wf-src" style={{ display: 'block', marginBottom: 4 }}>Source</label>
            <select id="wf-src" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #e6e0ea', width: '100%' }}>
              <option value="">All sources</option>
              {Object.entries(SOURCE_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
          </div>
          <div style={{ minWidth: 220 }}>
            <label className="sw-muted" htmlFor="wf-cat" style={{ display: 'block', marginBottom: 4 }}>Category</label>
            <select id="wf-cat" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #e6e0ea', width: '100%' }}>
              <option value="">All categories</option>
              {CATEGORY_OPTIONS.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
            </select>
          </div>
        </div>
      </div>

      {error && <div className="sw-alert sw-alert-danger">{error}</div>}
      {data && <SourceStatusBanner sourcesStatus={data.sourcesStatus} partialFailure={data.partialFailure} warnings={data.warnings} />}
      {loading ? <div className="sw-card">Fetching authorized records from independent sources...</div> : <RecordList records={data?.records || []} onSelect={setSelectedRecord} />}

      {selectedRecord && (
        <div className="sw-modal-backdrop" onClick={() => setSelectedRecord(null)}>
          <div className="sw-modal" onClick={(e) => e.stopPropagation()}>
            <div className="sw-between" style={{ marginBottom: 12 }}>
              <h2 style={{ fontSize: 19 }}>{selectedRecord.display}</h2>
              <button className="sw-btn sw-btn-ghost sw-btn-sm" onClick={() => setSelectedRecord(null)}><X size={16} /></button>
            </div>
            <div className="sw-stack" style={{ gap: 8, fontSize: 13.5 }}>
              <div><strong>Source Organization:</strong> {selectedRecord.sourceHospital?.name} (<code>{selectedRecord.sourceHospital?.code}</code>)</div>
              <div><strong>Original Local Record ID:</strong> <code>{selectedRecord.sourceRecordId}</code></div>
              <div><strong>FHIR Resource Type:</strong> {selectedRecord.resourceType}</div>
              <div><strong>Category:</strong> {selectedRecord.category}</div>
              <div><strong>Date:</strong> {formatDateTime(selectedRecord.effectiveDate)}</div>
              <div><strong>Result / Value:</strong> {selectedRecord.value ? `${selectedRecord.value} ${selectedRecord.unit || ''}` : '—'}</div>
              <div><strong>Performer:</strong> {selectedRecord.performer || '—'}</div>
              <div><strong>Summary:</strong> {selectedRecord.summary || '—'}</div>
              <div className="sw-alert sw-alert-info">Retrieved via <code>{selectedRecord.sourceSystem}</code>. Synthetic MVP demo record.</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
