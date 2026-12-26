import React, { useEffect } from 'react';
import { Link2, UserPlus, X } from 'lucide-react';

/**
 * RegisterPatientModal captures local Hospital A demographic and baseline clinical details,
 * with optional Swasthya ID link initiation.
 */
export default function RegisterPatientModal({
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
    <div className="ha-modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="ha-reg-title">
      <div className="ha-modal" onClick={(e) => e.stopPropagation()}>
        <div className="ha-modal-header">
          <div className="ha-modal-title-group">
            <h2 id="ha-reg-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <UserPlus size={18} /> Register New Hospital A Patient
            </h2>
            <p className="ha-muted-sm" style={{ marginTop: 4 }}>
              Assigns a unique Hospital A MRN (<code>HA-*</code>). Duplicate checks protect against repeat entries.
            </p>
          </div>
          <button type="button" className="ha-btn ha-btn-ghost ha-btn-sm" onClick={onClose} aria-label="Close registration modal">
            <X size={16} />
          </button>
        </div>

        {regError && (
          <div className="ha-alert ha-alert-err" role="alert">
            {regError}
          </div>
        )}

        <form onSubmit={onSubmit}>
          <div className="ha-form-section-title">Demographics & Contact</div>
          <div className="ha-form-grid">
            <div className="ha-field">
              <label htmlFor="ha-reg-name">Full Name *</label>
              <input
                id="ha-reg-name"
                value={regForm.fullName}
                onChange={(e) => onFormChange({ ...regForm, fullName: e.target.value })}
                placeholder="Patient full name"
                required
              />
            </div>

            <div className="ha-field">
              <label htmlFor="ha-reg-sex">Sex *</label>
              <select
                id="ha-reg-sex"
                value={regForm.sex}
                onChange={(e) => onFormChange({ ...regForm, sex: e.target.value })}
              >
                <option value="M">Male (M)</option>
                <option value="F">Female (F)</option>
                <option value="O">Other (O)</option>
              </select>
            </div>

            <div className="ha-field">
              <div className="ha-field-label-row">
                <label>{dobMode === 'dob' ? 'Date of Birth *' : 'Age (Years) *'}</label>
                <div className="ha-segmented">
                  <button
                    type="button"
                    className={dobMode === 'dob' ? 'active' : ''}
                    onClick={() => onDobModeChange('dob')}
                  >
                    DOB
                  </button>
                  <button
                    type="button"
                    className={dobMode === 'age' ? 'active' : ''}
                    onClick={() => onDobModeChange('age')}
                  >
                    Age
                  </button>
                </div>
              </div>
              {dobMode === 'dob' ? (
                <input
                  type="date"
                  value={regForm.dob}
                  onChange={(e) => onFormChange({ ...regForm, dob: e.target.value })}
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
          </div>

          <div className="ha-form-grid">
            <div className="ha-field">
              <label htmlFor="ha-reg-phone">Phone Number</label>
              <input
                id="ha-reg-phone"
                value={regForm.phoneNumber}
                onChange={(e) => onFormChange({ ...regForm, phoneNumber: e.target.value })}
                placeholder="+977-98..."
              />
            </div>
            <div className="ha-field">
              <label htmlFor="ha-reg-district">District</label>
              <input
                id="ha-reg-district"
                value={regForm.district}
                onChange={(e) => onFormChange({ ...regForm, district: e.target.value })}
              />
            </div>
            <div className="ha-field">
              <label htmlFor="ha-reg-muni">Municipality / Ward</label>
              <input
                id="ha-reg-muni"
                value={regForm.municipality}
                onChange={(e) => onFormChange({ ...regForm, municipality: e.target.value })}
              />
            </div>
          </div>

          <div className="ha-field">
            <label htmlFor="ha-reg-addr">Address Line</label>
            <input
              id="ha-reg-addr"
              value={regForm.addressLine}
              onChange={(e) => onFormChange({ ...regForm, addressLine: e.target.value })}
              placeholder="Ward, tole, or street address"
            />
          </div>

          <div className="ha-form-section-title">Clinical Baseline</div>
          <div className="ha-form-grid">
            <div className="ha-field">
              <label htmlFor="ha-reg-blood">Blood Group</label>
              <input
                id="ha-reg-blood"
                value={regForm.bloodType}
                onChange={(e) => onFormChange({ ...regForm, bloodType: e.target.value })}
                placeholder="e.g. O+"
              />
            </div>
            <div className="ha-field">
              <label htmlFor="ha-reg-allergy">Known Allergies</label>
              <input
                id="ha-reg-allergy"
                value={regForm.allergiesText}
                onChange={(e) => onFormChange({ ...regForm, allergiesText: e.target.value })}
                placeholder="None known"
              />
            </div>
            <div className="ha-field">
              <label htmlFor="ha-reg-emg">Emergency Contact</label>
              <input
                id="ha-reg-emg"
                value={regForm.emergencyContact}
                onChange={(e) => onFormChange({ ...regForm, emergencyContact: e.target.value })}
                placeholder="Name / phone"
              />
            </div>
          </div>

          <div className="ha-reg-swasthya-box">
            <div className="ha-field" style={{ marginBottom: 6 }}>
              <label htmlFor="ha-reg-sw" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Link2 size={14} /> Optional Swasthya ID
              </label>
              <input
                id="ha-reg-sw"
                value={regForm.swasthyaId}
                onChange={(e) => onFormChange({ ...regForm, swasthyaId: e.target.value })}
                placeholder="e.g. SW-10001 (leave blank if patient does not have one)"
              />
            </div>
            <div className="ha-muted-sm">
              Entering a Swasthya ID creates a <strong>PENDING</strong> linking request that the patient must confirm. It never grants automatic verification or record-sharing consent.
            </div>
          </div>

          <div className="ha-modal-footer">
            <button type="button" className="ha-btn ha-btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="ha-btn ha-btn-primary" disabled={regBusy}>
              {regBusy ? 'Registering...' : 'Register Patient'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
