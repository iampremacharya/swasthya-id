import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2, ScanLine, Search, Siren } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.jsx';
import { SOURCE_META, api, formatDateTime, statusBadgeClass } from '../../services/api.js';

export function ProviderDashboard() {
  const { session } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/providers/sessions')
      .then(setSessions)
      .catch((err) => setError(err.message));
  }, []);

  const profile = session?.profile;
  const authorized = sessions.filter((s) => s.status === 'AUTHORIZED');
  const pending = sessions.filter((s) => s.status === 'PENDING_CONSENT' || s.status === 'OTP_VERIFIED');

  return (
    <div className="sw-stack">
      <div className="sw-between">
        <div>
          <span className="sw-badge sw-badge-mint" style={{ marginBottom: 6 }}>
            <Building2 size={12} /> {profile?.hospital?.name}
          </span>
          <h1 style={{ fontSize: 26 }}>{profile?.fullName}</h1>
          <p className="sw-muted" style={{ margin: '4px 0 0' }}>
            {profile?.specialty} · Provider Code: <code>{profile?.providerCode}</code>
          </p>
        </div>
        <div className="sw-row">
          <Link to="/provider/scan" className="sw-btn sw-btn-mint">
            <ScanLine size={16} /> Scan Patient QR (Flow A)
          </Link>
          <Link to="/provider/request" className="sw-btn sw-btn-primary">
            <Search size={16} /> Request Access (Flow B)
          </Link>
          <Link to="/provider/emergency" className="sw-btn sw-btn-danger-outline">
            <Siren size={16} /> Emergency Access
          </Link>
        </div>
      </div>

      {error && <div className="sw-alert sw-alert-danger">{error}</div>}

      <div className="sw-grid-3">
        <div className="sw-card">
          <div className="sw-muted">Active Authorized Sessions</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#136c58', marginTop: 4 }}>{authorized.length}</div>
        </div>
        <div className="sw-card">
          <div className="sw-muted">Awaiting Patient Approval</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#9a5b08', marginTop: 4 }}>{pending.length}</div>
        </div>
        <div className="sw-card">
          <div className="sw-muted">Total Sessions</div>
          <div style={{ fontSize: 30, fontWeight: 800, color: '#24132f', marginTop: 4 }}>{sessions.length}</div>
        </div>
      </div>

      <div className="sw-card">
        <h2 style={{ fontSize: 17, marginBottom: 12 }}>Recent Sharing Sessions</h2>
        {sessions.length === 0 ? (
          <div className="sw-empty">
            No sharing sessions yet. Scan a patient&apos;s QR code (Flow A) or submit a Swasthya ID access request (Flow B).
          </div>
        ) : (
          <div className="sw-table-wrap">
            <table className="sw-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Workflow</th>
                  <th>Requested Sources</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <strong>{s.patient?.displayName}</strong>
                      <div className="sw-muted"><code>{s.patient?.swasthyaId}</code></div>
                    </td>
                    <td>
                      <span className="sw-badge sw-badge-plum">
                        {s.initiationType === 'PATIENT_QR' ? 'Flow A: QR' : 'Flow B: Request'}
                      </span>
                    </td>
                    <td className="sw-muted">
                      {(s.requestedSources || []).map((code) => SOURCE_META[code]?.short || code).join(', ')}
                    </td>
                    <td><span className={`sw-badge ${statusBadgeClass(s.status)}`}>{s.status}</span></td>
                    <td className="sw-muted">{formatDateTime(s.createdAt)}</td>
                    <td>
                      <Link to={`/provider/sessions/${s.id}`} className="sw-btn sw-btn-ghost sw-btn-sm">
                        Open <ArrowRight size={13} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
