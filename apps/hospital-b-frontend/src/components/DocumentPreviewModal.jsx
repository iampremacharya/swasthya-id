import React, { useEffect, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

/**
 * DocumentPreviewModal presents Hospital B PDFs and diagnostic images cleanly
 * with file metadata, image zoom controls, download, and return-to-chart close actions.
 */
export default function DocumentPreviewModal({
  doc,
  hospitalName,
  categoryLabel,
  formatBytes,
  onClose,
}) {
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    setZoom(1);
  }, [doc?.attachment_ref]);

  useEffect(() => {
    if (!doc) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [doc, onClose]);

  if (!doc) return null;

  const isPdf = doc.content_type === 'application/pdf';
  const contentUrl = `/api/hms/documents/${encodeURIComponent(doc.attachment_ref)}/content`;
  const downloadUrl = `${contentUrl}?download=1`;

  return (
    <div className="hb-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="hb-doc-modal-title">
      <div className="hb-modal hb-modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="hb-modal-header">
          <div className="hb-modal-title-group">
            <div className="hb-doc-modal-badges">
              <span className={`hb-pill ${isPdf ? 'hb-pill-teal' : 'hb-pill-indigo'}`}>
                {isPdf ? <FileText size={12} /> : <ImageIcon size={12} />}
                {isPdf ? 'PDF Document' : 'Medical Image'}
              </span>
              <span className="hb-pill hb-pill-muted">{categoryLabel}</span>
              {doc.synthetic_flag && <span className="hb-pill hb-pill-warn">Synthetic</span>}
            </div>
            <h3 id="hb-doc-modal-title">{doc.title}</h3>
            <div className="hb-muted-sm">
              {hospitalName} · <code>{doc.attachment_ref}</code> · {doc.display_filename} · {formatBytes(doc.byte_length)}
              {doc.created_ts && ` · Uploaded ${new Date(doc.created_ts).toLocaleDateString()}`}
              {doc.authored_by && ` by ${doc.authored_by}`}
            </div>
            {doc.summary_note && <div className="hb-doc-modal-note">{doc.summary_note}</div>}
          </div>

          <div className="hb-modal-actions">
            {!isPdf && (
              <div className="hb-zoom-controls" aria-label="Image zoom controls">
                <button
                  type="button"
                  className="hb-btn hb-btn-ghost hb-btn-sm"
                  onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                  title="Zoom out"
                >
                  <ZoomOut size={14} />
                </button>
                <span className="hb-zoom-label">{Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  className="hb-btn hb-btn-ghost hb-btn-sm"
                  onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                  title="Zoom in"
                >
                  <ZoomIn size={14} />
                </button>
                <button
                  type="button"
                  className="hb-btn hb-btn-ghost hb-btn-sm"
                  onClick={() => setZoom(1)}
                  title="Reset zoom"
                >
                  <RotateCcw size={13} />
                </button>
              </div>
            )}

            <a
              className="hb-btn hb-btn-ghost hb-btn-sm"
              href={contentUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={13} /> Open Tab
            </a>
            <a className="hb-btn hb-btn-teal hb-btn-sm" href={downloadUrl}>
              <Download size={13} /> Download
            </a>
            <button type="button" className="hb-btn hb-btn-ghost hb-btn-sm" onClick={onClose}>
              <X size={14} /> Close
            </button>
          </div>
        </div>

        <div className="hb-doc-viewer-stage">
          {isPdf ? (
            <iframe title={doc.title} className="hb-doc-preview" src={contentUrl} />
          ) : (
            <div className="hb-doc-image-scroll">
              <img
                src={contentUrl}
                alt={doc.title}
                className="hb-doc-image"
                style={{ transform: `scale(${zoom})` }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
