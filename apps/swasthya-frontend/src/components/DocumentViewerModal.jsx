import React, { useEffect, useState } from 'react';
import { Building2, Download, ExternalLink, ShieldAlert, X } from 'lucide-react';
import { formatDateTime } from '../services/api.js';

export function DocumentViewerModal({ record, documentUrl, onClose }) {
  const [statusError, setStatusError] = useState('');
  const [loading, setLoading] = useState(true);
  const [objectUrl, setObjectUrl] = useState(null);

  const isPdf = record?.document?.mimeType === 'application/pdf';
  const downloadUrl = `${documentUrl}${documentUrl.includes('?') ? '&' : '?'}download=1`;

  useEffect(() => {
    let active = true;
    let createdUrl = null;
    setStatusError('');
    setLoading(true);
    setObjectUrl(null);

    // Fetch once with credentials so offline/unauthorized responses show a clear alert
    // and only ONE audit event is recorded per view.
    fetch(documentUrl, { credentials: 'include' })
      .then(async (res) => {
        if (!res.ok) {
          const payload = await res.json().catch(() => null);
          throw new Error(
            payload?.error?.message ||
              `${record?.sourceHospital?.name || 'Originating hospital'} could not deliver this document (HTTP ${res.status}).`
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
              `${record?.sourceHospital?.name || 'Originating hospital'} is unreachable right now. Please retry later.`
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
  }, [documentUrl, record?.sourceHospital?.name]);

  if (!record) return null;

  return (
    <div className="sw-modal-backdrop" onClick={onClose}>
      <div className="sw-modal" style={{ maxWidth: 920 }} onClick={(e) => e.stopPropagation()}>
        <div className="sw-between" style={{ marginBottom: 12 }}>
          <div style={{ flex: 1, minWidth: 220 }}>
            <h2 style={{ fontSize: 19 }}>{record.display}</h2>
            <div className="sw-row sw-muted" style={{ marginTop: 4, gap: 10 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Building2 size={12} /> Originating Hospital: <strong>{record.sourceHospital?.name}</strong>
              </span>
              <span>ID: <code>{record.document?.docId || record.sourceRecordId}</code></span>
              <span>{record.document?.mimeType}</span>
              <span>{formatDateTime(record.effectiveDate)}</span>
            </div>
            {record.document?.encounterRef && (
              <div className="sw-muted" style={{ marginTop: 2 }}>
                Associated Encounter: <code>{record.document.encounterRef}</code>
              </div>
            )}
          </div>
          <div className="sw-row">
            {!statusError && objectUrl && (
              <>
                <a className="sw-btn sw-btn-ghost sw-btn-sm" href={objectUrl} target="_blank" rel="noreferrer">
                  <ExternalLink size={14} /> Open Tab
                </a>
                <a className="sw-btn sw-btn-primary sw-btn-sm" href={downloadUrl}>
                  <Download size={14} /> Download
                </a>
              </>
            )}
            <button type="button" className="sw-btn sw-btn-ghost sw-btn-sm" onClick={onClose} aria-label="Close document viewer">
              <X size={16} />
            </button>
          </div>
        </div>

        {record.document?.isSynthetic && (
          <div className="sw-alert sw-alert-warn" style={{ marginBottom: 12 }}>
            <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Synthetic Demonstration Document.</strong> Streamed live from {record.sourceHospital?.name} — not stored permanently inside the central Swasthya ID database.
            </div>
          </div>
        )}

        {statusError ? (
          <div className="sw-alert sw-alert-danger" role="alert">
            <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} />
            <div>
              <strong>Document Unavailable</strong>
              <div style={{ marginTop: 4 }}>{statusError}</div>
            </div>
          </div>
        ) : loading ? (
          <div className="sw-card sw-empty">Securely retrieving file from {record.sourceHospital?.name}...</div>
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
            <strong>Description:</strong> {record.summary}
          </div>
        )}
      </div>
    </div>
  );
}
