import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, CheckCircle2, Search, Send, ShieldAlert } from 'lucide-react';
import { useI18n } from '../../i18n/index.jsx';
import { CATEGORY_OPTIONS, DURATION_OPTIONS, SOURCE_META, api } from '../../services/api.js';

export function RequestAccessPage() {
  const { t, locale } = useI18n();
  const navigate = useNavigate();
  const [swasthyaId, setSwasthyaId] = useState('SW-10001');
  const [patient, setPatient] = useState(null);
  const [lookupError, setLookupError] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);

  const [sources, setSources] = useState(['swasthya_id', 'hospital-a', 'hospital-b']);
  const [categories, setCategories] = useState(['DIAGNOSIS', 'LAB_REPORT', 'PRESCRIPTION']);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [purpose, setPurpose] = useState(() => t('requestAccess.defaultPurpose'));
  const [purposeEdited, setPurposeEdited] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitBusy, setSubmitBusy] = useState(false);

  useEffect(() => {
    if (!purposeEdited) {
      setPurpose(t('requestAccess.defaultPurpose'));
    }
  }, [locale, purposeEdited, t]);

  async function searchPatient(e) {
    e.preventDefault();
    setLookupError('');
    setPatient(null);
    setLookupBusy(true);
    try {
      const data = await api(`/api/providers/patients/${encodeURIComponent(swasthyaId.trim().toUpperCase())}`);
      setPatient(data);
      const mapped = data.availableSources.filter((s) => s.mapped).map((s) => s.code);
      setSources(mapped.length ? mapped : ['swasthya_id']);
    } catch (err) {
      setLookupError(err.message);
    } finally {
      setLookupBusy(false);
    }
  }

  const toggle = (list, setList, val) => {
    setList(list.includes(val) ? list.filter((i) => i !== val) : [...list, val]);
  };

  async function submitRequest(e) {
    e.preventDefault();
    setSubmitError('');
    setSubmitBusy(true);
    try {
      const created = await api('/api/share-sessions/provider-request', {
        method: 'POST',
        body: JSON.stringify({
          swasthyaId: patient.swasthyaId,
          sources,
          categories,
          dateFrom: dateFrom || null,
          dateTo: dateTo || null,
          durationMinutes: Number(durationMinutes),
          purpose,
        }),
      });
      navigate(`/provider/sessions/${created.sessionId}`);
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setSubmitBusy(false);
    }
  }

  const genderDisplay = (g) => {
    const k = `auth.genderOptions.${g}`;
    return t(k) !== k ? t(k) : g;
  };

  return (
    <div className="sw-stack">
      <div className="sw-page-header">
        <div>
          <span className="sw-badge sw-badge-mint" style={{ marginBottom: 6 }}>{t('requestAccess.badge')}</span>
          <h1>{t('requestAccess.title')}</h1>
          <p className="sw-muted" style={{ margin: '4px 0 0' }}>{t('requestAccess.subtitle')}</p>
        </div>
      </div>

      <form className="sw-card sw-stack" style={{ gap: 12 }} onSubmit={searchPatient}>
        <div className="sw-row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ fontSize: 16 }}>{t('requestAccess.workflowStep1')}</h2>
          <div className="sw-row" style={{ gap: 6 }}>
            {['SW-10001', 'SW-10002', 'SW-10003', 'SW-10004'].map((demoId) => (
              <button
                key={demoId}
                type="button"
                className={`sw-filter-pill ${swasthyaId.trim().toUpperCase() === demoId ? 'active' : ''}`}
                style={{ padding: '4px 10px', fontSize: 11.5 }}
                onClick={() => setSwasthyaId(demoId)}
              >
                {demoId}
              </button>
            ))}
          </div>
        </div>

        <div className="sw-row" style={{ alignItems: 'flex-end' }}>
          <div className="sw-field" style={{ flex: 1, minWidth: 220, marginBottom: 0 }}>
            <label htmlFor="lookup-sw-id">{t('requestAccess.swasthyaIdLabel')}</label>
            <input
              id="lookup-sw-id"
              value={swasthyaId}
              onChange={(e) => setSwasthyaId(e.target.value)}
              placeholder={t('requestAccess.swasthyaIdPlaceholder')}
              required
            />
          </div>
          <button type="submit" className="sw-btn sw-btn-primary" disabled={lookupBusy}>
            <Search size={16} /> {lookupBusy ? t('requestAccess.searching') : t('requestAccess.searchBtn')}
          </button>
        </div>

        <div className="sw-muted">
          {t('requestAccess.demoIdsHint')} <code>SW-10001</code>{t('requestAccess.demoIdsDetail')}
          <code>SW-10002</code>{t('requestAccess.demoIdAOnly')}
          <code>SW-10003</code>{t('requestAccess.demoIdBOnly')}
          <code>SW-10004</code>{t('requestAccess.demoIdsDetail').replace(/, $/, '')}
        </div>
      </form>

      {lookupError && <div className="sw-alert sw-alert-danger" role="alert">{lookupError}</div>}

      {patient && (
        <form className="sw-stack" onSubmit={submitRequest}>
          <div className="sw-alert sw-alert-warn">
            <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>{patient.displayName} ({patient.swasthyaId})</strong> —{' '}
              {t('requestAccess.birthGender', { year: patient.birthYear || t('common.notAvailableDash'), gender: genderDisplay(patient.gender) })}
              <div style={{ marginTop: 2 }}>{t('requestAccess.lookupNotice')}</div>
            </div>
          </div>

          <div className="sw-card">
            <h2 style={{ fontSize: 16, marginBottom: 10 }}>{t('requestAccess.workflowStep2')}</h2>
            <div className="sw-grid-3">
              {patient.availableSources.map((src) => (
                <label key={src.code} className={`sw-check-card ${sources.includes(src.code) ? 'selected' : ''}`}>
                  <input type="checkbox" checked={sources.includes(src.code)} onChange={() => toggle(sources, setSources, src.code)} />
                  <div>
                    <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: 5 }}>
                      <Building2 size={14} /> {SOURCE_META[src.code] ? t(`sources.${src.code}.label`) : src.name}
                    </div>
                    <div className="sw-muted">{src.mapped ? t('requestAccess.mappedAvailable') : t('requestAccess.noVerifiedMapping')}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div className="sw-card">
            <h2 style={{ fontSize: 16, marginBottom: 10 }}>{t('requestAccess.workflowStep3')}</h2>
            <div className="sw-grid-3">
              {CATEGORY_OPTIONS.map((c) => (
                <label key={c.code} className={`sw-check-card ${categories.includes(c.code) ? 'selected' : ''}`}>
                  <input type="checkbox" checked={categories.includes(c.code)} onChange={() => toggle(categories, setCategories, c.code)} />
                  <div>
                    <div style={{ fontWeight: 600 }}>{t(`categories.${c.code}`)}</div>
                    <div className="sw-muted">{t('requestAccess.fhirLabel', { fhir: c.fhir })}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          <div className="sw-card sw-stack" style={{ gap: 14 }}>
            <h2 style={{ fontSize: 16 }}>{t('requestAccess.workflowStep4')}</h2>
            <div className="sw-grid-3">
              <div className="sw-field" style={{ marginBottom: 0 }}>
                <label htmlFor="req-from">{t('requestAccess.dateFromOpt')}</label>
                <input id="req-from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
              </div>
              <div className="sw-field" style={{ marginBottom: 0 }}>
                <label htmlFor="req-to">{t('requestAccess.dateToOpt')}</label>
                <input id="req-to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
              </div>
              <div className="sw-field" style={{ marginBottom: 0 }}>
                <label htmlFor="req-dur">{t('requestAccess.requestedDuration')}</label>
                <select id="req-dur" value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))}>
                  {DURATION_OPTIONS.map((d) => <option key={d.minutes} value={d.minutes}>{t(`durations.${d.minutes}`)}</option>)}
                </select>
              </div>
            </div>

            <div className="sw-field" style={{ marginBottom: 0 }}>
              <label htmlFor="req-purpose">{t('requestAccess.workflowStep5')} — {t('requestAccess.purposeLabel')}</label>
              <textarea
                id="req-purpose"
                rows={3}
                minLength={5}
                value={purpose}
                onChange={(e) => {
                  setPurposeEdited(true);
                  setPurpose(e.target.value);
                }}
                required
              />
            </div>
          </div>

          <div className="sw-card sw-stack" style={{ gap: 12, borderLeft: '4px solid #62c9b4' }}>
            <h2 style={{ fontSize: 16 }}>{t('requestAccess.workflowStep6')}</h2>
            <div style={{ padding: 12, borderRadius: 10, background: '#faf9fc', border: '1px solid #e4dde9', fontSize: 13 }}>
              <div style={{ fontWeight: 700, marginBottom: 6, color: '#24132f', display: 'flex', alignItems: 'center', gap: 6 }}>
                <CheckCircle2 size={14} color="#136c58" /> {t('requestAccess.reviewSummary')}
              </div>
              <div>
                <strong>{t('requestAccess.reviewPatientLabel')}</strong> {patient.displayName} (<code>{patient.swasthyaId}</code>)
              </div>
              <div style={{ marginTop: 4 }}>
                <strong>{t('requestAccess.reviewSourcesLabel')}</strong>{' '}
                {sources.map((s) => (SOURCE_META[s] ? t(`sources.${s}.label`) : s)).join(', ') || t('common.none')}
              </div>
              <div style={{ marginTop: 4 }}>
                <strong>{t('requestAccess.reviewCategoriesLabel')}</strong>{' '}
                {categories.map((c) => (t(`categories.${c}`) !== `categories.${c}` ? t(`categories.${c}`) : c)).join(', ') || t('common.none')}
              </div>
              <div style={{ marginTop: 4 }}>
                <strong>{t('requestAccess.reviewDurationLabel')}</strong>{' '}
                {t(`durations.${durationMinutes}`) !== `durations.${durationMinutes}` ? t(`durations.${durationMinutes}`) : `${durationMinutes} ${t('common.minutes')}`}
              </div>
            </div>

            {submitError && <div className="sw-alert sw-alert-danger" role="alert">{submitError}</div>}

            <div>
              <button type="submit" className="sw-btn sw-btn-mint" disabled={submitBusy || sources.length === 0 || categories.length === 0}>
                <Send size={16} /> {submitBusy ? t('requestAccess.sending') : t('requestAccess.submitBtn')}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
