import React, { useEffect, useState } from 'react';
import { Building2, Download, ExternalLink, ShieldAlert, X } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';

export function DocumentViewerModal({ record, documentUrl, onClose }) {
  const { t, locale, formatDateTime } = useI18n();
  const [statusError, setStatusError] = useState('');
  const [loading, setLoading] = useState(true);
  const [objectUrl, setObjectUrl] = useState(null);

  const isPdf = record?.document?.mimeType === 'application/pdf';
  const downloadUrl = `${documentUrl}${documentUrl.includes('?') ? '&' : '?'}download=1`;
  const hospName = record?.sourceHospital?.name || '';

  useEffect(() => {
    let active = true;
    let createdUrl = null;
    setStatusError('');
    setLoading(true);
    setObjectUrl(null);

    // Fetch once with credentials so offline/unauthorized responses show a clear alert
    // and only ONE audit event is recorded per view.
    fetch(documentUrl, {
      credentials: 'include',
      headers: { 'X-Swasthya-Lang': locale },
    })
      .then(async (res) => {
        if (!res.ok) {
          const payload = await res.json().catch(() => null);
          throw new Error(
            payload?.error?.message ||
              t('documentViewer.httpError', { hospital: hospName || 'Originating hospital', status: res.status })
          );
        }
        const blob = await res.blob();
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch((err) => {
        if (active) {
          setStatusError(
            err?.message ||
              t('documentViewer.unreachableError', { hospital: hospName || 'Originating hospital' })
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [documentUrl, hospName, locale, t]);

  if (!record) return null;

  return (
    <div className="sw-modal-backdrop" onClick={onClose}>
      <div className="sw-modal" style={{ maxWidth: 920 }} onClick={(e) => e.stopPropagation()}>
        <div className="sw-between" style={{ marginBottom: 12 }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <h2 style={{ fontSize: 19 }}>{record.display}</h2>
            <div className="sw-row sw-muted" style={{ marginTop: 4, gap: 10 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Building2 size={12} /> {t('documentViewer.originatingHospital')} <strong>{record.sourceHospital?.name}</strong>
              </span>
              <span>{t('documentViewer.idLabel')} <code>{record.document?.docId || record.sourceRecordId}</code></span>
              <span>{record.document?.mimeType}</span>
              <span>{formatDateTime(record.effectiveDate)}</span>
            </div>
            {record.document?.encounterRef && (
              <div className="sw-muted" style={{ marginTop: 2 }}>
                {t('documentViewer.associatedEncounter')} <code>{record.document.encounterRef}</code>
              </div>
            )}
          </div>
          <div className="sw-row">
            {!statusError && objectUrl && (
              <>
                <a className="sw-btn sw-btn-ghost sw-btn-sm" href={objectUrl} target="_blank" rel="noreferrer">
                  <ExternalLink size={14} /> {t('documentViewer.openTab')}
                </a>
                <a className="sw-btn sw-btn-primary sw-btn-sm" href={downloadUrl}>
                  <Download size={14} /> {t('documentViewer.download')}
                </a>
              </>
            )}
            <button type="button" className="sw-btn sw-btn-ghost sw-btn-sm" onClick={onClose} aria-label={t('documentViewer.closeAria')}>
              <X size={16} />
            </button>
          </div>
        </div>

        {record.document?.isSynthetic && (
          <div className="sw-alert sw-alert-warn" style={{ marginBottom: 12 }}>
            <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>{t('documentViewer.syntheticBannerTitle')}</strong>{' '}
              {t('documentViewer.syntheticBannerDesc', { hospital: record.sourceHospital?.name || '' })}
            </div>
          </div>
        )}

        {statusError ? (
          <div className="sw-alert sw-alert-danger" role="alert">
            <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>{t('documentViewer.unavailableTitle')}</strong>
              <div style={{ marginTop: 4 }}>{statusError}</div>
            </div>
          </div>
        ) : loading ? (
          <div className="sw-card sw-empty">{t('documentViewer.loadingFile', { hospital: record.sourceHospital?.name || '' })}</div>
        ) : isPdf ? (
          <iframe
            title={record.display}
            src={objectUrl}
            style={{ width: '100%', height: 540, border: '1px solid #e6e0ea', borderRadius: 10, background: '#faf9fc' }}
          />
        ) : (
          <div style={{ textAlign: 'center', background: '#faf9fc', border: '1px solid #e6e0ea', borderRadius: 10, padding: 14 }}>
            <img
              src={objectUrl}
              alt={record.display}
              style={{ maxWidth: '100%', maxHeight: 540, borderRadius: 6 }}
            />
          </div>
        )}

        {record.summary && (
          <div className="sw-muted" style={{ marginTop: 10 }}>
            <strong>{t('documentViewer.description')}</strong> {record.summary}
          </div>
        )}
      </div>
    </div>
  );
}
