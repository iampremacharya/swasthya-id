import React, { useEffect } from 'react';
import { Link2, UserPlus, X } from 'lucide-react';

/**
 * RegisterPersonModal creates a new local Hospital B person entry (`HB-*`)
 * with optional Swasthya ID link initiation.
 */
export default function RegisterPersonModal({
  open,
  dobMode,
  regForm,
  regBusy,
  regError,
  onDobModeChange,
  onFormChange,
  onSubmit,
  onClose,
}) {
  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="hb-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="hb-reg-title">
      <div className="hb-modal" onClick={(e) => e.stopPropagation()}>
        <div className="hb-modal-header">
          <div className="hb-modal-title-group">
            <h2 id="hb-reg-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <UserPlus size={18} /> Register New Hospital B Person
            </h2>
            <p className="hb-muted-sm" style={{ marginTop: 4 }}>
              Generates a unique Hospital B person code (<code>HB-*</code>). Duplicate checks prevent repeat entries.
            </p>
          </div>
          <button type="button" className="hb-btn hb-btn-ghost hb-btn-sm" onClick={onClose} aria-label="Close registration modal">
            <X size={15} />
          </button>
        </div>

        {regError && (
          <div className="hb-alert hb-alert-err" role="alert">
            {regError}
          </div>
        )}

        <form onSubmit={onSubmit}>
          <div className="hb-form-section-title">Identity & Contact</div>
          <div className="hb-form-row">
            <div className="hb-field">
              <label htmlFor="hb-reg-given">Given Name *</label>
              <input
                id="hb-reg-given"
                value={regForm.givenName}
                onChange={(e) => onFormChange({ ...regForm, givenName: e.target.value })}
                required
              />
            </div>
            <div className="hb-field">
              <label htmlFor="hb-reg-family">Family Name *</label>
              <input
                id="hb-reg-family"
                value={regForm.familyName}
                onChange={(e) => onFormChange({ ...regForm, familyName: e.target.value })}
                required
              />
            </div>
            <div className="hb-field">
              <label htmlFor="hb-reg-gender">Gender *</label>
              <select
                id="hb-reg-gender"
                value={regForm.genderCode}
                onChange={(e) => onFormChange({ ...regForm, genderCode: e.target.value })}
              >
                <option value="male">male</option>
                <option value="female">female</option>
                <option value="other">other</option>
                <option value="unknown">unknown</option>
              </select>
            </div>
          </div>

          <div className="hb-form-row">
            <div className="hb-field">
              <div className="hb-field-label-row">
                <label>{dobMode === 'dob' ? 'Birth Date *' : 'Age (Years) *'}</label>
                <div className="hb-segmented">
                  <button type="button" className={dobMode === 'dob' ? 'active' : ''} onClick={() => onDobModeChange('dob')}>
                    DOB
                  </button>
                  <button type="button" className={dobMode === 'age' ? 'active' : ''} onClick={() => onDobModeChange('age')}>
                    Age
                  </button>
                </div>
              </div>
              {dobMode === 'dob' ? (
                <input
                  type="date"
                  value={regForm.birthDate}
                  onChange={(e) => onFormChange({ ...regForm, birthDate: e.target.value })}
                  required
                />
              ) : (
                <input
                  type="number"
                  min="0"
                  max="125"
                  value={regForm.ageYears}
                  onChange={(e) => onFormChange({ ...regForm, ageYears: e.target.value })}
                  placeholder="Age in years"
                  required
                />
              )}
            </div>
            <div className="hb-field">
              <label htmlFor="hb-reg-mobile">Mobile Number</label>
              <input
                id="hb-reg-mobile"
                value={regForm.contactMobile}
                onChange={(e) => onFormChange({ ...regForm, contactMobile: e.target.value })}
                placeholder="+977-98..."
              />
            </div>
            <div className="hb-field">
              <label htmlFor="hb-reg-city">City / Area</label>
              <input
                id="hb-reg-city"
                value={regForm.cityArea}
                onChange={(e) => onFormChange({ ...regForm, cityArea: e.target.value })}
              />
            </div>
          </div>

          <div className="hb-form-section-title">Clinical Baseline & Address</div>
          <div className="hb-form-row">
            <div className="hb-field">
              <label htmlFor="hb-reg-abo">ABO Group</label>
              <input
                id="hb-reg-abo"
                value={regForm.aboGroup}
                onChange={(e) => onFormChange({ ...regForm, aboGroup: e.target.value })}
                placeholder="e.g. O+"
              />
            </div>
            <div className="hb-field">
              <label htmlFor="hb-reg-risk">Risk Flags (comma-separated)</label>
              <input
                id="hb-reg-risk"
                value={regForm.riskFlags}
                onChange={(e) => onFormChange({ ...regForm, riskFlags: e.target.value })}
                placeholder="e.g. asthma, diabetes"
              />
            </div>
            <div className="hb-field">
              <label htmlFor="hb-reg-emg">Emergency Contact</label>
              <input
                id="hb-reg-emg"
                value={regForm.emergencyContact}
                onChange={(e) => onFormChange({ ...regForm, emergencyContact: e.target.value })}
              />
            </div>
          </div>

          <div className="hb-field">
            <label htmlFor="hb-reg-addr">Postal Address</label>
            <input
              id="hb-reg-addr"
              value={regForm.postalAddress}
              onChange={(e) => onFormChange({ ...regForm, postalAddress: e.target.value })}
            />
          </div>

          <div className="hb-reg-swasthya-box">
            <div className="hb-field" style={{ marginBottom: 6 }}>
              <label htmlFor="hb-reg-sw" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Link2 size={14} /> Optional Swasthya ID
              </label>
              <input
                id="hb-reg-sw"
                value={regForm.swasthyaId}
                onChange={(e) => onFormChange({ ...regForm, swasthyaId: e.target.value })}
                placeholder="e.g. SW-10001 (leave blank if patient does not have one)"
              />
            </div>
            <div className="hb-muted-sm">
              Creates a <strong>PENDING</strong> linking request only; never auto-verifies ownership or grants record-sharing consent.
            </div>
          </div>

          <div className="hb-modal-footer">
            <button type="button" className="hb-btn hb-btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="hb-btn hb-btn-teal" disabled={regBusy}>
              {regBusy ? 'Registering...' : 'Register Person'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
