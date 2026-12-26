import React, { useCallback, useEffect, useState } from 'react';
import { Building2, CheckCircle2, Clock, Database, RefreshCw, ShieldAlert, XCircle } from 'lucide-react';
import { useI18n } from '../../i18n/index.jsx';
import { SOURCE_META, api } from '../../services/api.js';

export function ConnectedHospitalsPage() {
  const { t, locale, formatDateTime } = useI18n();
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
  }, [locale]);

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
      setNotice(t('hospitals.linkVerifiedNotice', { hospital: res.hospitalName, externalId: res.externalPatientId }));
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
      setNotice(t('hospitals.resendSuccess'));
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
      setNotice(t('hospitals.rejectSuccess'));
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  const pendingLinks = linkRequests.filter((r) => r.status === 'PENDING_VERIFICATION');
  const statusText = (s) => (t(`statuses.${s}`) !== `statuses.${s}` ? t(`statuses.${s}`) : s);

  return (
    <div className="sw-stack">
      <div className="sw-page-header">
        <div>
          <h1>{t('hospitals.title')}</h1>
          <p className="sw-muted" style={{ margin: '4px 0 0', maxWidth: 740 }}>
            {t('hospitals.subtitlePrefix')}
            <strong>{t('hospitals.subtitleStrong')}</strong>
            {t('hospitals.subtitleSuffix')}
          </p>
        </div>
        <button type="button" className="sw-btn sw-btn-ghost sw-btn-sm" onClick={load}>
          <RefreshCw size={14} /> {t('hospitals.refreshBtn')}
        </button>
      </div>

      {error && <div className="sw-alert sw-alert-danger">{error}</div>}
      {notice && <div className="sw-alert sw-alert-ok">{notice}</div>}

      {pendingLinks.length > 0 && (
        <div className="sw-stack" style={{ gap: 12 }}>
          <h2 style={{ fontSize: 18 }}>{t('hospitals.pendingTitle', { count: pendingLinks.length })}</h2>
          {pendingLinks.map((lr) => (
            <div key={lr.id} className="sw-card sw-stack" style={{ gap: 10, borderColor: '#d49428', borderLeftWidth: 4 }}>
              <div className="sw-between">
                <div>
                  <div className="sw-row" style={{ marginBottom: 4 }}>
                    <span className="sw-badge sw-badge-warn"><Clock size={12} /> {statusText('PENDING_VERIFICATION')}</span>
                    <span className="sw-badge sw-badge-plum">{t('hospitals.identityLinkOnly')}</span>
                  </div>
                  <h3 style={{ fontSize: 17 }}>{SOURCE_META[lr.hospitalCode] ? t(`sources.${lr.hospitalCode}.label`) : lr.hospitalName}</h3>
                  <div className="sw-muted">
                    {t('hospitals.localHospitalId')} <code>{lr.externalPatientId}</code> · {t('hospitals.initiatedBy')} {lr.initiatedByStaff} · {t('hospitals.expires')} {formatDateTime(lr.expiresAt)}
                  </div>
                </div>
              </div>

              {lr.demoOtp ? (
                <div className="sw-demo-otp">
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 12.5, color: '#9a5b08' }}>
                      {t('hospitals.demoOtpHeader', { dest: lr.destinationMasked })}
                    </div>
                    <div className="sw-muted" style={{ fontSize: 11.5 }}>
                      {t('hospitals.demoOtpNote')}
                    </div>
                  </div>
                  <span className="sw-otp-code">{lr.demoOtp.code}</span>
                </div>
              ) : (
                <div className="sw-alert sw-alert-info">
                  <ShieldAlert size={16} /> {t('hospitals.otpSentTo', { dest: lr.destinationMasked })}
                </div>
              )}

              <div className="sw-row">
                <input
                  aria-label={t('hospitals.otpInputAria')}
                  value={otpInputs[lr.id] || ''}
                  onChange={(e) => setOtpInputs({ ...otpInputs, [lr.id]: e.target.value.replace(/\D/g, '').slice(0, 6) })}
                  placeholder={t('hospitals.otpPlaceholder')}
                  maxLength={6}
                  className="sw-input"
                  style={{ maxWidth: 190, letterSpacing: '0.18em', fontWeight: 700 }}
                />
                <button
                  type="button"
                  className="sw-btn sw-btn-mint sw-btn-sm"
                  disabled={busyId === lr.id || (otpInputs[lr.id] || '').length !== 6}
                  onClick={() => verifyRequest(lr.id)}
                >
                  <CheckCircle2 size={14} /> {t('hospitals.verifyConfirmLink')}
                </button>
                <button type="button" className="sw-btn sw-btn-ghost sw-btn-sm" disabled={busyId === lr.id} onClick={() => resendOtp(lr.id)}>
                  <RefreshCw size={13} /> {t('hospitals.resendCode')}
                </button>
                <button type="button" className="sw-btn sw-btn-danger-outline sw-btn-sm" disabled={busyId === lr.id} onClick={() => rejectRequest(lr.id)}>
                  <XCircle size={14} /> {t('hospitals.reject')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="sw-grid-2">
        {hospitals.map((h) => (
          <div
            className="sw-card"
            key={h.code}
            style={{
              borderLeft: h.linkStatus === 'VERIFIED' ? '4px solid #136c58' : h.linkStatus === 'PENDING_VERIFICATION' ? '4px solid #d49428' : '4px solid #cfc4d8',
            }}
          >
            <div className="sw-between" style={{ marginBottom: 12 }}>
              <div className="sw-row">
                <Building2 size={20} color="#49265c" />
                <div>
                  <h2 style={{ fontSize: 17 }}>{SOURCE_META[h.code] ? t(`sources.${h.code}.label`) : h.name}</h2>
                  <div className="sw-muted">{h.city}</div>
                </div>
              </div>
              <div className="sw-row" style={{ gap: 6 }}>
                <span className={`sw-badge ${h.linkStatus === 'VERIFIED' ? 'sw-badge-mint' : h.linkStatus === 'PENDING_VERIFICATION' ? 'sw-badge-warn' : 'sw-badge-neutral'}`}>
                  {h.linkStatus === 'VERIFIED' ? (
                    <><CheckCircle2 size={12} /> {t('hospitals.verified')}</>
                  ) : h.linkStatus === 'PENDING_VERIFICATION' ? (
                    <><Clock size={12} /> {t('hospitals.pending')}</>
                  ) : (
                    t('hospitals.notLinked')
                  )}
                </span>
                <span className={`sw-badge ${h.availability === 'ONLINE' ? 'sw-badge-mint' : h.availability === 'UNAVAILABLE' ? 'sw-badge-danger' : 'sw-badge-neutral'}`}>
                  {statusText(h.availability)}
                </span>
              </div>
            </div>
            <div style={{ fontSize: 13, color: '#5c5566', background: '#faf9fc', padding: 12, borderRadius: 10, border: '1px solid #e4dde9' }}>
              <div><Database size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />{t('hospitals.integrationMode')} <code>{h.integrationMode}</code></div>
              <div style={{ marginTop: 6 }}>
                {t('hospitals.localPatientId')}{' '}
                {h.localPatientId ? (
                  <code>{h.localPatientId}</code>
                ) : h.pendingExternalPatientId ? (
                  <><code>{h.pendingExternalPatientId}</code> {t('hospitals.awaitingConfirmation')}</>
                ) : (
                  t('hospitals.noMappingOnFile')
                )}
              </div>
              {h.verifiedAt && <div className="sw-muted" style={{ marginTop: 4 }}>{t('hospitals.verifiedAt')} {formatDateTime(h.verifiedAt)}</div>}
            </div>
            {h.availability === 'UNAVAILABLE' && (
              <div className="sw-alert sw-alert-warn" style={{ marginTop: 10 }}>
                <ShieldAlert size={15} style={{ flexShrink: 0 }} />
                <div>{h.availabilityMessage || t('hospitals.offlineDefault')}</div>
              </div>
            )}
          </div>
        ))}
      </div>

      {linkRequests.length > 0 && (
        <div className="sw-card">
          <h3 style={{ fontSize: 15.5, marginBottom: 12 }}>{t('hospitals.historyTitle')}</h3>
          <div className="sw-table-wrap">
            <table className="sw-table">
              <thead>
                <tr>
                  <th>{t('hospitals.colHospital')}</th>
                  <th>{t('hospitals.colLocalId')}</th>
                  <th>{t('hospitals.colStatus')}</th>
                  <th>{t('hospitals.colRequested')}</th>
                  <th>{t('hospitals.colDecided')}</th>
                </tr>
              </thead>
              <tbody>
                {linkRequests.map((lr) => (
                  <tr key={lr.id}>
                    <td>{SOURCE_META[lr.hospitalCode] ? t(`sources.${lr.hospitalCode}.label`) : lr.hospitalName}</td>
                    <td><code>{lr.externalPatientId}</code></td>
                    <td><span className={`sw-badge ${lr.status === 'VERIFIED' ? 'sw-badge-mint' : lr.status === 'PENDING_VERIFICATION' ? 'sw-badge-warn' : 'sw-badge-danger'}`}>{statusText(lr.status)}</span></td>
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
