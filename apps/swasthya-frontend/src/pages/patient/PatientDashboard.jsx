import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, Building2, ClipboardCheck, FileHeart, QrCode, ShieldCheck, Siren } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { SOURCE_META, api, statusBadgeClass } from '../../services/api.js';

export function PatientDashboard() {
  const { session } = useAuth();
  const { t, locale, formatDate, formatDateTime, renderNotification } = useI18n();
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
  }, [locale]);

  const pending = requests.filter((r) => r.status === 'PENDING_CONSENT' || r.status === 'OTP_VERIFIED');
  const pendingLinks = linkRequests.filter((r) => r.status === 'PENDING_VERIFICATION');
  const active = requests.filter((r) => r.status === 'AUTHORIZED');
  const connectedCount = hospitals.filter((h) => h.connected).length;
  const profile = session?.profile;

  return (
    <div className="sw-stack">
      <div className="sw-page-header">
        <div>
          <h1>
            {t('patientDashboard.welcome', { name: profile?.fullName?.split(' ')[0] || t('patientDashboard.defaultName') })}
          </h1>
          <p className="sw-muted" style={{ margin: '4px 0 0' }}>
            {t('patientDashboard.subtitle')}
          </p>
        </div>
        <div className="sw-row">
          <Link to="/patient/share" className="sw-btn sw-btn-primary">
            <QrCode size={16} /> {t('patientDashboard.shareQrBtn')}
          </Link>
          <Link to="/patient/wallet" className="sw-btn sw-btn-ghost">
            <FileHeart size={16} /> {t('patientDashboard.openWalletBtn')}
          </Link>
          <Link to="/patient/emergency" className="sw-btn sw-btn-ghost">
            <Siren size={16} /> {t('patientDashboard.emergencyBtn', { state: profile?.emergencyAccessEnabled ? t('common.on') : t('common.off') })}
          </Link>
        </div>
      </div>

      {error && <div className="sw-alert sw-alert-danger">{error}</div>}

      {pendingLinks.length > 0 && (
        <div className="sw-alert sw-alert-warn" role="alert">
          <Building2 size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ flex: 1 }}>
            <strong>{t('patientDashboard.pendingLinksAlert', { count: pendingLinks.length })}</strong>
            <div style={{ marginTop: 4 }}>{t('patientDashboard.pendingLinksDesc')}</div>
          </div>
          <Link to="/patient/hospitals" className="sw-btn sw-btn-primary sw-btn-sm">{t('patientDashboard.reviewLinkBtn')}</Link>
        </div>
      )}

      {pending.length > 0 && (
        <div className="sw-alert sw-alert-warn" role="alert">
          <Bell size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ flex: 1 }}>
            <strong>{t('patientDashboard.pendingShareAlert', { count: pending.length })}</strong>
            <div style={{ marginTop: 4 }}>{t('patientDashboard.pendingShareDesc')}</div>
          </div>
          <Link to="/patient/requests" className="sw-btn sw-btn-primary sw-btn-sm">{t('patientDashboard.reviewNowBtn')}</Link>
        </div>
      )}

      <div className="sw-grid-2">
        <div className="sw-id-card">
          <div className="sw-between" style={{ position: 'relative', zIndex: 1 }}>
            <div>
              <div style={{ fontSize: 11.5, letterSpacing: '0.08em', color: '#b5e9d9', fontWeight: 700 }}>
                {t('patientDashboard.cardHeader')}
              </div>
              <div style={{ fontSize: 28, fontWeight: 800, marginTop: 8, fontFamily: 'ui-monospace, monospace' }}>
                {profile?.swasthyaId}
              </div>
            </div>
            <span className="sw-badge" style={{ background: 'rgba(255,255,255,0.16)', color: '#ffffff' }}>
              <ShieldCheck size={13} /> {t('patientDashboard.syntheticDemoBadge')}
            </span>
          </div>
          <div style={{ marginTop: 20, position: 'relative', zIndex: 1 }}>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{profile?.fullName}</div>
            <div style={{ fontSize: 12.5, opacity: 0.88, marginTop: 4 }}>
              {t('patientDashboard.dobLabel', { dob: formatDate(profile?.dateOfBirth) })} ·{' '}
              {t('patientDashboard.bloodGroupLabel', { bg: profile?.bloodGroup || t('common.notAvailableDash') })} · {profile?.phone}
            </div>
            <div style={{ fontSize: 12, color: '#b5e9d9', marginTop: 8 }}>
              {t('patientDashboard.statusSharingHint', { pending: pending.length, active: active.length })}
            </div>
          </div>
        </div>

        <div className="sw-grid-3">
          <div className="sw-stat-card">
            <div className="sw-muted">{t('patientDashboard.connectedSources')}</div>
            <div className="sw-stat-value" style={{ color: '#24132f' }}>{connectedCount}</div>
            <Link to="/patient/hospitals" className="sw-muted">{t('patientDashboard.viewMappings')}</Link>
          </div>
          <div className="sw-stat-card">
            <div className="sw-muted">{t('patientDashboard.pendingAction')}</div>
            <div className="sw-stat-value" style={{ color: '#9a5b08' }}>{pending.length}</div>
            <Link to="/patient/requests" className="sw-muted">{t('patientDashboard.reviewRequests')}</Link>
          </div>
          <div className="sw-stat-card">
            <div className="sw-muted">{t('patientDashboard.activeGrants')}</div>
            <div className="sw-stat-value" style={{ color: '#136c58' }}>{active.length}</div>
            <Link to="/patient/requests" className="sw-muted">{t('patientDashboard.manageRevoke')}</Link>
          </div>
        </div>
      </div>

      <div className="sw-grid-2">
        <div className="sw-card">
          <div className="sw-between" style={{ marginBottom: 12 }}>
            <div>
              <h2 style={{ fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Building2 size={17} /> {t('patientDashboard.linkedSourcesTitle')}
              </h2>
              <div className="sw-muted" style={{ marginTop: 2 }}>
                {t('patientDashboard.statusConnectedHint', { connected: connectedCount, total: hospitals.length })}
              </div>
            </div>
            <Link to="/patient/hospitals" className="sw-muted">{t('patientDashboard.openHospitalsLink')}</Link>
          </div>

          <div className="sw-stack" style={{ gap: 10 }}>
            {hospitals.map((h) => (
              <div
                key={h.code}
                className="sw-between"
                style={{ padding: '11px 13px', border: '1px solid #e4dde9', borderRadius: 10, background: '#faf9fc' }}
              >
                <div>
                  <div style={{ fontWeight: 600 }}>{SOURCE_META[h.code] ? t(`sources.${h.code}.label`) : h.name}</div>
                  <div className="sw-muted">
                    {h.city} ·{' '}
                    {h.connected ? (
                      <>{t('common.localId')} <code>{h.localPatientId}</code></>
                    ) : (
                      t('patientDashboard.noVerifiedMapping')
                    )}
                  </div>
                </div>
                <span className={`sw-badge ${h.connected ? 'sw-badge-mint' : 'sw-badge-neutral'}`}>
                  {h.connected ? t('patientDashboard.linkedBadge') : t('patientDashboard.notLinkedBadge')}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="sw-card">
          <div className="sw-between" style={{ marginBottom: 12 }}>
            <h2 style={{ fontSize: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
              <ClipboardCheck size={17} /> {t('patientDashboard.recentNotificationsTitle')}
            </h2>
            <Link to="/patient/requests" className="sw-muted">{t('patientDashboard.allRequestsLink')}</Link>
          </div>
          {notifications.length === 0 ? (
            <div className="sw-muted">{t('patientDashboard.noNotifications')}</div>
          ) : (
            <div className="sw-stack" style={{ gap: 10 }}>
              {notifications.slice(0, 5).map((n) => {
                const rendered = renderNotification(n);
                return (
                  <div key={n.id} style={{ padding: '11px 13px', background: '#faf9fc', borderRadius: 10, border: '1px solid #e4dde9' }}>
                    <div className="sw-between">
                      <strong style={{ fontSize: 13 }}>{rendered.title}</strong>
                      <span className={`sw-badge ${statusBadgeClass(n.type === 'CONSENT_REVOKED' ? 'REVOKED' : n.type === 'CONSENT_APPROVED' ? 'APPROVED' : 'PENDING_CONSENT')}`}>
                        {t(`notificationTypes.${n.type}`) !== `notificationTypes.${n.type}` ? t(`notificationTypes.${n.type}`) : n.type}
                      </span>
                    </div>
                    <div className="sw-muted" style={{ marginTop: 3 }}>{rendered.message}</div>
                    <div className="sw-muted" style={{ fontSize: 11, marginTop: 4 }}>{formatDateTime(n.created_at)}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
