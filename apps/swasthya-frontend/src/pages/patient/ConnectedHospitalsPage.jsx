import React, { useCallback, useEffect, useState } from 'react';
import { Building2, CheckCircle2, Clock, Database, RefreshCw, ShieldAlert, XCircle } from 'lucide-react';
import { api, formatDateTime } from '../../services/api.js';

export function ConnectedHospitalsPage() {
  const [hospitals, setHospitals] = useState([]);
  const [linkRequests, setLinkRequests] = useState([]);
  const [otpInputs, setOtpInputs] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [h, reqs] = await Promise.all([
        api('/api/patients/me/hospitals?checkHealth=true'),
        api('/api/patients/me/link-requests'),
      ]);
      setHospitals(h);
      setLinkRequests(reqs);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function verifyRequest(id) {
    setError('');
    setNotice('');
    setBusyId(id);
    try {
      const otp = (otpInputs[id] || '').trim();
      const res = await api(`/api/patients/me/link-requests/${id}/verify`, {
        method: 'POST',
        body: JSON.stringify({ otp }),
      });
      setNotice(`${res.hospitalName} (${res.externalPatientId}) is now linked. Remember: identity linking does NOT automatically grant consent to share records.`);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function resendOtp(id) {
    setError('');
    setNotice('');
    setBusyId(id);
    try {
      await api(`/api/patients/me/link-requests/${id}/resend-otp`, { method: 'POST' });
      setNotice('New simulated verification OTP generated.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function rejectRequest(id) {
    setError('');
    setNotice('');
    setBusyId(id);
    try {
      await api(`/api/patients/me/link-requests/${id}/reject`, { method: 'POST' });
      setNotice('Linking request rejected. The hospital’s local registration remains intact and unlinked.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  const pendingLinks = linkRequests.filter((r) => r.status === 'PENDING_VERIFICATION');

  return (
    <div className="sw-stack">
      <div className="sw-between">
        <div>
          <h1 style={{ fontSize: 25 }}>Connected Hospitals & Identity Mappings</h1>
          <p className="sw-muted" style={{ margin: '4px 0 0' }}>
            Swasthya ID links your identity only after explicit verification — never by name, phone, or DOB matching alone.
            Linking identity and consenting to share medical records are <strong>separate</strong> actions.
          </p>
        </div>
        <button type="button" className="sw-btn sw-btn-ghost sw-btn-sm" onClick={load}>
          <RefreshCw size={14} /> Check Availability & Refresh
        </button>
      </div>

      {error && <div className="sw-alert sw-alert-danger">{error}</div>}
      {notice && <div className="sw-alert sw-alert-ok">{notice}</div>}

      {pendingLinks.length > 0 && (
        <div className="sw-stack" style={{ gap: 12 }}>
          <h2 style={{ fontSize: 18 }}>Pending Hospital Linking Confirmations ({pendingLinks.length})</h2>
          {pendingLinks.map((lr) => (
            <div key={lr.id} className="sw-card sw-stack" style={{ gap: 10, borderColor: '#d49428' }}>
              <div className="sw-between">
                <div>
                  <div className="sw-row" style={{ marginBottom: 4 }}>
                    <span className="sw-badge sw-badge-warn"><Clock size={12} /> PENDING_VERIFICATION</span>
                    <span className="sw-badge sw-badge-plum">Identity Link Only (No Share Consent)</span>
                  </div>
                  <h3 style={{ fontSize: 17 }}>{lr.hospitalName}</h3>
                  <div className="sw-muted">
                    Local Hospital ID: <code>{lr.externalPatientId}</code> · Initiated by: {lr.initiatedByStaff} · Expires: {formatDateTime(lr.expiresAt)}
                  </div>
                </div>
              </div>

              {lr.demoOtp ? (
                <div className="sw-demo-otp">
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 12.5, color: '#9a5b08' }}>
                      SIMULATED DEMO VERIFICATION OTP ({lr.destinationMasked})
                    </div>
                    <div className="sw-muted" style={{ fontSize: 11.5 }}>
                      Hackathon MVP only — no real SMS was sent. Hidden when NODE_ENV=production.
                    </div>
                  </div>
                  <span className="sw-otp-code">{lr.demoOtp.code}</span>
                </div>
              ) : (
                <div className="sw-alert sw-alert-info">
                  <ShieldAlert size={16} /> Verification code sent to {lr.destinationMasked}.
                </div>
              )}

              <div className="sw-row">
                <input
                  aria-label="6-digit linking verification code"
                  value={otpInputs[lr.id] || ''}
                  onChange={(e) => setOtpInputs({ ...otpInputs, [lr.id]: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                  placeholder="Enter 6-digit code"
                  maxLength={6}
                  style={{ maxWidth: 190, padding: '10px 12px', borderRadius: 9, border: '1px solid #e6e0ea', letterSpacing: '0.18em', fontWeight: 700 }}
                />
                <button
                  type="button"
                  className="sw-btn sw-btn-mint sw-btn-sm"
                  disabled={busyId === lr.id || (otpInputs[lr.id] || '').length !== 6}
                  onClick={() => verifyRequest(lr.id)}
                >
                  <CheckCircle2 size={14} /> Verify & Confirm Link
                </button>
                <button type="button" className="sw-btn sw-btn-ghost sw-btn-sm" disabled={busyId === lr.id} onClick={() => resendOtp(lr.id)}>
                  <RefreshCw size={13} /> Resend Code
                </button>
                <button type="button" className="sw-btn sw-btn-danger-outline sw-btn-sm" disabled={busyId === lr.id} onClick={() => rejectRequest(lr.id)}>
                  <XCircle size={14} /> Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="sw-grid-2">
        {hospitals.map((h) => (
          <div className="sw-card" key={h.code}>
            <div className="sw-between" style={{ marginBottom: 10 }}>
              <div className="sw-row">
                <Building2 size={20} color="#49265c" />
                <div>
                  <h2 style={{ fontSize: 17 }}>{h.name}</h2>
                  <div className="sw-muted">{h.city}</div>
                </div>
              </div>
              <div className="sw-row" style={{ gap: 6 }}>
                <span className={`sw-badge ${h.linkStatus === 'VERIFIED' ? 'sw-badge-mint' : h.linkStatus === 'PENDING_VERIFICATION' ? 'sw-badge-warn' : 'sw-badge-neutral'}`}>
                  {h.linkStatus === 'VERIFIED' ? <><CheckCircle2 size={12} /> Verified</> : h.linkStatus === 'PENDING_VERIFICATION' ? <><Clock size={12} /> Pending</> : 'Not Linked'}
                </span>
                <span className={`sw-badge ${h.availability === 'ONLINE' ? 'sw-badge-mint' : h.availability === 'UNAVAILABLE' ? 'sw-badge-danger' : 'sw-badge-neutral'}`}>
                  {h.availability}
                </span>
              </div>
            </div>
            <div style={{ fontSize: 13, color: '#625b6b' }}>
              <div><Database size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />Integration Mode: <code>{h.integrationMode}</code></div>
              <div style={{ marginTop: 6 }}>
                Local Patient ID: {h.localPatientId ? <code>{h.localPatientId}</code> : h.pendingExternalPatientId ? <><code>{h.pendingExternalPatientId}</code> (awaiting confirmation)</> : 'No mapping on file'}
              </div>
              {h.verifiedAt && <div className="sw-muted" style={{ marginTop: 4 }}>Verified: {formatDateTime(h.verifiedAt)}</div>}
              {h.availability === 'UNAVAILABLE' && (
                <div className="sw-alert sw-alert-warn" style={{ marginTop: 10 }}>
                  <ShieldAlert size={15} style={{ flexShrink: 0 }} />
                  <div>{h.availabilityMessage || 'Hospital is currently offline. Your identity mapping and consents are preserved.'}</div>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {linkRequests.length > 0 && (
        <div className="sw-card">
          <h3 style={{ fontSize: 15, marginBottom: 10 }}>Linking Request History</h3>
          <div className="sw-table-wrap">
            <table className="sw-table">
              <thead><tr><th>Hospital</th><th>Local ID</th><th>Status</th><th>Requested</th><th>Decided</th></tr></thead>
              <tbody>
                {linkRequests.map((lr) => (
                  <tr key={lr.id}>
                    <td>{lr.hospitalName}</td>
                    <td><code>{lr.externalPatientId}</code></td>
                    <td><span className={`sw-badge ${lr.status === 'VERIFIED' ? 'sw-badge-mint' : lr.status === 'PENDING_VERIFICATION' ? 'sw-badge-warn' : 'sw-badge-danger'}`}>{lr.status}</span></td>
                    <td>{formatDateTime(lr.createdAt)}</td>
                    <td>{formatDateTime(lr.decidedAt || lr.verifiedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
