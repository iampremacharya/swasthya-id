import React from 'react';
import { Building2, Calendar, FileText, ShieldAlert } from 'lucide-react';
import { CATEGORY_LABEL, SOURCE_META, formatDate } from '../services/api.js';

export function RecordList({ records, onSelect }) {
  if (!records || records.length === 0) {
    return (
      <div className="sw-card sw-empty">
        <FileText size={32} style={{ opacity: 0.4, marginBottom: 8 }} />
        <div>No records match the current scope and filter.</div>
      </div>
    );
  }

  return (
    <div className="sw-stack" style={{ gap: 12 }}>
      {records.map((rec) => {
        const src = SOURCE_META[rec.sourceHospital?.code] || {
          label: rec.sourceHospital?.name || 'Source',
          short: rec.sourceHospital?.code || 'Source',
          badgeClass: 'sw-badge-neutral',
        };
        return (
          <div
            key={rec.id}
            className="sw-card"
            style={{ padding: 16, cursor: onSelect ? 'pointer' : 'default' }}
            onClick={() => onSelect && onSelect(rec)}
          >
            <div className="sw-between">
              <div style={{ flex: 1, minWidth: 220 }}>
                <div className="sw-row" style={{ marginBottom: 6 }}>
                  <span className={`sw-badge ${src.badgeClass}`}>
                    <Building2 size={11} /> {src.short}: {rec.sourceHospital?.name}
                  </span>
                  <span className="sw-badge sw-badge-neutral">{CATEGORY_LABEL[rec.category] || rec.category}</span>
                  <span className="sw-badge sw-badge-neutral">{rec.resourceType}</span>
                </div>
                <div style={{ fontSize: 15.5, fontWeight: 700, color: '#24132f' }}>{rec.display}</div>
                {rec.summary && <div style={{ fontSize: 13, color: '#625b6b', marginTop: 4 }}>{rec.summary}</div>}
                <div className="sw-row sw-muted" style={{ marginTop: 8, gap: 14 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Calendar size={12} /> {formatDate(rec.effectiveDate)}
                  </span>
                  <span>Local ID: <code>{rec.sourceRecordId}</code></span>
                  {rec.performer && <span>By: {rec.performer}</span>}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                {rec.value && (
                  <div style={{ fontSize: 17, fontWeight: 700, color: '#49265c' }}>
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
                <div className="sw-muted" style={{ marginTop: 6, fontSize: 11 }}>{rec.sourceSystem}</div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function SourceStatusBanner({ sourcesStatus, partialFailure, warnings }) {
  if (!sourcesStatus || sourcesStatus.length === 0) return null;
  return (
    <div className="sw-stack" style={{ gap: 10, marginBottom: 16 }}>
      {partialFailure && (
        <div className="sw-alert sw-alert-warn" role="alert">
          <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Partial source availability.</strong> Some approved record sources could not be reached. Records shown below are only from available sources.
            {warnings?.length > 0 && (
              <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                {warnings.map((w, idx) => <li key={idx}>{w}</li>)}
              </ul>
            )}
          </div>
        </div>
      )}
      <div className="sw-row">
        {sourcesStatus.map((s) => (
          <span
            key={s.sourceCode}
            className={`sw-badge ${
              s.status === 'OK' ? 'sw-badge-mint' : s.status === 'NO_MAPPING' ? 'sw-badge-neutral' : 'sw-badge-danger'
            }`}
          >
            {s.sourceName}: {s.status} ({s.recordCount})
          </span>
        ))}
      </div>
    </div>
  );
}
