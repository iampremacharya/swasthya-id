import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Lock, RefreshCw, ShieldAlert } from 'lucide-react';
import { DocumentViewerModal } from '../../components/DocumentViewerModal.jsx';
import { RecordList, SourceStatusBanner } from '../../components/RecordList.jsx';
import { CATEGORY_LABEL, SOURCE_META, api, formatDateTime, statusBadgeClass } from '../../services/api.js';

export function SessionRecordsPage() {
  const { id } = useParams();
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
  }, [id]);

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
  }, [id]);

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

  if (loading) return <div className="sw-card">Loading session...</div>;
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

  return (
    <div className="sw-stack">
      <div className="sw-between">
        <div>
          <Link to="/provider" className="sw-muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
            <ArrowLeft size={14} /> Back to Provider Dashboard
          </Link>
          <div className="sw-row" style={{ marginBottom: 4 }}>
            <span className={`sw-badge ${statusBadgeClass(session.status)}`}>{session.status}</span>
            <span className="sw-badge sw-badge-plum">
              {session.initiationType === 'PATIENT_QR' ? 'Flow A: Patient QR' : 'Flow B: Doctor Request'}
            </span>
          </div>
          <h1 style={{ fontSize: 24 }}>{session.patient?.fullName}</h1>
          <div className="sw-muted">
            Swasthya ID: <code>{session.patient?.swasthyaId}</code> · Purpose: {session.purpose}
          </div>
        </div>

        <div className="sw-row">
          <button
            className="sw-btn sw-btn-ghost sw-btn-sm"
            onClick={async () => {
              const s = await loadSession();
              if (s?.status === 'AUTHORIZED') await fetchRecords();
              else await fetchRecords();
            }}
          >
            <RefreshCw size={14} /> Refresh / Retrieve Records
          </button>
        </div>
      </div>

      <div className="sw-card">
        <div className="sw-stepper">
          <span className={`sw-step ${stepState('PENDING_CONSENT')}`}>1. Request / QR Bound</span>
          <span className={`sw-step ${stepState('OTP_VERIFIED')}`}>2. Patient OTP Verified</span>
          <span className={`sw-step ${stepState('AUTHORIZED')}`}>3. Explicit Consent Approved</span>
        </div>

        <div style={{ fontSize: 13, marginTop: 10 }}>
          <div><strong>Requested Sources:</strong> {(session.requestedSources || []).map((s) => SOURCE_META[s]?.label || s).join(', ')}</div>
          <div style={{ marginTop: 4 }}><strong>Requested Categories:</strong> {(session.requestedCategories || []).map((c) => CATEGORY_LABEL[c] || c).join(', ')}</div>
          {session.consent?.approvedSources && (
            <div style={{ marginTop: 4, color: '#136c58' }}>
              <CheckCircle2 size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              <strong>Approved Sources:</strong> {session.consent.approvedSources.map((s) => SOURCE_META[s]?.short || s).join(', ')} ·{' '}
              <strong>Approved Categories:</strong> {session.consent.approvedCategories.map((c) => CATEGORY_LABEL[c] || c).join(', ')}
            </div>
          )}
          {session.accessExpiresAt && (
            <div style={{ marginTop: 4 }} className="sw-muted">Access Expires: {formatDateTime(session.accessExpiresAt)}</div>
          )}
        </div>
      </div>

      {recordsError && (
        <div className="sw-alert sw-alert-danger" role="alert">
          <ShieldAlert size={18} style={{ flexShrink: 0 }} />
          <div>
            <strong>Backend Authorization Blocked Retrieval</strong>
            <div style={{ marginTop: 2 }}>{recordsError}</div>
          </div>
        </div>
      )}

      {session.status !== 'AUTHORIZED' && !recordsError && (
        <div className="sw-card sw-empty">
          <Lock size={34} style={{ color: '#704a83', marginBottom: 8 }} />
          <div style={{ fontWeight: 700, fontSize: 16, color: '#24132f' }}>
            Records are locked ({session.status})
          </div>
          <p className="sw-muted" style={{ maxWidth: 480, margin: '6px auto 0' }}>
            {session.status === 'PENDING_CONSENT' && 'Waiting for the patient to enter their OTP and explicitly approve this request in their Swasthya ID Portal.'}
            {session.status === 'OTP_VERIFIED' && 'Patient verified OTP, but explicit consent approval has not yet been granted. Records remain blocked.'}
            {session.status === 'REJECTED' && 'The patient declined this sharing request.'}
            {session.status === 'REVOKED' && 'The patient revoked access. Further retrieval is blocked by the backend.'}
            {session.status === 'EXPIRED' && 'This sharing session has expired.'}
          </p>
        </div>
      )}

      {session.status === 'AUTHORIZED' && (
        <div>
          {fetchingRecords && <div className="sw-card">Querying authorized sources via authenticated FHIR APIs...</div>}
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
