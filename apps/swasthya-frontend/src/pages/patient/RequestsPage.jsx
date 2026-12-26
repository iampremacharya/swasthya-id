import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldAlert, ShieldOff, XCircle } from 'lucide-react';
import { useI18n } from '../../i18n/index.jsx';
import { SOURCE_META, api, statusBadgeClass } from '../../services/api.js';

function RequestCard({ reqItem, onRefresh }) {
  const { t, formatDateTime } = useI18n();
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

  const statusText = t(`statuses.${reqItem.status}`) !== `statuses.${reqItem.status}`
    ? t(`statuses.${reqItem.status}`)
    : reqItem.status;

  return (
    <div
      className="sw-card sw-stack"
      style={{
        gap: 12,
        borderLeft:
          reqItem.status === 'AUTHORIZED'
            ? '4px solid #136c58'
            : ['PENDING_CONSENT', 'OTP_VERIFIED'].includes(reqItem.status)
              ? '4px solid #d49428'
              : '4px solid #cfc4d8',
      }}
    >
      <div className="sw-between">
        <div>
          <div className="sw-row" style={{ marginBottom: 6 }}>
            <span className={`sw-badge ${statusBadgeClass(reqItem.status)}`}>{statusText}</span>
            <span className="sw-badge sw-badge-plum">
              {reqItem.initiationType === 'PATIENT_QR' ? t('requests.flowA') : t('requests.flowB')}
            </span>
          </div>
          <h2 style={{ fontSize: 18 }}>
            {reqItem.provider
              ? `${reqItem.provider.name} — ${
                  SOURCE_META[reqItem.provider.hospitalCode]
                    ? t(`sources.${reqItem.provider.hospitalCode}.label`)
                    : reqItem.provider.hospitalName
                }`
              : t('requests.waitingScan')}
          </h2>
          {reqItem.provider && (
            <div className="sw-muted">{reqItem.provider.specialty} · {t('requests.providerCode', { code: reqItem.provider.code })}</div>
          )}
        </div>
        <div className="sw-muted" style={{ textAlign: 'right' }}>
          <div>{t('requests.created')} {formatDateTime(reqItem.createdAt)}</div>
          <div>{t('requests.duration', { count: reqItem.requestedDurationMinutes })}</div>
        </div>
      </div>

      <div style={{ background: '#faf9fc', border: '1px solid #e4dde9', borderRadius: 10, padding: 12, fontSize: 13 }}>
        <div><strong>{t('requests.purpose')}</strong> {reqItem.purpose}</div>
        <div style={{ marginTop: 4 }}>
          <strong>{t('requests.sources')}</strong>{' '}
          {(reqItem.requestedSources || []).map((s) => (SOURCE_META[s] ? t(`sources.${s}.label`) : s)).join(', ')}
        </div>
        <div style={{ marginTop: 4 }}>
          <strong>{t('requests.categories')}</strong>{' '}
          {(reqItem.requestedCategories || []).map((c) => (t(`categories.${c}`) !== `categories.${c}` ? t(`categories.${c}`) : c)).join(', ')}
        </div>
        {(reqItem.dateFrom || reqItem.dateTo) && (
          <div style={{ marginTop: 4 }}>
            <strong>{t('requests.dateRange')}</strong>{' '}
            {reqItem.dateFrom ? String(reqItem.dateFrom).slice(0, 10) : t('common.dateAny')} →{' '}
            {reqItem.dateTo ? String(reqItem.dateTo).slice(0, 10) : t('common.datePresent')}
          </div>
        )}
        {reqItem.consent?.approvedAt && (
          <div style={{ marginTop: 4 }}>
            <strong>{t('requests.approvedAtLabel')}</strong> {formatDateTime(reqItem.consent.approvedAt)}
          </div>
        )}
        {reqItem.accessExpiresAt && (
          <div style={{ marginTop: 4 }}>
            <strong>{t('requests.accessExpires')}</strong> {formatDateTime(reqItem.accessExpiresAt)}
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
                  {t('requests.demoOtpBanner', { dest: reqItem.otp.destinationMasked })}
                </div>
                <div className="sw-muted" style={{ fontSize: 11.5 }}>{t('requests.demoOtpSub')}</div>
              </div>
              <span className="sw-otp-code">{reqItem.otp.demoOtp.code}</span>
            </div>
          ) : (
            <div className="sw-alert sw-alert-info">
              <ShieldAlert size={16} />{' '}
              {t('requests.otpSentFallback', { dest: reqItem.otp?.destinationMasked || t('requests.registeredChannel') })}
            </div>
          )}

          <div className="sw-row">
            <input
              aria-label={t('requests.otpInputAria')}
              value={otpInput}
              onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder={t('requests.otpPlaceholder')}
              maxLength={6}
              className="sw-input"
              style={{ maxWidth: 190, letterSpacing: '0.18em', fontWeight: 700 }}
            />
            <button
              type="button"
              className="sw-btn sw-btn-primary sw-btn-sm"
              disabled={busy || otpInput.length !== 6}
              onClick={() =>
                runAction(
                  () => api(`/api/share-sessions/${reqItem.id}/verify-otp`, { method: 'POST', body: JSON.stringify({ otp: otpInput }) }),
                  t('requests.otpVerifiedNotice')
                )
              }
            >
              {t('requests.verifyOtp')}
            </button>
            <button
              type="button"
              className="sw-btn sw-btn-ghost sw-btn-sm"
              disabled={busy}
              onClick={() =>
                runAction(
                  () => api(`/api/share-sessions/${reqItem.id}/resend-otp`, { method: 'POST' }),
                  t('requests.newOtpNotice')
                )
              }
            >
              <RefreshCw size={13} /> {t('requests.resendOtp')}
            </button>
            <button
              type="button"
              className="sw-btn sw-btn-danger-outline sw-btn-sm"
              disabled={busy}
              onClick={() =>
                runAction(
                  () => api(`/api/share-sessions/${reqItem.id}/reject`, { method: 'POST', body: JSON.stringify({ reason: 'Declined by patient' }) }),
                  t('requests.rejectedNotice')
                )
              }
            >
              <XCircle size={14} /> {t('requests.reject')}
            </button>
          </div>
        </div>
      )}

      {reqItem.status === 'OTP_VERIFIED' && (
        <div className="sw-stack" style={{ gap: 10 }}>
          <div className="sw-alert sw-alert-ok">
            <CheckCircle2 size={16} /> {t('requests.otpVerifiedSelectScope')}
          </div>
          <div className="sw-grid-2">
            <div>
              <div className="sw-muted" style={{ fontWeight: 600, marginBottom: 6 }}>{t('requests.approveSources')}</div>
              <div className="sw-row">
                {(reqItem.requestedSources || []).map((s) => (
                  <label key={s} className={`sw-check-card ${selectedSources.includes(s) ? 'selected' : ''}`} style={{ padding: '7px 10px' }}>
                    <input type="checkbox" checked={selectedSources.includes(s)} onChange={() => toggle(selectedSources, setSelectedSources, s)} />
                    <span>{SOURCE_META[s] ? t(`sources.${s}.short`) : s}</span>
                  </label>
                ))}
              </div>
            </div>
            <div>
              <div className="sw-muted" style={{ fontWeight: 600, marginBottom: 6 }}>{t('requests.approveCategories')}</div>
              <div className="sw-row">
                {(reqItem.requestedCategories || []).map((c) => (
                  <label key={c} className={`sw-check-card ${selectedCategories.includes(c) ? 'selected' : ''}`} style={{ padding: '7px 10px' }}>
                    <input type="checkbox" checked={selectedCategories.includes(c)} onChange={() => toggle(selectedCategories, setSelectedCategories, c)} />
                    <span>{t(`categories.${c}`) !== `categories.${c}` ? t(`categories.${c}`) : c}</span>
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
                  t('requests.approvedNotice')
                )
              }
            >
              <CheckCircle2 size={15} /> {t('requests.approveBtn')}
            </button>
            <button
              type="button"
              className="sw-btn sw-btn-danger-outline"
              disabled={busy}
              onClick={() =>
                runAction(
                  () => api(`/api/share-sessions/${reqItem.id}/reject`, { method: 'POST', body: JSON.stringify({ reason: 'Declined after OTP verification' }) }),
                  t('requests.rejectedAfterOtp')
                )
              }
            >
              <XCircle size={15} /> {t('requests.reject')}
            </button>
          </div>
        </div>
      )}

      {(reqItem.status === 'AUTHORIZED' || reqItem.status === 'PENDING_SCAN') && (
        <div className="sw-between" style={{ alignItems: 'center' }}>
          <div className="sw-muted">
            {reqItem.status === 'AUTHORIZED'
              ? t('requests.approvedSummary', {
                  sources: (reqItem.consent?.approvedSources || []).map((s) => (SOURCE_META[s] ? t(`sources.${s}.short`) : s)).join(', '),
                  count: (reqItem.consent?.approvedCategories || []).length,
                })
              : t('requests.qrWaitingSummary', { time: formatDateTime(reqItem.qrExpiresAt) })}
          </div>
          <button
            type="button"
            className="sw-btn sw-btn-danger sw-btn-sm"
            disabled={busy}
            onClick={() =>
              runAction(
                () => api(`/api/share-sessions/${reqItem.id}/revoke`, { method: 'POST', body: JSON.stringify({ reason: 'Revoked from Patient Portal' }) }),
                t('requests.revokedNotice')
              )
            }
          >
            <ShieldOff size={14} /> {reqItem.status === 'AUTHORIZED' ? t('requests.revokeAccess') : t('requests.cancelQr')}
          </button>
        </div>
      )}
    </div>
  );
}

