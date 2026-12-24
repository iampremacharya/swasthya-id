import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldAlert, ShieldOff, XCircle } from 'lucide-react';
import { CATEGORY_LABEL, SOURCE_META, api, formatDateTime, statusBadgeClass } from '../../services/api.js';

function RequestCard({ reqItem, onRefresh }) {
  const [otpInput, setOtpInput] = useState('');
  const [selectedSources, setSelectedSources] = useState(reqItem.requestedSources || []);
  const [selectedCategories, setSelectedCategories] = useState(reqItem.requestedCategories || []);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const runAction = async (fn, successMsg) => {
    setErr('');
    setMsg('');
    setBusy(true);
    try {
      await fn();
      setMsg(successMsg);
      await onRefresh();
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  const toggle = (list, setList, val) => {
    setList(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  };

  return (
    <div className="sw-card sw-stack" style={{ gap: 12 }}>
      <div className="sw-between">
        <div>
          <div className="sw-row" style={{ marginBottom: 6 }}>
            <span className={`sw-badge ${statusBadgeClass(reqItem.status)}`}>{reqItem.status}</span>
            <span className="sw-badge sw-badge-plum">
              {reqItem.initiationType === 'PATIENT_QR' ? 'Flow A: Patient QR' : 'Flow B: Doctor Request'}
            </span>
          </div>
          <h2 style={{ fontSize: 18 }}>
            {reqItem.provider
              ? `${reqItem.provider.name} — ${reqItem.provider.hospitalName}`
              : 'Waiting for doctor to scan QR code'}
          </h2>
          {reqItem.provider && (
            <div className="sw-muted">{reqItem.provider.specialty} · Code: {reqItem.provider.code}</div>
          )}
        </div>
        <div className="sw-muted" style={{ textAlign: 'right' }}>
          <div>Created: {formatDateTime(reqItem.createdAt)}</div>
          <div>Duration: {reqItem.requestedDurationMinutes} min</div>
        </div>
      </div>

      <div style={{ background: '#faf9fc', border: '1px solid #e6e0ea', borderRadius: 10, padding: 12, fontSize: 13 }}>
        <div><strong>Purpose:</strong> {reqItem.purpose}</div>
        <div style={{ marginTop: 4 }}>
          <strong>Sources:</strong> {(reqItem.requestedSources || []).map((s) => SOURCE_META[s]?.label || s).join(', ')}
        </div>
        <div style={{ marginTop: 4 }}>
          <strong>Categories:</strong> {(reqItem.requestedCategories || []).map((c) => CATEGORY_LABEL[c] || c).join(', ')}
        </div>
        {(reqItem.dateFrom || reqItem.dateTo) && (
          <div style={{ marginTop: 4 }}>
            <strong>Date Range:</strong> {reqItem.dateFrom ? String(reqItem.dateFrom).slice(0, 10) : 'Any'} → {reqItem.dateTo ? String(reqItem.dateTo).slice(0, 10) : 'Present'}
          </div>
        )}
        {reqItem.accessExpiresAt && (
          <div style={{ marginTop: 4 }}>
            <strong>Access Expires:</strong> {formatDateTime(reqItem.accessExpiresAt)}
          </div>
        )}
      </div>

      {err && <div className="sw-alert sw-alert-danger">{err}</div>}
      {msg && <div className="sw-alert sw-alert-ok">{msg}</div>}

      {reqItem.status === 'PENDING_CONSENT' && (
        <div className="sw-stack" style={{ gap: 10 }}>
          {reqItem.otp?.demoOtp ? (
            <div className="sw-demo-otp">
              <div>
                <div style={{ fontWeight: 700, fontSize: 12.5, color: '#9a5b08' }}>
                  DEMO ONLY — Simulated OTP Delivery ({reqItem.otp.destinationMasked})
                </div>
                <div className="sw-muted" style={{ fontSize: 11.5 }}>
                  No real SMS sent. Hidden automatically when NODE_ENV=production.
                </div>
              </div>
              <span className="sw-otp-code">{reqItem.otp.demoOtp.code}</span>
            </div>
          ) : (
            <div className="sw-alert sw-alert-info">
              <ShieldAlert size={16} /> OTP sent to {reqItem.otp?.destinationMasked || 'your registered verification channel'}.
            </div>
          )}

          <div className="sw-row">
            <input
              aria-label="6-digit OTP code"
              value={otpInput}
              onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Enter 6-digit OTP"
              maxLength={6}
              style={{ maxWidth: 190, padding: '10px 12px', borderRadius: 9, border: '1px solid #e6e0ea', letterSpacing: '0.18em', fontWeight: 700 }}
            />
            <button
              type="button"
              className="sw-btn sw-btn-primary sw-btn-sm"
              disabled={busy || otpInput.length !== 6}
              onClick={() =>
                runAction(
                  () => api(`/api/share-sessions/${reqItem.id}/verify-otp`, { method: 'POST', body: JSON.stringify({ otp: otpInput }) }),
                  'OTP verified! You may now explicitly approve or reject access.'
                )
              }
            >
              Verify OTP
            </button>
            <button
              type="button"
              className="sw-btn sw-btn-ghost sw-btn-sm"
              disabled={busy}
              onClick={() =>
                runAction(
                  () => api(`/api/share-sessions/${reqItem.id}/resend-otp`, { method: 'POST' }),
                  'New OTP generated.'
                )
              }
            >
              <RefreshCw size={13} /> Resend OTP
            </button>
            <button
              type="button"
              className="sw-btn sw-btn-danger-outline sw-btn-sm"
              disabled={busy}
              onClick={() =>
                runAction(
                  () => api(`/api/share-sessions/${reqItem.id}/reject`, { method: 'POST', body: JSON.stringify({ reason: 'Declined by patient' }) }),
                  'Request rejected. No access granted.'
                )
              }
            >
              <XCircle size={14} /> Reject
            </button>
          </div>
        </div>
      )}

      {reqItem.status === 'OTP_VERIFIED' && (
        <div className="sw-stack" style={{ gap: 10 }}>
          <div className="sw-alert sw-alert-ok">
            <CheckCircle2 size={16} /> OTP verified! Confirm the exact scope to grant (you may uncheck items to narrow access):
          </div>
          <div className="sw-grid-2">
            <div>
              <div className="sw-muted" style={{ fontWeight: 600, marginBottom: 6 }}>Approve Sources</div>
              <div className="sw-row">
                {(reqItem.requestedSources || []).map((s) => (
                  <label key={s} className={`sw-check-card ${selectedSources.includes(s) ? 'selected' : ''}`} style={{ padding: '7px 10px' }}>
                    <input type="checkbox" checked={selectedSources.includes(s)} onChange={() => toggle(selectedSources, setSelectedSources, s)} />
                    <span>{SOURCE_META[s]?.short || s}</span>
                  </label>
                ))}
              </div>
            </div>
            <div>
              <div className="sw-muted" style={{ fontWeight: 600, marginBottom: 6 }}>Approve Categories</div>
              <div className="sw-row">
                {(reqItem.requestedCategories || []).map((c) => (
                  <label key={c} className={`sw-check-card ${selectedCategories.includes(c) ? 'selected' : ''}`} style={{ padding: '7px 10px' }}>
                    <input type="checkbox" checked={selectedCategories.includes(c)} onChange={() => toggle(selectedCategories, setSelectedCategories, c)} />
                    <span>{CATEGORY_LABEL[c] || c}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
          <div className="sw-row">
            <button
              type="button"
              className="sw-btn sw-btn-mint"
              disabled={busy || selectedSources.length === 0 || selectedCategories.length === 0}
              onClick={() =>
                runAction(
                  () =>
                    api(`/api/share-sessions/${reqItem.id}/approve`, {
                      method: 'POST',
                      body: JSON.stringify({
                        approvedSources: selectedSources,
                        approvedCategories: selectedCategories,
                      }),
                    }),
                  'Consent approved! Provider can now retrieve only the approved scope until expiry or revocation.'
                )
              }
            >
              <CheckCircle2 size={15} /> Approve Sharing Request
            </button>
            <button
              type="button"
              className="sw-btn sw-btn-danger-outline"
              disabled={busy}
              onClick={() =>
                runAction(
                  () => api(`/api/share-sessions/${reqItem.id}/reject`, { method: 'POST', body: JSON.stringify({ reason: 'Declined after OTP verification' }) }),
                  'Request rejected.'
                )
              }
            >
              <XCircle size={15} /> Reject
            </button>
          </div>
        </div>
      )}

      {(reqItem.status === 'AUTHORIZED' || reqItem.status === 'PENDING_SCAN') && (
        <div className="sw-between" style={{ alignItems: 'center' }}>
          <div className="sw-muted">
            {reqItem.status === 'AUTHORIZED'
              ? `Approved: ${(reqItem.consent?.approvedSources || []).map((s) => SOURCE_META[s]?.short || s).join(', ')} · ${(reqItem.consent?.approvedCategories || []).length} categories`
              : `QR waiting to be scanned (expires ${formatDateTime(reqItem.qrExpiresAt)})`}
          </div>
          <button
            type="button"
            className="sw-btn sw-btn-danger sw-btn-sm"
            disabled={busy}
            onClick={() =>
              runAction(
                () => api(`/api/share-sessions/${reqItem.id}/revoke`, { method: 'POST', body: JSON.stringify({ reason: 'Revoked from Patient Portal' }) }),
                'Access revoked immediately. Subsequent provider reads will be blocked.'
              )
            }
          >
            <ShieldOff size={14} /> {reqItem.status === 'AUTHORIZED' ? 'Revoke Access' : 'Cancel QR'}
          </button>
        </div>
      )}
    </div>
  );
}

export function RequestsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const data = await api('/api/patients/me/share-requests');
      setItems(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 6000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <div className="sw-stack">
      <div className="sw-between">
        <div>
          <h1 style={{ fontSize: 25 }}>Access Requests & Active Sessions</h1>
          <p className="sw-muted" style={{ margin: '4px 0 0' }}>
            Both Patient-Initiated QR (Flow A) and Doctor-Initiated Requests (Flow B) converge here for OTP verification, explicit approval, and revocation.
          </p>
        </div>
        <button className="sw-btn sw-btn-ghost sw-btn-sm" onClick={load}><RefreshCw size={14} /> Refresh</button>
      </div>
      {error && <div className="sw-alert sw-alert-danger">{error}</div>}
      {loading ? (
        <div className="sw-card">Loading sharing sessions...</div>
      ) : items.length === 0 ? (
        <div className="sw-card sw-empty">No sharing requests or active sessions yet.</div>
      ) : (
        items.map((item) => <RequestCard key={item.id} reqItem={item} onRefresh={load} />)
      )}
    </div>
  );
}
