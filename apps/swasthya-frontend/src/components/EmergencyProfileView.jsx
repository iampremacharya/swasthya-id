import React from 'react';
import { AlertTriangle, Bell, Building2, CheckCircle2, Clock, Phone, ShieldAlert } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { SOURCE_META } from '../services/api.js';

const VERIF_CLS = {
  LAB_VERIFIED: 'sw-badge-mint',
  CLINICIAN_RECORDED: 'sw-badge-plum',
  SELF_REPORTED: 'sw-badge-warn',
  UNVERIFIED: 'sw-badge-neutral',
};

function VerificationBadge({ status, t }) {
  const cls = VERIF_CLS[status] || VERIF_CLS.UNVERIFIED;
  const label = t(`emergencyView.verification.${status}`) !== `emergencyView.verification.${status}`
    ? t(`emergencyView.verification.${status}`)
    : t('emergencyView.verification.UNVERIFIED');
  return <span className={`sw-badge ${cls}`}>{label}</span>;
}

export function EmergencyProfileView({ profile, emergencyContact = null }) {
  const { t, formatDateTime } = useI18n();
  if (!profile || !profile.categories) return null;

  const hasSavedContact = Boolean(emergencyContact && emergencyContact.name && emergencyContact.phone);

  const { categories, hospitalsStatus = [], partialAvailability, warnings = [], hasAnyConflict } = profile;
  const ordered = [
    categories.bloodGroup,
    categories.allergies,
    categories.currentMedications,
    categories.previousMajorSurgeries,
    categories.criticalMedicalConditions,
  ].filter(Boolean);

  const formatRecordDate = (val) => {
    if (!val) return t('emergencyView.dateNotRecorded');
    return formatDateTime(val);
  };

  return (
    <div className="sw-stack">
      <div className="sw-card">
        <div className="sw-between" style={{ marginBottom: 10 }}>
          <h3 style={{ fontSize: 15, display: 'flex', alignItems: 'center', gap: 7 }}>
            <Building2 size={16} /> {t('emergencyView.availabilityTitle')}
          </h3>
          <span className="sw-muted">{t('emergencyView.liveRetrieval', { time: formatDateTime(profile.retrievedAt) })}</span>
        </div>
        <div className="sw-row" style={{ gap: 8 }}>
          {hospitalsStatus.map((h) => {
            const cls =
              h.status === 'OK'
                ? 'sw-badge-mint'
                : h.status === 'NOT_MAPPED'
                  ? 'sw-badge-neutral'
                  : 'sw-badge-danger';
            const hLabel = SOURCE_META[h.hospitalCode] ? t(`sources.${h.hospitalCode}.label`) : h.hospitalName;
            return (
              <span key={h.hospitalCode} className={`sw-badge ${cls}`}>
                {h.status === 'OK' ? <CheckCircle2 size={12} /> : h.status === 'NOT_MAPPED' ? null : <AlertTriangle size={12} />}
                {hLabel}:{' '}
                {h.status === 'OK'
                  ? h.itemCount > 0
                    ? t('emergencyView.onlineItems', { count: h.itemCount })
                    : t('emergencyView.onlineZeroItems')
                  : t(`statuses.${h.status}`) !== `statuses.${h.status}`
                    ? t(`statuses.${h.status}`)
                    : h.status}
              </span>
            );
          })}
        </div>
        {partialAvailability && (
          <div className="sw-alert sw-alert-warn" role="alert" style={{ marginTop: 12 }}>
            <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong>{t('emergencyView.partialTitle')}</strong>
              {warnings.map((w, i) => (
                <div key={i} style={{ marginTop: 3 }}>{w}</div>
              ))}
            </div>
          </div>
        )}
      </div>

      {hasAnyConflict && (
        <div className="sw-alert sw-alert-danger" role="alert">
          <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong>{t('emergencyView.conflictTitle')}</strong>
            <div style={{ marginTop: 2 }}>{t('emergencyView.conflictDesc')}</div>
          </div>
        </div>
      )}

      <div className="sw-grid-2">
        {ordered.map((cat) => (
          <div
            key={cat.category}
            className="sw-card"
            style={{
              borderColor: cat.hasConflict ? '#b4233b' : '#e6e0ea',
              borderWidth: cat.hasConflict ? 2 : 1,
            }}
          >
            <div className="sw-between" style={{ marginBottom: 8 }}>
              <h3 style={{ fontSize: 16 }}>
                {t(`emergencyView.categories.${cat.category}`) !== `emergencyView.categories.${cat.category}`
                  ? t(`emergencyView.categories.${cat.category}`)
                  : cat.label}
              </h3>
              {cat.hasConflict ? (
                <span className="sw-badge sw-badge-danger"><AlertTriangle size={12} /> {t('emergencyView.conflictDetectedBadge')}</span>
              ) : cat.status === 'AVAILABLE' ? (
                <span className="sw-badge sw-badge-mint">{t('emergencyView.availableBadge')}</span>
              ) : (
                <span className="sw-badge sw-badge-neutral">
                  {cat.status === 'PARTIAL_UNAVAILABLE'
                    ? t('emergencyView.hospitalOfflineBadge')
                    : t('emergencyView.notRecordedBadge')}
                </span>
              )}
            </div>

            {cat.items.length === 0 ? (
              <div style={{ padding: '12px 14px', borderRadius: 9, background: '#f7f8fa', color: '#625b6b', fontStyle: 'italic' }}>
                {cat.displayValue || t('emergencyView.notRecordedText')}
              </div>
            ) : (
              <div className="sw-stack" style={{ gap: 10 }}>
                {cat.hasConflict && cat.conflictSummary && (
                  <div className="sw-alert sw-alert-warn" role="alert" style={{ padding: '8px 10px', fontSize: 12 }}>
                    <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 2 }} />
                    <div>{cat.conflictSummary}</div>
                  </div>
                )}
                {cat.items.map((item, idx) => (
                  <div
                    key={item.id || idx}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 9,
                      border: idx === 0 ? '1px solid #d8c3e8' : '1px solid #e6e0ea',
                      background: idx === 0 ? '#faf7fc' : '#ffffff',
                    }}
                  >
                    <div className="sw-between" style={{ gap: 8 }}>
                      <div style={{ fontWeight: 700, fontSize: 14.5, color: '#24132f' }}>
                        {item.displayValue}
                        {idx === 0 && cat.items.length > 1 && (
                          <span className="sw-badge sw-badge-plum" style={{ marginLeft: 8, fontSize: 10.5 }}>
                            {t('emergencyView.latestAvailableBadge')}
                          </span>
                        )}
                      </div>
                      <VerificationBadge status={item.verificationStatus} t={t} />
                    </div>
                    <div className="sw-muted" style={{ marginTop: 5, display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 11.5 }}>
                      <span>
                        <Building2 size={11} style={{ verticalAlign: 'middle', marginRight: 3 }} />
                        {SOURCE_META[item.sourceHospital?.code]
                          ? t(`sources.${item.sourceHospital.code}.label`)
                          : item.sourceHospital?.name}
                      </span>
                      <span><Clock size={11} style={{ verticalAlign: 'middle', marginRight: 3 }} />{t('emergencyView.updatedLabel')} {formatRecordDate(item.lastUpdated)}</span>
                      <span>{t('emergencyView.refLabel')} <code>{item.sourceRef || item.recordId}</code></span>
                    </div>
                    {item.performedDate && (
                      <div className="sw-muted" style={{ fontSize: 11.5, marginTop: 2 }}>{t('emergencyView.performedLabel')} {item.performedDate}</div>
                    )}
                    {item.onsetDate && (
                      <div className="sw-muted" style={{ fontSize: 11.5, marginTop: 2 }}>
                        {t('emergencyView.onsetLine', { onset: item.onsetDate, status: item.clinicalStatus, severity: item.severity })}
                      </div>
                    )}
                    {item.detail && (
                      <div className="sw-muted" style={{ fontSize: 11.5, marginTop: 2 }}>{item.detail}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {hasSavedContact && (
        <div className="sw-card" style={{ borderColor: '#d8c3e8' }}>
          <div className="sw-between" style={{ marginBottom: 8 }}>
            <h3 style={{ fontSize: 16, display: 'flex', alignItems: 'center', gap: 7 }}>
              <Phone size={16} /> {t('emergencyView.contactTitle')}
            </h3>
            <div className="sw-row" style={{ gap: 6 }}>
              <span className={`sw-badge ${emergencyContact.notifyEnabled ? 'sw-badge-mint' : 'sw-badge-neutral'}`}>
                <Bell size={12} /> {emergencyContact.notifyEnabled ? t('emergencySettings.notifEnabled') : t('emergencySettings.notifDisabled')}
              </span>
              <span className="sw-badge sw-badge-plum">{t('emergencyView.informationalOnly')}</span>
            </div>
          </div>
          <div className="sw-row" style={{ gap: 18, fontSize: 14 }}>
            <div>
              <strong>{t('emergencyView.contactName')}</strong> {emergencyContact.name}
            </div>
            {emergencyContact.relationship && (
              <div>
                <strong>{t('emergencyView.contactRelationship')}</strong> {emergencyContact.relationship}
              </div>
            )}
            <div>
              <strong>{t('emergencyView.contactPhone')}</strong> <code>{emergencyContact.phone}</code>
            </div>
          </div>
          <div className="sw-muted" style={{ marginTop: 6, fontSize: 12 }}>
            {t('emergencyView.contactFooter')}
          </div>
        </div>
      )}

      <div className="sw-alert sw-alert-info" style={{ fontSize: 12 }}>
        <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 1 }} />
        <div>
          <strong>{t('emergencyView.restrictedTitle')}</strong> {t('emergencyView.restrictedDesc')}
        </div>
      </div>
    </div>
  );
}
