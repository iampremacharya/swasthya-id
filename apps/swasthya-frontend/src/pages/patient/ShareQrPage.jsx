import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Copy, QrCode, ShieldCheck } from 'lucide-react';
import { useI18n } from '../../i18n/index.jsx';
import { CATEGORY_OPTIONS, DURATION_OPTIONS, SOURCE_META, api, statusBadgeClass } from '../../services/api.js';

export function ShareQrPage() {
  const { t, locale, formatDateTime } = useI18n();
  const [hospitals, setHospitals] = useState([]);
  const [sources, setSources] = useState(['swasthya_id', 'hospital-a', 'hospital-b']);
  const [categories, setCategories] = useState(['DIAGNOSIS', 'LAB_REPORT', 'PRESCRIPTION']);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [purpose, setPurpose] = useState(() => t('shareQr.defaultPurpose'));
  const [purposeEdited, setPurposeEdited] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);
  const [liveStatus, setLiveStatus] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!purposeEdited) {
      setPurpose(t('shareQr.defaultPurpose'));
    }
  }, [locale, purposeEdited, t]);

  useEffect(() => {
    api('/api/patients/me/hospitals')
      .then((list) => {
        setHospitals(list);
        const linked = list.filter((h) => h.connected).map((h) => h.code);
        if (linked.length) setSources(linked);
      })
      .catch(() => {});
  }, [locale]);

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

  const currentStatus = liveStatus?.status || created?.status;
  const statusLabel = currentStatus && t(`statuses.${currentStatus}`) !== `statuses.${currentStatus}`
    ? t(`statuses.${currentStatus}`)
    : currentStatus;

  return (
    <div className="sw-stack">
      <div className="sw-page-header">
        <div>
          <span className="sw-badge sw-badge-plum" style={{ marginBottom: 6 }}>{t('shareQr.badge')}</span>
          <h1>{t('shareQr.title')}</h1>
          <p className="sw-muted" style={{ margin: '4px 0 0' }}>{t('shareQr.subtitle')}</p>
        </div>
      </div>

      {error && <div className="sw-alert sw-alert-danger">{error}</div>}

      {!created ? (
        <form className="sw-card sw-stack" onSubmit={generateQr}>
          <div>
            <h2 style={{ fontSize: 16, marginBottom: 10 }}>{t('shareQr.step1')}</h2>
            <div className="sw-grid-3">
              {hospitals.map((h) => (
                <label key={h.code} className={`sw-check-card ${sources.includes(h.code) ? 'selected' : ''}`}>
                  <input
                    type="checkbox"
                    checked={sources.includes(h.code)}
                    onChange={() => toggleItem(sources, setSources, h.code)}
                  />
                  <div>
                    <div style={{ fontWeight: 600 }}>{SOURCE_META[h.code] ? t(`sources.${h.code}.label`) : h.name}</div>
                    <div className="sw-muted">{h.connected ? t('shareQr.verifiedMapping') : t('shareQr.noMappingYet')}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div>
            <h2 style={{ fontSize: 16, marginBottom: 10 }}>{t('shareQr.step2')}</h2>
            <div className="sw-grid-3">
              {CATEGORY_OPTIONS.map((c) => (
                <label key={c.code} className={`sw-check-card ${categories.includes(c.code) ? 'selected' : ''}`}>
                  <input
                    type="checkbox"
                    checked={categories.includes(c.code)}
                    onChange={() => toggleItem(categories, setCategories, c.code)}
                  />
                  <div>
                    <div style={{ fontWeight: 600 }}>{t(`categories.${c.code}`)}</div>
                    <div className="sw-muted">{t('shareQr.fhirLabel', { fhir: c.fhir })}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div className="sw-grid-3">
            <div className="sw-field" style={{ marginBottom: 0 }}>
              <label htmlFor="qr-from">{t('shareQr.dateFromOpt')}</label>
              <input id="qr-from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </div>
            <div className="sw-field" style={{ marginBottom: 0 }}>
              <label htmlFor="qr-to">{t('shareQr.dateToOpt')}</label>
              <input id="qr-to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </div>
            <div className="sw-field" style={{ marginBottom: 0 }}>
              <label htmlFor="qr-dur">{t('shareQr.approvedDuration')}</label>
              <select id="qr-dur" value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))}>
                {DURATION_OPTIONS.map((d) => <option key={d.minutes} value={d.minutes}>{t(`durations.${d.minutes}`)}</option>)}
              </select>
            </div>
          </div>

          <div className="sw-field" style={{ marginBottom: 0 }}>
            <label htmlFor="qr-purpose">{t('shareQr.purposeLabel')}</label>
            <input
              id="qr-purpose"
              value={purpose}
              onChange={(e) => {
                setPurposeEdited(true);
                setPurpose(e.target.value);
              }}
            />
          </div>

          <div className="sw-alert sw-alert-info">
            <ShieldCheck size={18} style={{ flexShrink: 0 }} />
            <div>
              <strong>{t('shareQr.scopePreviewTitle')}</strong>{' '}
              {t('shareQr.scopePreviewBody', {
                catCount: categories.length,
                sources: sources.map((s) => (SOURCE_META[s] ? t(`sources.${s}.short`) : s)).join(', ') || t('common.none'),
                duration: t(`durations.${durationMinutes}`) !== `durations.${durationMinutes}`
                  ? t(`durations.${durationMinutes}`)
                  : `${durationMinutes} ${t('common.minutes')}`,
              })}
            </div>
          </div>

          <div>
            <button type="submit" className="sw-btn sw-btn-primary" disabled={busy || sources.length === 0 || categories.length === 0}>
              <QrCode size={16} /> {busy ? t('shareQr.generating') : t('shareQr.generateBtn')}
            </button>
          </div>
        </form>
      ) : (
        <div className="sw-card">
          <div className="sw-grid-2" style={{ alignItems: 'center' }}>
            <div style={{ textAlign: 'center' }}>
              <div className="sw-qr-stage">
                <img
                  src={created.qrDataUrl}
                  alt={t('shareQr.qrAlt')}
                  className="sw-qr-img"
                />
                <div className="sw-row" style={{ marginTop: 12, justifyContent: 'center' }}>
                  <span className={`sw-badge ${statusBadgeClass(currentStatus)}`}>
                    {t('shareQr.statusLabel', { status: statusLabel })}
                  </span>
                  <span className="sw-badge sw-badge-plum">{t('shareQr.opaqueTokenBadge')}</span>
                </div>
              </div>

              <div className="sw-muted" style={{ marginTop: 10 }}>
                {t('shareQr.qrExpires')} <strong>{formatDateTime(created.qrExpiresAt)}</strong>
              </div>
              <div className="sw-muted">
                {t('shareQr.approvedWindow')} <strong>{t('common.minutesFull', { count: created.durationMinutes })}</strong>
              </div>
            </div>

            <div className="sw-stack" style={{ gap: 12 }}>
              <h2 style={{ fontSize: 21 }}>{t('shareQr.showQrTitle')}</h2>
              <p style={{ margin: 0, color: '#5c5566' }}>{t('shareQr.showQrDesc')}</p>

              <div style={{ padding: 12, borderRadius: 10, border: '1px solid #e4dde9', background: '#faf9fc', fontSize: 12.5 }}>
                <strong style={{ display: 'block', color: '#24132f', marginBottom: 6 }}>{t('shareQr.qrExplainTitle')}</strong>
                <div className="sw-stack" style={{ gap: 5 }}>
                  <div><CheckCircle2 size={13} color="#136c58" style={{ verticalAlign: 'middle', marginRight: 6 }} />{t('shareQr.qrExplain1')}</div>
                  <div><CheckCircle2 size={13} color="#136c58" style={{ verticalAlign: 'middle', marginRight: 6 }} />{t('shareQr.qrExplain2')}</div>
                  <div><CheckCircle2 size={13} color="#136c58" style={{ verticalAlign: 'middle', marginRight: 6 }} />{t('shareQr.qrExplain3')}</div>
                </div>
              </div>

              {liveStatus?.status === 'PENDING_CONSENT' && (
                <div className="sw-alert sw-alert-warn">
                  <div>
                    <strong>
                      {t('shareQr.scannedAlert', {
                        name: liveStatus.provider?.name || '',
                        hospital: SOURCE_META[liveStatus.provider?.hospitalCode]
                          ? t(`sources.${liveStatus.provider.hospitalCode}.label`)
                          : liveStatus.provider?.hospitalName || '',
                      })}
                    </strong>
                    <div style={{ marginTop: 6 }}>
                      <Link to="/patient/requests" className="sw-btn sw-btn-primary sw-btn-sm">
                        {t('shareQr.enterOtpCta')}
                      </Link>
                    </div>
                  </div>
                </div>
              )}

              <div style={{ fontSize: 12.5 }}>
                <div>
                  <strong>{t('shareQr.selectedSources')}</strong>{' '}
                  {created.requestedSources.map((s) => (SOURCE_META[s] ? t(`sources.${s}.short`) : s)).join(', ')}
                </div>
                <div style={{ marginTop: 4 }}>
                  <strong>{t('shareQr.selectedCategories')}</strong>{' '}
                  {created.requestedCategories.map((c) => (t(`categories.${c}`) !== `categories.${c}` ? t(`categories.${c}`) : c)).join(', ')}
                </div>
              </div>

              <div>
                <div className="sw-muted" style={{ marginBottom: 4 }}>{t('shareQr.fallbackLabel')}</div>
                <div className="sw-row">
                  <input className="sw-input" readOnly value={created.shareUrl} style={{ flex: 1, fontSize: 12, padding: '8px 10px' }} />
                  <button type="button" className="sw-btn sw-btn-ghost sw-btn-sm" onClick={copyUrl}>
                    <Copy size={14} /> {copied ? t('shareQr.copied') : t('shareQr.copy')}
                  </button>
                </div>
              </div>

              <div className="sw-row">
                <Link to="/patient/requests" className="sw-btn sw-btn-primary sw-btn-sm">{t('shareQr.goToRequests')}</Link>
                <button type="button" className="sw-btn sw-btn-ghost sw-btn-sm" onClick={() => { setCreated(null); setLiveStatus(null); }}>
                  {t('shareQr.generateAnother')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
