import React from 'react';
import { AlertTriangle, Bell, Building2, CheckCircle2, Clock, Phone, ShieldAlert } from 'lucide-react';
import { formatDateTime } from '../services/api.js';

const VERIF_META = {
  LAB_VERIFIED: { label: 'Laboratory Verified', cls: 'sw-badge-mint' },
  CLINICIAN_RECORDED: { label: 'Clinician Recorded', cls: 'sw-badge-plum' },
  SELF_REPORTED: { label: 'Self-Reported (Not Lab-Verified)', cls: 'sw-badge-warn' },
  UNVERIFIED: { label: 'Unverified', cls: 'sw-badge-neutral' },
};

function VerificationBadge({ status }) {
  const m = VERIF_META[status] || VERIF_META.UNVERIFIED;
  return <span className={`sw-badge ${m.cls}`}>{m.label}</span>;
}

function formatRecordDate(val) {
  if (!val) return 'Date not recorded';
  return formatDateTime(val);
}

export function EmergencyProfileView({ profile, emergencyContact = null }) {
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

  return (
    <div className="sw-stack">
      <div className="sw-card">
        <div className="sw-between" style={{ marginBottom: 10 }}>
          <h3 style={{ fontSize: 15, display: 'flex', alignItems: 'center', gap: 7 }}>
            <Building2 size={16} /> Hospital Data Availability
          </h3>
          <span className="sw-muted">Live FHIR R4 Retrieval · Retrieved {formatDateTime(profile.retrievedAt)}</span>
        </div>
        <div className="sw-row" style={{ gap: 8 }}>
          {hospitalsStatus.map((h) => {
            const cls =
              h.status === 'OK'
                ? 'sw-badge-mint'
                : h.status === 'NOT_MAPPED'
                  ? 'sw-badge-neutral'
                  : 'sw-badge-danger';
            return (
              <span key={h.hospitalCode} className={`sw-badge ${cls}`}>
                {h.status === 'OK' ? <CheckCircle2 size={12} /> : h.status === 'NOT_MAPPED' ? null : <AlertTriangle size={12} />}
                {h.hospitalName}: {h.status === 'OK' ? (h.itemCount > 0 ? `ONLINE (${h.itemCount} items)` : 'ONLINE (0 emergency items)') : h.status}
              </span>
            );
          })}
        </div>
        {partialAvailability && (
          <div className="sw-alert sw-alert-warn" role="alert" style={{ marginTop: 12 }}>
            <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
            <div>
              <strong>Partial Data Availability — Hospital Offline</strong>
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
            <strong>Conflicting Clinical Records Detected Across Sources</strong>
            <div style={{ marginTop: 2 }}>
              Do NOT automatically treat the newest value as clinically correct. Review every flagged source hospital, date, and verification status below before making clinical decisions.
            </div>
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
              <h3 style={{ fontSize: 16 }}>{cat.label}</h3>
              {cat.hasConflict ? (
                <span className="sw-badge sw-badge-danger"><AlertTriangle size={12} /> Conflict Detected</span>
              ) : cat.status === 'AVAILABLE' ? (
                <span className="sw-badge sw-badge-mint">Available</span>
              ) : (
                <span className="sw-badge sw-badge-neutral">
                  {cat.status === 'PARTIAL_UNAVAILABLE' ? 'Hospital Offline' : 'Not Recorded'}
                </span>
              )}
            </div>

            {cat.items.length === 0 ? (
              <div style={{ padding: '12px 14px', borderRadius: 9, background: '#f7f8fa', color: '#625b6b', fontStyle: 'italic' }}>
                {cat.displayValue || 'Not recorded'}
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
                            Latest Available
                          </span>
                        )}
                      </div>
                      <VerificationBadge status={item.verificationStatus} />
                    </div>
                    <div className="sw-muted" style={{ marginTop: 5, display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 11.5 }}>
                      <span><Building2 size={11} style={{ verticalAlign: 'middle', marginRight: 3 }} />{item.sourceHospital?.name}</span>
                      <span><Clock size={11} style={{ verticalAlign: 'middle', marginRight: 3 }} />Updated: {formatRecordDate(item.lastUpdated)}</span>
                      <span>Ref: <code>{item.sourceRef || item.recordId}</code></span>
                    </div>
                    {item.performedDate && (
                      <div className="sw-muted" style={{ fontSize: 11.5, marginTop: 2 }}>Performed: {item.performedDate}</div>
                    )}
                    {item.onsetDate && (
                      <div className="sw-muted" style={{ fontSize: 11.5, marginTop: 2 }}>Onset: {item.onsetDate} · Status: {item.clinicalStatus} · Severity: {item.severity}</div>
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
              <Phone size={16} /> Patient Emergency Contact
            </h3>
            <div className="sw-row" style={{ gap: 6 }}>
              <span className={`sw-badge ${emergencyContact.notifyEnabled ? 'sw-badge-mint' : 'sw-badge-neutral'}`}>
                <Bell size={12} /> {emergencyContact.notifyEnabled ? 'Notifications Enabled' : 'Notifications Disabled'}
              </span>
              <span className="sw-badge sw-badge-plum">Informational Only</span>
            </div>
          </div>
          <div className="sw-row" style={{ gap: 18, fontSize: 14 }}>
            <div>
              <strong>Name:</strong> {emergencyContact.name}
            </div>
            {emergencyContact.relationship && (
              <div>
                <strong>Relationship:</strong> {emergencyContact.relationship}
              </div>
            )}
            <div>
              <strong>Phone:</strong> <code>{emergencyContact.phone}</code>
            </div>
          </div>
          <div className="sw-muted" style={{ marginTop: 6, fontSize: 12 }}>
            Provided voluntarily by the patient. This contact cannot authorize access, authenticate providers, or override patient consent.
          </div>
        </div>
      )}

      <div className="sw-alert sw-alert-info" style={{ fontSize: 12 }}>
        <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 1 }} />
        <div>
          <strong>Restricted Emergency Profile Only.</strong> Full medical history, general laboratory reports, completed prescriptions, clinical notes, and uploaded documents are <strong>not</strong> exposed in emergency access.
        </div>
      </div>
    </div>
  );
}
