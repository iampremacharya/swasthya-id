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
 * DocumentPreviewModal displays PDF and image clinical documents stored in Hospital A
 * with zoom controls for medical images and clear download/close actions.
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
  }, [doc?.doc_id]);

  useEffect(() => {
    if (!doc) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [doc, onClose]);

  if (!doc) return null;

  const isPdf = doc.mime_type === 'application/pdf';
  const contentUrl = `/api/hms/documents/${encodeURIComponent(doc.doc_id)}/content`;
  const downloadUrl = `${contentUrl}?download=1`;

  return (
    <div className="ha-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="ha-doc-modal-title">
      <div className="ha-modal ha-modal-wide" onClick={(e) => e.stopPropagation()}>
        <div className="ha-modal-header">
          <div className="ha-modal-title-group">
            <div className="ha-doc-modal-badges">
              <span className={`ha-badge ${isPdf ? 'ha-badge-blue' : 'ha-badge-purple'}`}>
                {isPdf ? <FileText size={12} /> : <ImageIcon size={12} />}
                {isPdf ? 'PDF Document' : 'Medical Image'}
              </span>
              <span className="ha-badge ha-badge-muted">{categoryLabel}</span>
              {doc.is_synthetic && <span className="ha-badge ha-badge-warn">Synthetic</span>}
            </div>
            <h3 id="ha-doc-modal-title">{doc.doc_title}</h3>
            <div className="ha-muted-sm">
              {hospitalName} · <code>{doc.doc_id}</code> · {doc.original_filename} · {formatBytes(doc.file_size_bytes)}
              {doc.uploaded_at && ` · Uploaded ${new Date(doc.uploaded_at).toLocaleDateString()}`}
              {doc.uploaded_by && ` by ${doc.uploaded_by}`}
            </div>
            {doc.description && <div className="ha-doc-modal-desc">{doc.description}</div>}
          </div>

          <div className="ha-modal-actions">
            {!isPdf && (
              <div className="ha-zoom-controls" aria-label="Image zoom controls">
                <button
                  type="button"
                  className="ha-btn ha-btn-ghost ha-btn-sm"
                  onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                  title="Zoom out"
                >
                  <ZoomOut size={14} />
                </button>
                <span className="ha-zoom-label">{Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  className="ha-btn ha-btn-ghost ha-btn-sm"
                  onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                  title="Zoom in"
                >
                  <ZoomIn size={14} />
                </button>
                <button
                  type="button"
                  className="ha-btn ha-btn-ghost ha-btn-sm"
                  onClick={() => setZoom(1)}
                  title="Reset zoom"
                >
                  <RotateCcw size={13} />
                </button>
              </div>
            )}

            <a
              className="ha-btn ha-btn-ghost ha-btn-sm"
              href={contentUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={14} /> Open Tab
            </a>
            <a className="ha-btn ha-btn-primary ha-btn-sm" href={downloadUrl}>
              <Download size={14} /> Download
            </a>
            <button type="button" className="ha-btn ha-btn-ghost ha-btn-sm" onClick={onClose}>
              <X size={15} /> Close
            </button>
          </div>
        </div>

        <div className="ha-doc-viewer-stage">
          {isPdf ? (
            <iframe title={doc.doc_title} className="ha-doc-preview" src={contentUrl} />
          ) : (
            <div className="ha-doc-image-scroll">
              <img
                src={contentUrl}
                alt={doc.doc_title}
                className="ha-doc-image"
                style={{ transform: `scale(${zoom})` }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
