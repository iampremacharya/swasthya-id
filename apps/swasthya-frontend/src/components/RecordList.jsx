import React from 'react';
import { Building2, Calendar, Download, Eye, FileText, Image as ImageIcon, ShieldAlert } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { CATEGORY_LABEL, SOURCE_META } from '../services/api.js';

export function RecordList({ records, onSelect, documentUrlBuilder, onOpenDocument }) {
  const { t, formatDate } = useI18n();

  if (!records || records.length === 0) {
    return (
      <div className="sw-card sw-empty">
        <FileText size={32} style={{ opacity: 0.4, marginBottom: 8 }} />
        <div>{t('recordList.empty')}</div>
      </div>
    );
  }

  return (
    <div className="sw-stack" style={{ gap: 12 }}>
      {records.map((rec) => {
        const srcCode = rec.sourceHospital?.code;
        const src = SOURCE_META[srcCode] || {
          label: rec.sourceHospital?.name || 'Source',
          short: srcCode || 'Source',
          badgeClass: 'sw-badge-neutral',
        };
        const shortLabel = SOURCE_META[srcCode] ? t(`sources.${srcCode}.short`) : src.short;
        const hospLabel = SOURCE_META[srcCode] ? t(`sources.${srcCode}.label`) : rec.sourceHospital?.name;
        const catLabel = CATEGORY_LABEL[rec.category] ? t(`categories.${rec.category}`) : rec.category;
        const isDoc = rec.resourceType === 'DocumentReference' && rec.document?.docId;
        const docUrl = isDoc && documentUrlBuilder ? documentUrlBuilder(rec) : null;
        const isImage = rec.document?.mimeType?.startsWith('image/');

        return (
          <div
            key={rec.id}
            className="sw-card"
            style={{
              padding: '16px 18px',
              cursor: onSelect ? 'pointer' : 'default',
              borderLeft: srcCode === 'hospital-a' ? '4px solid #62c9b4' : srcCode === 'hospital-b' ? '4px solid #d49428' : '4px solid #49265c',
            }}
            onClick={() => onSelect && onSelect(rec)}
          >
            <div className="sw-between">
              <div style={{ flex: 1, minWidth: 220 }}>
                <div className="sw-row" style={{ marginBottom: 7, gap: 6 }}>
                  <span className={`sw-badge ${src.badgeClass}`}>
                    <Building2 size={11} /> {shortLabel}: {hospLabel}
                  </span>
                  <span className="sw-badge sw-badge-neutral">{catLabel}</span>
                  <span className="sw-badge sw-badge-neutral">{rec.resourceType}</span>
                  {isDoc && (
                    <span className="sw-badge sw-badge-plum">
                      {isImage ? <ImageIcon size={11} /> : <FileText size={11} />} {rec.document.docCategory}
                    </span>
                  )}
                </div>

                <div style={{ fontSize: 15.5, fontWeight: 700, color: '#24132f' }}>{rec.display}</div>
                {rec.summary && <div style={{ fontSize: 13, color: '#5c5566', marginTop: 4 }}>{rec.summary}</div>}

                <div className="sw-row sw-muted" style={{ marginTop: 8, gap: 14 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Calendar size={12} /> {formatDate(rec.effectiveDate)}
                  </span>
                  <span>{t('recordList.localId')} <code>{rec.sourceRecordId}</code></span>
                  {rec.document?.encounterRef && <span>{t('recordList.encounter')} <code>{rec.document.encounterRef}</code></span>}
                  {rec.performer && <span>{t('recordList.by')} {rec.performer}</span>}
                </div>
              </div>

              <div style={{ textAlign: 'right', minWidth: 120 }}>
                {rec.value && (
                  <div style={{ fontSize: 17, fontWeight: 800, color: '#49265c' }}>
                    {rec.value} {rec.unit || ''}
                  </div>
                )}
                {rec.interpretation && (
                  <span
                    className={`sw-badge ${
                      ['NORMAL', 'normal'].includes(rec.interpretation) ? 'sw-badge-mint' : 'sw-badge-danger'
                    }`}
                    style={{ marginTop: 4 }}
                  >
                    {rec.interpretation}
                  </span>
                )}
                {isDoc && docUrl && (
                  <div className="sw-row" style={{ justifyContent: 'flex-end', marginTop: 8 }} onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="sw-btn sw-btn-primary sw-btn-sm"
                      onClick={() => (onOpenDocument ? onOpenDocument(rec, docUrl) : window.open(docUrl, '_blank'))}
                    >
                      <Eye size={13} /> {isImage ? t('recordList.openImage') : t('recordList.openPdf')}
                    </button>
                    <a
                      className="sw-btn sw-btn-ghost sw-btn-sm"
                      href={`${docUrl}${docUrl.includes('?') ? '&' : '?'}download=1`}
                      title={t('documentViewer.download')}
                      aria-label={t('documentViewer.download')}
                    >
                      <Download size={13} />
                    </a>
                  </div>
                )}
                <div className="sw-muted" style={{ marginTop: 6, fontSize: 11 }}>{rec.sourceSystem}</div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SourceStatusBanner({ sourcesStatus, partialFailure, warnings, onRetry }) {
  const { t, locale } = useI18n();
  if (!sourcesStatus || sourcesStatus.length === 0) return null;
  return (
    <div className="sw-stack" style={{ gap: 10, marginBottom: 4 }}>
      {partialFailure && (
        <div className="sw-alert sw-alert-warn" role="alert">
          <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div style={{ flex: 1 }}>
            <strong>{t('recordList.sourceUnavailableTitle')}</strong> {t('recordList.sourceUnavailableDesc')}
            {warnings?.length > 0 && (
              <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                {warnings.map((w, idx) => <li key={idx}>{w}</li>)}
              </ul>
            )}
          </div>
          {onRetry && (
            <button type="button" className="sw-btn sw-btn-ghost sw-btn-sm" onClick={onRetry}>
              {t('recordList.retry')}
            </button>
          )}
        </div>
      )}
      <div className="sw-row">
        {sourcesStatus.map((s) => {
          const sLabel =
            locale === 'ne' && SOURCE_META[s.sourceCode]
              ? t(`sources.${s.sourceCode}.label`)
              : s.sourceName || (SOURCE_META[s.sourceCode] ? t(`sources.${s.sourceCode}.label`) : s.sourceCode);
          const stLabel = t(`statuses.${s.status}`) !== `statuses.${s.status}` ? t(`statuses.${s.status}`) : s.status;
          return (
            <span
              key={s.sourceCode}
              className={`sw-badge ${
                s.status === 'OK' ? 'sw-badge-mint' : s.status === 'NO_MAPPING' ? 'sw-badge-neutral' : 'sw-badge-danger'
              }`}
            >
              {sLabel}: {stLabel} ({s.recordCount})
            </span>
          );
        })}
      </div>
    </div>
  );
}
