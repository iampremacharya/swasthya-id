import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, QrCode, ShieldCheck } from 'lucide-react';
import { CATEGORY_LABEL, CATEGORY_OPTIONS, DURATION_OPTIONS, SOURCE_META, api, formatDateTime, statusBadgeClass } from '../../services/api.js';

export function ShareQrPage() {
  const [hospitals, setHospitals] = useState([]);
  const [sources, setSources] = useState(['swasthya_id', 'hospital-a', 'hospital-b']);
  const [categories, setCategories] = useState(['DIAGNOSIS', 'LAB_REPORT', 'PRESCRIPTION']);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [purpose, setPurpose] = useState('Sharing selected medical history with my attending doctor');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);
  const [liveStatus, setLiveStatus] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api('/api/patients/me/hospitals')
      .then((list) => {
        setHospitals(list);
        const linked = list.filter((h) => h.connected).map((h) => h.code);
        if (linked.length) setSources(linked);
      })
      .catch(() => {});
  }, []);

  // Poll session status after QR generation so patient sees immediately when doctor scans!
  useEffect(() => {
    if (!created?.sessionId) return;
    const timer = setInterval(() => {
      api(`/api/share-sessions/${created.sessionId}`)
        .then(setLiveStatus)
        .catch(() => {});
    }, 3000);
    return () => clearInterval(timer);
  }, [created?.sessionId]);

  const toggleItem = (list, setList, value) => {
    setList(list.includes(value) ? list.filter((i) => i !== value) : [...list, value]);
  };

  async function generateQr(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await api('/api/share-sessions/patient-qr', {
        method: 'POST',
        body: JSON.stringify({
          sources,
          categories,
          dateFrom: dateFrom || null,
          dateTo: dateTo || null,
          durationMinutes: Number(durationMinutes),
          purpose,
        }),
      });
      setCreated(data);
      setLiveStatus(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function copyUrl() {
    if (!created?.shareUrl) return;
    await navigator.clipboard.writeText(created.shareUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="sw-stack">
      <div>
        <span className="sw-badge sw-badge-plum" style={{ marginBottom: 6 }}>Flow A — Patient-Initiated</span>
        <h1 style={{ fontSize: 25 }}>Share My Records via Secure QR</h1>
        <p className="sw-muted" style={{ margin: '4px 0 0' }}>
          Choose exactly which hospitals, categories, dates, and duration to share. Scanning the QR alone never grants access —
          you will still verify an OTP and explicitly approve.
        </p>
      </div>

      {error && <div className="sw-alert sw-alert-danger">{error}</div>}

      {!created ? (
        <form className="sw-card sw-stack" onSubmit={generateQr}>
          <div>
            <h2 style={{ fontSize: 16, marginBottom: 8 }}>1. Select Record Sources</h2>
            <div className="sw-grid-3">
              {hospitals.map((h) => (
                <label key={h.code} className={`sw-check-card ${sources.includes(h.code) ? 'selected' : ''}`}>
                  <input
                    type="checkbox"
                    checked={sources.includes(h.code)}
                    onChange={() => toggleItem(sources, setSources, h.code)}
                  />
                  <div>
                    <div style={{ fontWeight: 600 }}>{h.name}</div>
                    <div className="sw-muted">{h.connected ? 'Verified mapping' : 'No mapping yet'}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div>
            <h2 style={{ fontSize: 16, marginBottom: 8 }}>2. Select Record Categories</h2>
            <div className="sw-grid-3">
              {CATEGORY_OPTIONS.map((c) => (
                <label key={c.code} className={`sw-check-card ${categories.includes(c.code) ? 'selected' : ''}`}>
                  <input
                    type="checkbox"
                    checked={categories.includes(c.code)}
                    onChange={() => toggleItem(categories, setCategories, c.code)}
                  />
                  <div>
                    <div style={{ fontWeight: 600 }}>{c.label}</div>
                    <div className="sw-muted">FHIR {c.fhir}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div className="sw-grid-3">
            <div className="sw-field" style={{ marginBottom: 0 }}>
              <label htmlFor="qr-from">Date From (optional)</label>
              <input id="qr-from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </div>
            <div className="sw-field" style={{ marginBottom: 0 }}>
              <label htmlFor="qr-to">Date To (optional)</label>
              <input id="qr-to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </div>
            <div className="sw-field" style={{ marginBottom: 0 }}>
              <label htmlFor="qr-dur">Approved Access Duration</label>
              <select id="qr-dur" value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))}>
                {DURATION_OPTIONS.map((d) => <option key={d.minutes} value={d.minutes}>{d.label}</option>)}
              </select>
            </div>
          </div>

          <div className="sw-field" style={{ marginBottom: 0 }}>
            <label htmlFor="qr-purpose">Sharing Note / Context</label>
            <input id="qr-purpose" value={purpose} onChange={(e) => setPurpose(e.target.value)} />
          </div>

          <div className="sw-alert sw-alert-info">
            <ShieldCheck size={18} style={{ flexShrink: 0 }} />
            <div>
              <strong>Scope Preview:</strong> Sharing <strong>{categories.length}</strong> category(ies) from{' '}
              <strong>{sources.map((s) => SOURCE_META[s]?.short || s).join(', ') || 'none'}</strong> for{' '}
              <strong>{DURATION_OPTIONS.find((d) => d.minutes === durationMinutes)?.label || `${durationMinutes} min`}</strong>{' '}
              after approval. The QR itself expires in 10 minutes and contains only an opaque token.
            </div>
          </div>

          <div>
            <button type="submit" className="sw-btn sw-btn-primary" disabled={busy || sources.length === 0 || categories.length === 0}>
              <QrCode size={16} /> {busy ? 'Generating Secure QR...' : 'Generate Secure Sharing QR'}
            </button>
          </div>
        </form>
      ) : (
        <div className="sw-card">
          <div className="sw-grid-2" style={{ alignItems: 'center' }}>
            <div style={{ textAlign: 'center' }}>
              <img
                src={created.qrDataUrl}
                alt="Opaque Swasthya ID sharing QR code"
                style={{ width: 260, height: 260, borderRadius: 12, border: '1px solid #e6e0ea', padding: 8, background: '#fff' }}
              />
              <div className="sw-muted" style={{ marginTop: 8 }}>
                QR expires: <strong>{formatDateTime(created.qrExpiresAt)}</strong>
              </div>
              <div className="sw-muted">
                Approved access window (after OTP + approval): <strong>{created.durationMinutes} minutes</strong>
              </div>
            </div>

            <div className="sw-stack" style={{ gap: 12 }}>
              <div className="sw-row">
                <span className={`sw-badge ${statusBadgeClass(liveStatus?.status || created.status)}`}>
                  Status: {liveStatus?.status || created.status}
                </span>
                <span className="sw-badge sw-badge-plum">Opaque Token Only</span>
              </div>

              <h2 style={{ fontSize: 20 }}>Show this QR to your doctor</h2>
              <p style={{ margin: 0, color: '#625b6b' }}>
                No patient name, Swasthya ID, or medical data is inside this QR code. Once your doctor scans it inside
                the Swasthya ID Provider Portal, a confirmation alert and OTP will appear in <strong>Requests & Sessions</strong>.
              </p>

              {liveStatus?.status === 'PENDING_CONSENT' && (
                <div className="sw-alert sw-alert-warn">
                  <div>
                    <strong>QR scanned by {liveStatus.provider?.name} ({liveStatus.provider?.hospitalName})!</strong>
                    <div style={{ marginTop: 6 }}>
                      <Link to="/patient/requests" className="sw-btn sw-btn-primary sw-btn-sm">
                        Enter OTP & Approve / Reject →
                      </Link>
                    </div>
                  </div>
                </div>
              )}

              <div style={{ fontSize: 12.5 }}>
                <div><strong>Selected Sources:</strong> {created.requestedSources.map((s) => SOURCE_META[s]?.short || s).join(', ')}</div>
                <div style={{ marginTop: 4 }}><strong>Categories:</strong> {created.requestedCategories.map((c) => CATEGORY_LABEL[c] || c).join(', ')}</div>
              </div>

              <div>
                <div className="sw-muted" style={{ marginBottom: 4 }}>Manual fallback link (for same-machine/LAN testing):</div>
                <div className="sw-row">
                  <input readOnly value={created.shareUrl} style={{ flex: 1, padding: '8px 10px', borderRadius: 8, border: '1px solid #e6e0ea', fontSize: 12 }} />
                  <button type="button" className="sw-btn sw-btn-ghost sw-btn-sm" onClick={copyUrl}>
                    <Copy size={14} /> {copied ? 'Copied!' : 'Copy'}
                  </button>
                </div>
              </div>

              <div className="sw-row">
                <Link to="/patient/requests" className="sw-btn sw-btn-primary sw-btn-sm">Go to Requests & Sessions</Link>
                <button type="button" className="sw-btn sw-btn-ghost sw-btn-sm" onClick={() => { setCreated(null); setLiveStatus(null); }}>
                  Generate Another QR
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
