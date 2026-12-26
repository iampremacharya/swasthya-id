import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Building2, ScanLine, Search, Siren } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { SOURCE_META, api, statusBadgeClass } from '../../services/api.js';

export function ProviderDashboard() {
  const { session } = useAuth();
  const { t, locale, formatDateTime } = useI18n();
  const [sessions, setSessions] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/providers/sessions')
      .then(setSessions)
      .catch((err) => setError(err.message));
  }, [locale]);

  const profile = session?.profile;
  const authorized = sessions.filter((s) => s.status === 'AUTHORIZED');
  const pending = sessions.filter((s) => s.status === 'PENDING_CONSENT' || s.status === 'OTP_VERIFIED');
  const statusText = (s) => (t(`statuses.${s}`) !== `statuses.${s}` ? t(`statuses.${s}`) : s);

  const visibleSessions = useMemo(() => {
    if (statusFilter === 'active') return authorized;
    if (statusFilter === 'pending') return pending;
    return sessions;
  }, [sessions, authorized, pending, statusFilter]);

  return (
    <div className="sw-stack">
      <div className="sw-page-header">
        <div>
          <span className="sw-badge sw-badge-mint" style={{ marginBottom: 6 }}>
            <Building2 size={12} />{' '}
            {SOURCE_META[profile?.hospital?.code]
              ? t(`sources.${profile.hospital.code}.label`)
              : profile?.hospital?.name}
          </span>
          <h1>{profile?.fullName}</h1>
          <p className="sw-muted" style={{ margin: '4px 0 0' }}>
            {profile?.specialty} · {t('providerDashboard.providerCode')} <code>{profile?.providerCode}</code>
          </p>
        </div>
        <div className="sw-row">
          <Link to="/provider/scan" className="sw-btn sw-btn-mint">
            <ScanLine size={16} /> {t('providerDashboard.scanQrBtn')}
          </Link>
          <Link to="/provider/request" className="sw-btn sw-btn-primary">
            <Search size={16} /> {t('providerDashboard.requestAccessBtn')}
          </Link>
          <Link to="/provider/emergency" className="sw-btn sw-btn-danger-outline">
            <Siren size={16} /> {t('providerDashboard.emergencyBtn')}
          </Link>
        </div>
      </div>

      {error && <div className="sw-alert sw-alert-danger">{error}</div>}

      <div className="sw-grid-3">
        <div className="sw-stat-card" style={{ borderLeft: '4px solid #136c58' }}>
          <div className="sw-muted">{t('providerDashboard.activeSessions')}</div>
          <div className="sw-stat-value" style={{ color: '#136c58' }}>{authorized.length}</div>
        </div>
        <div className="sw-stat-card" style={{ borderLeft: '4px solid #d49428' }}>
          <div className="sw-muted">{t('providerDashboard.awaitingApproval')}</div>
          <div className="sw-stat-value" style={{ color: '#9a5b08' }}>{pending.length}</div>
        </div>
        <div className="sw-stat-card" style={{ borderLeft: '4px solid #49265c' }}>
          <div className="sw-muted">{t('providerDashboard.totalSessions')}</div>
          <div className="sw-stat-value" style={{ color: '#24132f' }}>{sessions.length}</div>
        </div>
      </div>

      <div className="sw-grid-3">
        <Link to="/provider/scan" className="sw-card" style={{ textDecoration: 'none' }}>
          <div className="sw-row" style={{ marginBottom: 6 }}>
            <ScanLine size={18} color="#1d7f6c" />
            <strong style={{ color: '#24132f' }}>{t('providerDashboard.scanQrBtn')}</strong>
          </div>
          <div className="sw-muted">{t('providerDashboard.quickScanDesc')}</div>
        </Link>
        <Link to="/provider/request" className="sw-card" style={{ textDecoration: 'none' }}>
          <div className="sw-row" style={{ marginBottom: 6 }}>
            <Search size={18} color="#49265c" />
            <strong style={{ color: '#24132f' }}>{t('providerDashboard.requestAccessBtn')}</strong>
          </div>
          <div className="sw-muted">{t('providerDashboard.quickRequestDesc')}</div>
        </Link>
        <Link to="/provider/emergency" className="sw-card" style={{ textDecoration: 'none' }}>
          <div className="sw-row" style={{ marginBottom: 6 }}>
            <Siren size={18} color="#b4233b" />
            <strong style={{ color: '#24132f' }}>{t('providerDashboard.emergencyBtn')}</strong>
          </div>
          <div className="sw-muted">{t('providerDashboard.quickEmergencyDesc')}</div>
        </Link>
      </div>

      <div className="sw-card">
        <div className="sw-between" style={{ marginBottom: 12, alignItems: 'center' }}>
          <h2 style={{ fontSize: 17 }}>{t('providerDashboard.recentSessionsTitle')}</h2>
          {sessions.length > 0 && (
            <div className="sw-filter-bar">
              <button
                type="button"
                className={`sw-filter-pill ${statusFilter === 'all' ? 'active' : ''}`}
                onClick={() => setStatusFilter('all')}
              >
                {t('providerDashboard.filterAll')} <span className="sw-filter-count">{sessions.length}</span>
              </button>
              <button
                type="button"
                className={`sw-filter-pill ${statusFilter === 'active' ? 'active' : ''}`}
                onClick={() => setStatusFilter('active')}
              >
                {t('providerDashboard.filterActive')} <span className="sw-filter-count">{authorized.length}</span>
              </button>
              <button
                type="button"
                className={`sw-filter-pill ${statusFilter === 'pending' ? 'active' : ''}`}
                onClick={() => setStatusFilter('pending')}
              >
                {t('providerDashboard.filterPending')} <span className="sw-filter-count">{pending.length}</span>
              </button>
            </div>
          )}
        </div>

        {sessions.length === 0 ? (
          <div className="sw-empty">{t('providerDashboard.noSessions')}</div>
        ) : visibleSessions.length === 0 ? (
          <div className="sw-empty">{t('requests.emptyFiltered')}</div>
        ) : (
          <div className="sw-table-wrap">
            <table className="sw-table">
              <thead>
                <tr>
                  <th>{t('providerDashboard.colPatient')}</th>
                  <th>{t('providerDashboard.colWorkflow')}</th>
                  <th>{t('providerDashboard.colRequestedSources')}</th>
                  <th>{t('providerDashboard.colStatus')}</th>
                  <th>{t('providerDashboard.colCreated')}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {visibleSessions.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <strong>{s.patient?.displayName}</strong>
                      <div className="sw-muted"><code>{s.patient?.swasthyaId}</code></div>
                    </td>
                    <td>
                      <span className="sw-badge sw-badge-plum">
                        {s.initiationType === 'PATIENT_QR' ? t('providerDashboard.flowA') : t('providerDashboard.flowB')}
                      </span>
                    </td>
                    <td className="sw-muted">
                      {(s.requestedSources || []).map((code) => (SOURCE_META[code] ? t(`sources.${code}.short`) : code)).join(', ')}
                    </td>
                    <td><span className={`sw-badge ${statusBadgeClass(s.status)}`}>{statusText(s.status)}</span></td>
                    <td className="sw-muted">{formatDateTime(s.createdAt)}</td>
                    <td>
                      <Link to={`/provider/sessions/${s.id}`} className="sw-btn sw-btn-ghost sw-btn-sm">
                        {t('common.open')} <ArrowRight size={13} />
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
