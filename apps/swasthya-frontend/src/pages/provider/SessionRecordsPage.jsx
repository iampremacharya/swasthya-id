import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Lock, RefreshCw, ShieldAlert } from 'lucide-react';
import { DocumentViewerModal } from '../../components/DocumentViewerModal.jsx';
import { RecordList, SourceStatusBanner } from '../../components/RecordList.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { SOURCE_META, api, statusBadgeClass } from '../../services/api.js';

export function SessionRecordsPage() {
  const { id } = useParams();
  const { t, locale, formatDateTime } = useI18n();
  const [session, setSession] = useState(null);
  const [recordsData, setRecordsData] = useState(null);
  const [recordsError, setRecordsError] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [fetchingRecords, setFetchingRecords] = useState(false);
  const [viewerDoc, setViewerDoc] = useState(null);

  const loadSession = useCallback(async () => {
    try {
      const s = await api(`/api/share-sessions/${id}`);
      setSession(s);
      setError('');
      return s;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setLoading(false);
    }
  }, [id, locale]);

  const fetchRecords = useCallback(async () => {
    setFetchingRecords(true);
    setRecordsError('');
    try {
      const r = await api(`/api/share-sessions/${id}/records`);
      setRecordsData(r);
    } catch (err) {
      setRecordsData(null);
      setRecordsError(`${err.code || 'DENIED'}: ${err.message}`);
    } finally {
      setFetchingRecords(false);
    }
  }, [id, locale]);

  useEffect(() => {
    loadSession().then((s) => {
      if (s?.status === 'AUTHORIZED') fetchRecords();
    });
  }, [loadSession, fetchRecords]);

  // Poll while awaiting patient approval
  useEffect(() => {
    if (!session || !['PENDING_CONSENT', 'OTP_VERIFIED'].includes(session.status)) return;
    const timer = setInterval(async () => {
      const updated = await loadSession();
      if (updated?.status === 'AUTHORIZED') {
        fetchRecords();
      }
    }, 3500);
    return () => clearInterval(timer);
  }, [session?.status, loadSession, fetchRecords]);

  if (loading) return <div className="sw-card">{t('sessionRecords.loading')}</div>;
  if (error) return <div className="sw-alert sw-alert-danger">{error}</div>;
  if (!session) return null;

  const stepState = (step) => {
    const order = ['PENDING_CONSENT', 'OTP_VERIFIED', 'AUTHORIZED'];
    const idx = order.indexOf(session.status);
    const target = order.indexOf(step);
    if (session.status === 'AUTHORIZED') return 'done';
    if (idx > target) return 'done';
    if (idx === target) return 'current';
    return '';
  };

  const statusText = t(`statuses.${session.status}`) !== `statuses.${session.status}`
    ? t(`statuses.${session.status}`)
    : session.status;

  return (
    <div className="sw-stack">
      <div className="sw-page-header">
        <div>
          <Link to="/provider" className="sw-muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
            <ArrowLeft size={14} /> {t('common.backToProviderDashboard')}
          </Link>
          <div className="sw-row" style={{ marginBottom: 4 }}>
            <span className={`sw-badge ${statusBadgeClass(session.status)}`}>{statusText}</span>
            <span className="sw-badge sw-badge-plum">
              {session.initiationType === 'PATIENT_QR' ? t('sessionRecords.flowA') : t('sessionRecords.flowB')}
            </span>
          </div>
          <h1>{session.patient?.fullName}</h1>
          <div className="sw-muted">
            {t('sessionRecords.swasthyaId')} <code>{session.patient?.swasthyaId}</code> · {t('sessionRecords.purpose')} {session.purpose}
          </div>
        </div>

        <div className="sw-row">
          <button
            type="button"
            className="sw-btn sw-btn-ghost sw-btn-sm"
            onClick={async () => {
              const s = await loadSession();
              if (s?.status === 'AUTHORIZED') await fetchRecords();
              else await fetchRecords();
            }}
          >
            <RefreshCw size={14} /> {t('sessionRecords.refreshRetrieve')}
          </button>
        </div>
      </div>

      <div className="sw-card">
        <div className="sw-stepper">
          <span className={`sw-step ${stepState('PENDING_CONSENT')}`}>{t('sessionRecords.step1')}</span>
          <span className={`sw-step ${stepState('OTP_VERIFIED')}`}>{t('sessionRecords.step2')}</span>
          <span className={`sw-step ${stepState('AUTHORIZED')}`}>{t('sessionRecords.step3')}</span>
        </div>

        <div style={{ fontSize: 13, marginTop: 12, padding: 12, borderRadius: 10, background: '#faf9fc', border: '1px solid #e4dde9' }}>
          <div>
            <strong>{t('sessionRecords.requestedSources')}</strong>{' '}
            {(session.requestedSources || []).map((s) => (SOURCE_META[s] ? t(`sources.${s}.label`) : s)).join(', ')}
          </div>
          <div style={{ marginTop: 4 }}>
            <strong>{t('sessionRecords.requestedCategories')}</strong>{' '}
            {(session.requestedCategories || []).map((c) => (t(`categories.${c}`) !== `categories.${c}` ? t(`categories.${c}`) : c)).join(', ')}
          </div>
          {session.consent?.approvedSources && (
            <div style={{ marginTop: 6, color: '#136c58' }}>
              <CheckCircle2 size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              <strong>{t('sessionRecords.approvedSources')}</strong>{' '}
              {session.consent.approvedSources.map((s) => (SOURCE_META[s] ? t(`sources.${s}.short`) : s)).join(', ')} ·{' '}
              <strong>{t('sessionRecords.approvedCategories')}</strong>{' '}
              {session.consent.approvedCategories.map((c) => (t(`categories.${c}`) !== `categories.${c}` ? t(`categories.${c}`) : c)).join(', ')}
            </div>
          )}
          {session.accessExpiresAt && (
            <div style={{ marginTop: 4 }} className="sw-muted">{t('sessionRecords.accessExpires')} {formatDateTime(session.accessExpiresAt)}</div>
          )}
        </div>
      </div>

      {recordsError && (
        <div className="sw-alert sw-alert-danger" role="alert">
          <ShieldAlert size={18} style={{ flexShrink: 0 }} />
          <div>
            <strong>{t('sessionRecords.blockedHeader')}</strong>
            <div style={{ marginTop: 2 }}>{recordsError}</div>
          </div>
        </div>
      )}

      {session.status !== 'AUTHORIZED' && !recordsError && (
        <div className="sw-card sw-empty">
          <Lock size={34} style={{ color: '#704a83', marginBottom: 8 }} />
          <div style={{ fontWeight: 700, fontSize: 16, color: '#24132f' }}>
            {t('sessionRecords.lockedStatus', { status: statusText })}
          </div>
          <p className="sw-muted" style={{ maxWidth: 480, margin: '6px auto 0' }}>
            {t(`sessionRecords.lockReasons.${session.status}`) !== `sessionRecords.lockReasons.${session.status}`
              ? t(`sessionRecords.lockReasons.${session.status}`)
              : ''}
          </p>
        </div>
      )}

      {session.status === 'AUTHORIZED' && (
        <div className="sw-stack">
          {fetchingRecords && <div className="sw-card">{t('sessionRecords.fetchingRecords')}</div>}
          {recordsData && (
            <>
              <SourceStatusBanner
                sourcesStatus={recordsData.sourcesStatus}
                partialFailure={recordsData.partialFailure}
                warnings={recordsData.warnings}
                onRetry={fetchRecords}
              />
              <RecordList
                records={recordsData.records}
                documentUrlBuilder={(rec) =>
                  `/api/share-sessions/${encodeURIComponent(id)}/documents/${encodeURIComponent(rec.sourceHospital.code)}/${encodeURIComponent(rec.document.docId)}/content`
                }
                onOpenDocument={(rec, url) => setViewerDoc({ record: rec, url })}
              />
            </>
          )}
        </div>
      )}

      {viewerDoc && (
        <DocumentViewerModal
          record={viewerDoc.record}
          documentUrl={viewerDoc.url}
          onClose={() => setViewerDoc(null)}
        />
      )}
    </div>
  );
}
