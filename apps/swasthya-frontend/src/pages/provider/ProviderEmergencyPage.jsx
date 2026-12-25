import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Clock, RefreshCw, Search, ShieldAlert, Siren } from 'lucide-react';
import { EmergencyProfileView } from '../../components/EmergencyProfileView.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { api, statusBadgeClass } from '../../services/api.js';

function formatCountdown(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function ProviderEmergencyPage() {
  const { t, locale, formatDateTime } = useI18n();
  const [reasons, setReasons] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);

  const [swasthyaId, setSwasthyaId] = useState('');
  const [lookupResult, setLookupResult] = useState(null);
  const [lookupError, setLookupError] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);

  const [reasonCode, setReasonCode] = useState('UNCONSCIOUS_PATIENT');
  const [justification, setJustification] = useState('');
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [requestNotice, setRequestNotice] = useState('');

  const [activePayload, setActivePayload] = useState(null);
  const [profileError, setProfileError] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);
  const [remainingSec, setRemainingSec] = useState(0);
  const [expiredBanner, setExpiredBanner] = useState('');
  const loadedActiveOnce = useRef(false);
  const activeSessionIdRef = useRef(null);

  const syncServerClock = (serverTimeIso) => {
    if (!serverTimeIso) return;
    const srv = new Date(serverTimeIso).getTime();
    if (!Number.isNaN(srv)) setServerOffsetMs(srv - Date.now());
  };

  const loadSessions = useCallback(async () => {
    try {
      const data = await api('/api/emergency/sessions');
      setSessions(data.sessions || []);
      syncServerClock(data.serverTime);
      return data.sessions || [];
    } catch {
      return [];
    }
  }, []);

  const openSessionProfile = useCallback(async (sessionId) => {
    setProfileBusy(true);
    setProfileError('');
    setExpiredBanner('');
    try {
      const payload = await api(`/api/emergency/sessions/${encodeURIComponent(sessionId)}/profile`);
      setActivePayload(payload);
      activeSessionIdRef.current = payload?.session?.sessionId || sessionId;
      syncServerClock(payload.session?.serverTime);
      const exp = new Date(payload.session.expiresAt).getTime();
      const srv = new Date(payload.session.serverTime).getTime();
      setRemainingSec(Math.max(0, Math.floor((exp - srv) / 1000)));
    } catch (err) {
      setActivePayload(null);
      activeSessionIdRef.current = null;
      setRemainingSec(0);
      if (err.code === 'SESSION_EXPIRED' || err.status === 410) {
        setExpiredBanner(err.message);
      } else {
        setProfileError(`${err.code || 'DENIED'}: ${err.message}`);
      }
      await loadSessions();
    } finally {
      setProfileBusy(false);
    }
  }, [loadSessions, locale]);

  useEffect(() => {
    api('/api/emergency/reasons')
      .then((d) => setReasons(d.reasons || []))
      .catch(() => {});
    loadSessions().then((list) => {
      if (!loadedActiveOnce.current) {
        loadedActiveOnce.current = true;
        const firstActive = list.find((s) => s.status === 'ACTIVE');
        if (firstActive) openSessionProfile(firstActive.sessionId);
      } else if (activeSessionIdRef.current) {
        openSessionProfile(activeSessionIdRef.current);
      }
    });
  }, [loadSessions, openSessionProfile, locale]);

  // Countdown synced strictly against server-side expiresAt (page refresh never resets it!)
  useEffect(() => {
    if (!activePayload?.session?.expiresAt) return;
    const expiresMs = new Date(activePayload.session.expiresAt).getTime();
    const tick = () => {
      const nowServer = Date.now() + serverOffsetMs;
      const rem = Math.max(0, Math.floor((expiresMs - nowServer) / 1000));
      setRemainingSec(rem);
      if (rem === 0) {
        setActivePayload(null);
        activeSessionIdRef.current = null;
        setExpiredBanner(t('providerEmergency.expiredMsg'));
        loadSessions();
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [activePayload?.session?.expiresAt, serverOffsetMs, loadSessions, t]);

  async function handleLookup(e) {
    e.preventDefault();
    setLookupError('');
    setRequestError('');
    setRequestNotice('');
    setLookupResult(null);
    setLookupBusy(true);
    try {
      const data = await api('/api/emergency/lookup', {
        method: 'POST',
        body: JSON.stringify({ swasthyaId: swasthyaId.trim().toUpperCase() }),
      });
      setLookupResult(data);
    } catch (err) {
      setLookupError(err.message);
    } finally {
      setLookupBusy(false);
    }
  }

  async function handleSubmitEmergency(e) {
    e.preventDefault();
    if (!lookupResult) return;
    setRequestError('');
    setRequestNotice('');
    setRequestBusy(true);
    try {
      const granted = await api('/api/emergency/requests', {
        method: 'POST',
        body: JSON.stringify({
          swasthyaId: lookupResult.swasthyaId,
          reasonCode,
          justification,
        }),
      });
      setRequestNotice(t('providerEmergency.grantedNotice', { id: granted.sessionId.slice(0, 8) }));
      setJustification('');
      await loadSessions();
      await openSessionProfile(granted.sessionId);
    } catch (err) {
      setRequestError(`${err.code || 'DENIED'}: ${err.message}`);
      await loadSessions();
    } finally {
      setRequestBusy(false);
    }
  }

  const genderDisplay = (g) => {
    const k = `auth.genderOptions.${g}`;
    return t(k) !== k ? t(k) : g;
  };
  const statusText = (s) => (t(`statuses.${s}`) !== `statuses.${s}` ? t(`statuses.${s}`) : s);

  return (
    <div className="sw-stack">
      <div>
        <span className="sw-badge sw-badge-danger" style={{ marginBottom: 6 }}>
          <Siren size={12} /> {t('providerEmergency.badge')}
        </span>
        <h1 style={{ fontSize: 25 }}>{t('providerEmergency.title')}</h1>
        <p className="sw-muted" style={{ margin: '4px 0 0' }}>{t('providerEmergency.subtitle')}</p>
      </div>

      <form className="sw-card" onSubmit={handleLookup}>
        <div className="sw-row" style={{ alignItems: 'flex-end' }}>
          <div className="sw-field" style={{ flex: 1, minWidth: 220, marginBottom: 0 }}>
            <label htmlFor="emg-sw-id">{t('providerEmergency.step1Label')}</label>
            <input
              id="emg-sw-id"
              value={swasthyaId}
              onChange={(e) => setSwasthyaId(e.target.value)}
              placeholder={t('providerEmergency.step1Placeholder')}
              required
            />
          </div>
          <button type="submit" className="sw-btn sw-btn-primary" disabled={lookupBusy}>
            <Search size={15} /> {lookupBusy ? t('providerEmergency.verifying') : t('providerEmergency.identifyBtn')}
          </button>
        </div>
        {lookupError && <div className="sw-alert sw-alert-danger" style={{ marginTop: 12 }}>{lookupError}</div>}
      </form>

      {lookupResult && (
        <form className="sw-card sw-stack" onSubmit={handleSubmitEmergency}>
          <div className="sw-alert sw-alert-info">
            <ShieldAlert size={18} style={{ flexShrink: 0 }} />
            <div>
              <strong>{lookupResult.displayName} ({lookupResult.swasthyaId})</strong> —{' '}
              {t('providerEmergency.birthYear', { year: lookupResult.birthYear || t('common.notAvailableDash') })} ·{' '}
              {t('providerEmergency.gender', { gender: genderDisplay(lookupResult.gender) })} ·{' '}
              {t('providerEmergency.mappedHospitals', { count: lookupResult.mappedHospitalCount })}{' '}
              ({lookupResult.mappedToRequestingHospital ? t('providerEmergency.mappedToYours') : t('providerEmergency.notMappedToYours')})
              <div style={{ marginTop: 3, fontSize: 12 }}>{lookupResult.notice}</div>
            </div>
          </div>

          <div className="sw-field" style={{ marginBottom: 0 }}>
            <label htmlFor="emg-reason">{t('providerEmergency.step2Label')}</label>
            <select id="emg-reason" value={reasonCode} onChange={(e) => setReasonCode(e.target.value)}>
              {reasons.map((r) => (
                <option key={r.code} value={r.code}>{r.label}</option>
              ))}
            </select>
          </div>

          <div className="sw-field" style={{ marginBottom: 0 }}>
            <label htmlFor="emg-just">{t('providerEmergency.step3Label')}</label>
            <textarea
              id="emg-just"
              rows={3}
              minLength={10}
              maxLength={500}
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder={t('providerEmergency.step3Placeholder')}
              required
            />
          </div>

          {requestError && <div className="sw-alert sw-alert-danger" role="alert">{requestError}</div>}
          {requestNotice && <div className="sw-alert sw-alert-ok">{requestNotice}</div>}

          <div>
            <button type="submit" className="sw-btn sw-btn-danger" disabled={requestBusy || justification.trim().length < 10}>
              <Siren size={15} /> {requestBusy ? t('providerEmergency.evaluating') : t('providerEmergency.submitBtn')}
            </button>
          </div>
        </form>
      )}

      {!lookupResult && requestError && <div className="sw-alert sw-alert-danger" role="alert">{requestError}</div>}
      {expiredBanner && (
        <div className="sw-alert sw-alert-warn" role="alert">
          <Clock size={18} style={{ flexShrink: 0 }} />
          <div>
            <strong>{t('providerEmergency.expiredTitle')}</strong>
            <div style={{ marginTop: 2 }}>{expiredBanner}</div>
          </div>
        </div>
      )}
      {profileError && <div className="sw-alert sw-alert-danger" role="alert">{profileError}</div>}

      {profileBusy && <div className="sw-card">{t('providerEmergency.retrievingProfile')}</div>}

      {activePayload && (
        <div className="sw-stack">
          <div className="sw-card" style={{ background: '#24132f', color: '#fff', border: 0 }}>
            <div className="sw-between">
              <div>
                <span className="sw-badge" style={{ background: 'rgba(98,201,180,0.22)', color: '#b5e9d9', marginBottom: 6 }}>
                  {t('providerEmergency.activeSessionBadge')}
                </span>
                <h2 style={{ color: '#fff', fontSize: 22 }}>
                  {activePayload.patient.displayName} ({activePayload.patient.swasthyaId})
                </h2>
                <div style={{ fontSize: 12.5, opacity: 0.85, marginTop: 4 }}>
                  {t('providerEmergency.sessionMeta', {
                    doctor: activePayload.session.requestingDoctor.name,
                    reason: activePayload.session.emergencyReason,
                    started: formatDateTime(activePayload.session.startedAt),
                    expires: formatDateTime(activePayload.session.expiresAt),
                  })}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 11, opacity: 0.78, letterSpacing: '0.06em' }}>{t('providerEmergency.timeLeftLabel')}</div>
                <div style={{ fontSize: 30, fontWeight: 800, fontFamily: 'ui-monospace, monospace', color: remainingSec < 300 ? '#ffd166' : '#62c9b4' }}>
                  {formatCountdown(remainingSec)}
                </div>
                <button
                  type="button"
                  className="sw-btn sw-btn-outline-light sw-btn-sm"
                  style={{ marginTop: 6 }}
                  onClick={() => openSessionProfile(activePayload.session.sessionId)}
                >
                  <RefreshCw size={13} /> {t('providerEmergency.refreshLiveData')}
                </button>
              </div>
            </div>
          </div>

          <EmergencyProfileView
            profile={activePayload.profile}
            emergencyContact={activePayload.emergencyContact}
          />
        </div>
      )}

      <div className="sw-card">
        <div className="sw-between" style={{ marginBottom: 10 }}>
          <h2 style={{ fontSize: 16 }}>{t('providerEmergency.mySessionsTitle')}</h2>
          <button type="button" className="sw-btn sw-btn-ghost sw-btn-sm" onClick={loadSessions}>
            <RefreshCw size={13} /> {t('common.refresh')}
          </button>
        </div>
        {sessions.length === 0 ? (
          <div className="sw-muted">{t('providerEmergency.noSessions')}</div>
        ) : (
          <div className="sw-table-wrap">
            <table className="sw-table">
              <thead>
                <tr>
                  <th>{t('providerEmergency.colPatient')}</th>
                  <th>{t('providerEmergency.colReason')}</th>
                  <th>{t('providerEmergency.colStatus')}</th>
                  <th>{t('providerEmergency.colStarted')}</th>
                  <th>{t('providerEmergency.colExpires')}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.sessionId}>
                    <td><strong>{s.patient.displayName}</strong> <div className="sw-muted"><code>{s.patient.swasthyaId}</code></div></td>
                    <td><code>{s.emergencyReason}</code></td>
                    <td><span className={`sw-badge ${statusBadgeClass(s.status === 'ACTIVE' ? 'AUTHORIZED' : s.status)}`}>{statusText(s.status)}</span></td>
                    <td>{formatDateTime(s.startedAt)}</td>
                    <td>{formatDateTime(s.expiresAt)}</td>
                    <td>
                      {s.status === 'ACTIVE' ? (
                        <button type="button" className="sw-btn sw-btn-mint sw-btn-sm" onClick={() => openSessionProfile(s.sessionId)}>
                          {t('providerEmergency.viewProfile')}
                        </button>
                      ) : (
                        <span className="sw-muted">{t('common.closed')}</span>
                      )}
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