export function RequestsPage() {
  const { t, locale } = useI18n();
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState('all');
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
  }, [locale]);

  useEffect(() => {
    load();
    const tmr = setInterval(load, 6000);
    return () => clearInterval(tmr);
  }, [load]);

  const counts = useMemo(() => {
    const pending = items.filter((i) => ['PENDING_CONSENT', 'OTP_VERIFIED', 'PENDING_SCAN'].includes(i.status)).length;
    const active = items.filter((i) => i.status === 'AUTHORIZED').length;
    const closed = items.filter((i) => ['REJECTED', 'REVOKED', 'EXPIRED'].includes(i.status)).length;
    return { all: items.length, pending, active, closed };
  }, [items]);

  const visibleItems = useMemo(() => {
    if (filter === 'pending') return items.filter((i) => ['PENDING_CONSENT', 'OTP_VERIFIED', 'PENDING_SCAN'].includes(i.status));
    if (filter === 'active') return items.filter((i) => i.status === 'AUTHORIZED');
    if (filter === 'closed') return items.filter((i) => ['REJECTED', 'REVOKED', 'EXPIRED'].includes(i.status));
    return items;
  }, [items, filter]);

  return (
    <div className="sw-stack">
      <div className="sw-page-header">
        <div>
          <h1>{t('requests.title')}</h1>
          <p className="sw-muted" style={{ margin: '4px 0 0' }}>{t('requests.subtitle')}</p>
        </div>
        <button type="button" className="sw-btn sw-btn-ghost sw-btn-sm" onClick={load}>
          <RefreshCw size={14} /> {t('common.refresh')}
        </button>
      </div>

      {items.length > 0 && (
        <div className="sw-filter-bar" role="tablist" aria-label={t('requests.title')}>
          <button type="button" role="tab" aria-selected={filter === 'all'} className={`sw-filter-pill ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>
            {t('requests.filterAll')} <span className="sw-filter-count">{counts.all}</span>
          </button>
          <button type="button" role="tab" aria-selected={filter === 'pending'} className={`sw-filter-pill ${filter === 'pending' ? 'active' : ''}`} onClick={() => setFilter('pending')}>
            {t('requests.filterPending')} <span className="sw-filter-count">{counts.pending}</span>
          </button>
          <button type="button" role="tab" aria-selected={filter === 'active'} className={`sw-filter-pill ${filter === 'active' ? 'active' : ''}`} onClick={() => setFilter('active')}>
            {t('requests.filterActive')} <span className="sw-filter-count">{counts.active}</span>
          </button>
          <button type="button" role="tab" aria-selected={filter === 'closed'} className={`sw-filter-pill ${filter === 'closed' ? 'active' : ''}`} onClick={() => setFilter('closed')}>
            {t('requests.filterClosed')} <span className="sw-filter-count">{counts.closed}</span>
          </button>
        </div>
      )}

      {error && <div className="sw-alert sw-alert-danger">{error}</div>}
      {loading ? (
        <div className="sw-card">{t('requests.loading')}</div>
      ) : items.length === 0 ? (
        <div className="sw-card sw-empty">{t('requests.empty')}</div>
      ) : visibleItems.length === 0 ? (
        <div className="sw-card sw-empty">{t('requests.emptyFiltered')}</div>
      ) : (
        visibleItems.map((item) => <RequestCard key={item.id} reqItem={item} onRefresh={load} />)
      )}
    </div>
  );
}
