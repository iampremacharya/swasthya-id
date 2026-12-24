import React, { useEffect, useState } from 'react';
import { api, formatDateTime, statusBadgeClass } from '../../services/api.js';

export function PatientHistoryPage() {
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/patients/me/access-history')
      .then(setLogs)
      .catch((err) => setError(err.message));
  }, []);

  return (
    <div className="sw-stack">
      <div>
        <h1 style={{ fontSize: 25 }}>Access & Consent Audit History</h1>
        <p className="sw-muted" style={{ margin: '4px 0 0' }}>
          Complete trace of lookups, QR scans, OTP outcomes, approvals, rejections, revocations, allowed reads, and denied attempts.
        </p>
      </div>
      {error && <div className="sw-alert sw-alert-danger">{error}</div>}
      <div className="sw-card sw-table-wrap">
        <table className="sw-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Action</th>
              <th>Actor / Organization</th>
              <th>Decision</th>
              <th>Reason / Details</th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 ? (
              <tr><td colSpan={5} style={{ textAlign: 'center', padding: 24 }}>No audit events yet.</td></tr>
            ) : (
              logs.map((l) => (
                <tr key={l.id}>
                  <td>{formatDateTime(l.created_at)}</td>
                  <td><code>{l.action}</code></td>
                  <td>{l.provider_name ? `${l.provider_name} (${l.hospital_name || ''})` : l.actor_role}</td>
                  <td><span className={`sw-badge ${statusBadgeClass(l.decision)}`}>{l.decision}</span></td>
                  <td className="sw-muted">
                    {l.reason_code && <code>{l.reason_code}</code>}{' '}
                    {l.source_code && <span>source: {l.source_code}</span>}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
