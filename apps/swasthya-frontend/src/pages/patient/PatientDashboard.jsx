import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Building2, ClipboardCheck, FileHeart, QrCode, ShieldCheck, Siren } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.jsx';
import { api, formatDate, formatDateTime, statusBadgeClass } from '../../services/api.js';

export function PatientDashboard() {
  const { session } = useAuth();
  const [hospitals, setHospitals] = useState([]);
  const [requests, setRequests] = useState([]);
  const [linkRequests, setLinkRequests] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([
      api('/api/patients/me/hospitals'),
      api('/api/patients/me/share-requests'),
      api('/api/patients/me/notifications'),
      api('/api/patients/me/link-requests'),
    ])
      .then(([h, r, n, lr]) => {
        setHospitals(h);
        setRequests(r);
        setNotifications(n);
        setLinkRequests(lr);
      })
      .catch((err) => setError(err.message));
  }, []);

  const pending = requests.filter((r) => r.status === 'PENDING_CONSENT' || r.status === 'OTP_VERIFIED');
  const pendingLinks = linkRequests.filter((r) => r.status === 'PENDING_VERIFICATION');
  const active = requests.filter((r) => r.status === 'AUTHORIZED');
  const connectedCount = hospitals.filter((h) => h.connected).length;
  const profile = session?.profile;

  return (
    <div className="sw-stack">
      <div className="sw-between">
        <div>
          <h1 style={{ fontSize: 26 }}>Welcome, {profile?.fullName?.split(' ')[0] || 'Patient'}</h1>
          <p className="sw-muted" style={{ margin: '4px 0 0' }}>
            Your independent Swasthya ID controls cross-hospital access.
          </p>
        </div>
        <div className="sw-row">
          <Link to="/patient/share" className="sw-btn sw-btn-primary">
            <QrCode size={16} /> Share My Records (QR)
          </Link>
          <Link to="/patient/wallet" className="sw-btn sw-btn-ghost">
            <FileHeart size={16} /> Open Wallet
          </Link>
          <Link to="/patient/emergency" className="sw-btn sw-btn-ghost">
            <Siren size={16} /> Emergency: {profile?.emergencyAccessEnabled ? 'ON' : 'OFF'}
          </Link>
        </div>
      </div>

      {error && <div className="sw-alert sw-alert-danger">{error}</div>}

      {pendingLinks.length > 0 && (
        <div className="sw-alert sw-alert-warn" role="alert">
          <Building2 size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ flex: 1 }}>
            <strong>{pendingLinks.length} pending hospital identity linking request(s).</strong>
            <div style={{ marginTop: 4 }}>Confirm or reject in Connected Hospitals. Identity linking does NOT automatically grant record-sharing consent.</div>
          </div>
          <Link to="/patient/hospitals" className="sw-btn sw-btn-primary sw-btn-sm">Review Link</Link>
        </div>
      )}

      {pending.length > 0 && (
        <div className="sw-alert sw-alert-warn" role="alert">
          <Bell size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ flex: 1 }}>
            <strong>{pending.length} pending sharing confirmation(s) awaiting your OTP & consent decision.</strong>
            <div style={{ marginTop: 4 }}>No doctor can view your records until you verify OTP and explicitly approve.</div>
          </div>
          <Link to="/patient/requests" className="sw-btn sw-btn-primary sw-btn-sm">Review Now</Link>
        </div>
      )}

      <div className="sw-grid-2">
        <div className="sw-id-card">
          <div className="sw-between" style={{ position: 'relative', zIndex: 1 }}>
            <div>
              <div style={{ fontSize: 11.5, letterSpacing: '0.08em', color: '#b5e9d9', fontWeight: 700 }}>
                SWASTHYA DIGITAL HEALTH IDENTITY
              </div>
              <div style={{ fontSize: 28, fontWeight: 800, marginTop: 8, fontFamily: 'ui-monospace, monospace' }}>
                {profile?.swasthyaId}
              </div>
            </div>
            <span className="sw-badge" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff' }}>
              <ShieldCheck size={13} /> Synthetic Demo
            </span>
          </div>
          <div style={{ marginTop: 20, position: 'relative', zIndex: 1 }}>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{profile?.fullName}</div>
            <div style={{ fontSize: 12.5, opacity: 0.85, marginTop: 4 }}>
              DOB: {formatDate(profile?.dateOfBirth)} · Blood Group: {profile?.bloodGroup || '—'} · {profile?.phone}
            </div>
          </div>
        </div>

        <div className="sw-grid-3" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          <div className="sw-card">
            <div className="sw-muted">Connected Sources</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#24132f', marginTop: 4 }}>{connectedCount}</div>
            <Link to="/patient/hospitals" className="sw-muted">View mappings →</Link>
          </div>
          <div className="sw-card">
            <div className="sw-muted">Pending Action</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#9a5b08', marginTop: 4 }}>{pending.length}</div>
            <Link to="/patient/requests" className="sw-muted">Review requests →</Link>
          </div>
          <div className="sw-card">
            <div className="sw-muted">Active Grants</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: '#136c58', marginTop: 4 }}>{active.length}</div>
            <Link to="/patient/requests" className="sw-muted">Manage / revoke →</Link>
          </div>
        </div>
      </div>

      <div className="sw-grid-2">
        <div className="sw-card">
          <div className="sw-between" style={{ marginBottom: 12 }}>
            <h2 style={{ fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Building2 size={17} /> Linked Independent Sources
            </h2>
          </div>
          <div className="sw-stack" style={{ gap: 10 }}>
            {hospitals.map((h) => (
              <div key={h.code} className="sw-between" style={{ padding: '10px 12px', border: '1px solid #e6e0ea', borderRadius: 10 }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{h.name}</div>
                  <div className="sw-muted">{h.city} · {h.connected ? <>Local ID: <code>{h.localPatientId}</code></> : 'No verified mapping'}</div>
                </div>
                <span className={`sw-badge ${h.connected ? 'sw-badge-mint' : 'sw-badge-neutral'}`}>
                  {h.connected ? 'Linked' : 'Not Linked'}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="sw-card">
          <div className="sw-between" style={{ marginBottom: 12 }}>
            <h2 style={{ fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
              <ClipboardCheck size={17} /> Recent Notifications
            </h2>
            <Link to="/patient/requests" className="sw-muted">All requests</Link>
          </div>
          {notifications.length === 0 ? (
            <div className="sw-muted">No notifications yet.</div>
          ) : (
            <div className="sw-stack" style={{ gap: 10 }}>
              {notifications.slice(0, 5).map((n) => (
                <div key={n.id} style={{ padding: '10px 12px', background: '#faf9fc', borderRadius: 10, border: '1px solid #e6e0ea' }}>
                  <div className="sw-between">
                    <strong style={{ fontSize: 13 }}>{n.title}</strong>
                    <span className={`sw-badge ${statusBadgeClass(n.type === 'CONSENT_REVOKED' ? 'REVOKED' : n.type === 'CONSENT_APPROVED' ? 'APPROVED' : 'PENDING_CONSENT')}`}>
                      {n.type}
                    </span>
                  </div>
                  <div className="sw-muted" style={{ marginTop: 3 }}>{n.message}</div>
                  <div className="sw-muted" style={{ fontSize: 11, marginTop: 4 }}>{formatDateTime(n.created_at)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
