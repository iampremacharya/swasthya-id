import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, Clock, Edit3, Phone, ShieldAlert, ShieldCheck, ShieldOff, Trash2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.jsx';
import { api, formatDateTime, statusBadgeClass } from '../../services/api.js';

const EMPTY_CONTACT = { name: '', relationship: '', phone: '', notifyEnabled: false };

function hasStructuredContact(ec) {
  return Boolean(ec && (ec.hasContact ?? (String(ec.name || '').trim() && String(ec.phone || '').trim())));
}

function validateContactForm(form) {
  const name = String(form?.name || '').trim().replace(/\s+/g, ' ');
  const relationship = String(form?.relationship || '').trim().replace(/\s+/g, ' ');
  const phone = String(form?.phone || '').trim().replace(/\s+/g, ' ');
  const digits = phone.replace(/\D/g, '');

  if (!name) return 'Enter the emergency contact name.';
  if (name.length < 2 || name.length > 120) return 'Emergency contact name must be between 2 and 120 characters.';
  if (relationship.length > 60) return 'Relationship must be 60 characters or fewer.';
  if (!phone) return 'Enter a phone number for the emergency contact.';
  if (!/^[+\d][\d\s()-]{6,31}$/.test(phone) || digits.length < 7 || digits.length > 15) {
    return 'Enter a valid phone number (7 to 15 digits).';
  }
  return null;
}

export function EmergencySettingsPage() {
  const { refresh } = useAuth();
  const [settings, setSettings] = useState(null);
  const [history, setHistory] = useState({ requests: [], notifications: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Confirmation modal for toggling Emergency Access preference
  const [pendingTarget, setPendingTarget] = useState(null);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [savingPref, setSavingPref] = useState(false);

  // Optional Emergency Contact state (saved view vs edit form vs remove confirmation)
  const [savedContact, setSavedContact] = useState(null);
  const [contact, setContact] = useState(EMPTY_CONTACT);
  const [isEditingContact, setIsEditingContact] = useState(false);
  const [confirmRemoveContact, setConfirmRemoveContact] = useState(false);
  const [savingContact, setSavingContact] = useState(false);
  const [removingContact, setRemovingContact] = useState(false);
  const [contactError, setContactError] = useState('');
  const [contactNotice, setContactNotice] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [s, h] = await Promise.all([
        api('/api/patients/me/emergency-settings'),
        api('/api/patients/me/emergency-history'),
      ]);
      setSettings(s);
      setHistory(h);
      if (hasStructuredContact(s.emergencyContact)) {
        const current = {
          name: s.emergencyContact.name || '',
          relationship: s.emergencyContact.relationship || '',
          phone: s.emergencyContact.phone || '',
          notifyEnabled: Boolean(s.emergencyContact.notifyEnabled),
          updatedAt: s.emergencyContact.updatedAt || null,
        };
        setSavedContact(current);
        setContact({
          name: current.name,
          relationship: current.relationship,
          phone: current.phone,
          notifyEnabled: current.notifyEnabled,
        });
        setIsEditingContact(false);
      } else {
        setSavedContact(null);
        setContact(EMPTY_CONTACT);
        setIsEditingContact(false);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function openConfirm(targetEnabled) {
    setError('');
    setNotice('');
    setConfirmChecked(false);
    setPendingTarget(targetEnabled);
  }

  async function savePreference() {
    if (pendingTarget === null || !confirmChecked) return;
    setSavingPref(true);
    setError('');
    setNotice('');
    try {
      const res = await api('/api/patients/me/emergency-settings/preference', {
        method: 'PUT',
        body: JSON.stringify({ emergencyAccessEnabled: pendingTarget, confirmChange: true }),
      });
      setPendingTarget(null);
      setConfirmChecked(false);
      await load();
      await refresh();
      setNotice(
        res.emergencyAccessEnabled
          ? 'Emergency Access is now ENABLED for future authorized doctor emergency requests.'
          : `Emergency Access is now DISABLED. All future emergency-profile requests will be denied with no override.${res.revokedActiveSessions ? ` ${res.revokedActiveSessions} active session(s) revoked immediately.` : ''}`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingPref(false);
    }
  }

  async function saveContact(e) {
    e.preventDefault();
    setContactError('');
    setContactNotice('');

    const validationErr = validateContactForm(contact);
    if (validationErr) {
      setContactError(validationErr);
      return;
    }

    const wasEditingExisting = Boolean(savedContact);
    setSavingContact(true);
    try {
      const res = await api('/api/patients/me/emergency-settings/contact', {
        method: 'PUT',
        body: JSON.stringify({
          name: contact.name.trim(),
          relationship: contact.relationship.trim(),
          phone: contact.phone.trim(),
          notifyEnabled: Boolean(contact.notifyEnabled),
        }),
      });
      if (!res || !res.name || !res.phone) {
        throw new Error('Server did not confirm emergency contact persistence.');
      }
      await load();
      setIsEditingContact(false);
      setConfirmRemoveContact(false);
      setContactNotice(wasEditingExisting ? 'Emergency contact updated.' : 'Emergency contact saved.');
    } catch (err) {
      setContactError(err.message || 'Unable to save emergency contact.');
    } finally {
      setSavingContact(false);
    }
  }

  function startEditContact() {
    if (!savedContact) return;
    setContactError('');
    setContactNotice('');
    setConfirmRemoveContact(false);
    setContact({
      name: savedContact.name,
      relationship: savedContact.relationship || '',
      phone: savedContact.phone,
      notifyEnabled: Boolean(savedContact.notifyEnabled),
    });
    setIsEditingContact(true);
  }

  function cancelEditContact() {
    setContactError('');
    setIsEditingContact(false);
    if (savedContact) {
      setContact({
        name: savedContact.name,
        relationship: savedContact.relationship || '',
        phone: savedContact.phone,
        notifyEnabled: Boolean(savedContact.notifyEnabled),
      });
    }
  }

  async function confirmRemoveSavedContact() {
    setContactError('');
    setContactNotice('');
    setRemovingContact(true);
    try {
      const res = await api('/api/patients/me/emergency-settings/contact', {
        method: 'DELETE',
      });
      if (res?.hasContact) {
        throw new Error('Server did not confirm emergency contact removal.');
      }
      setConfirmRemoveContact(false);
      setIsEditingContact(false);
      await load();
      setContactNotice('Emergency contact removed.');
    } catch (err) {
      setContactError(err.message || 'Unable to remove emergency contact.');
    } finally {
      setRemovingContact(false);
    }
  }

  if (loading) return <div className="sw-card">Loading emergency access settings...</div>;

  const enabled = Boolean(settings?.emergencyAccessEnabled);

  return (
    <div className="sw-stack">
      <div>
        <h1 style={{ fontSize: 25 }}>Emergency Access & Optional Contact</h1>
        <p className="sw-muted" style={{ margin: '4px 0 0' }}>
          Account settings for the predefined 5-category emergency profile. Completely separate from regular medical-record sharing consent.
        </p>
      </div>

      {error && <div className="sw-alert sw-alert-danger">{error}</div>}
      {notice && <div className="sw-alert sw-alert-ok">{notice}</div>}

      <div className="sw-card" style={{ borderColor: enabled ? '#62c9b4' : '#e6e0ea', borderWidth: 2 }}>
        <div className="sw-between">
          <div>
            <div className="sw-row" style={{ marginBottom: 6 }}>
              {enabled ? (
                <span className="sw-badge sw-badge-mint"><ShieldCheck size={13} /> EMERGENCY ACCESS ENABLED</span>
              ) : (
                <span className="sw-badge sw-badge-danger"><ShieldOff size={13} /> EMERGENCY ACCESS DISABLED</span>
              )}
              <span className="sw-badge sw-badge-plum"><Clock size={12} /> 30-Minute Session Limit</span>
            </div>
            <h2 style={{ fontSize: 19 }}>Predefined Emergency Profile Access</h2>
            {settings?.emergencyAccessUpdatedAt && (
              <div className="sw-muted" style={{ marginTop: 2 }}>
                Last updated: {formatDateTime(settings.emergencyAccessUpdatedAt)}
              </div>
            )}
          </div>

          <div className="sw-row">
            {enabled ? (
              <button type="button" className="sw-btn sw-btn-danger-outline" onClick={() => openConfirm(false)}>
                <ShieldOff size={15} /> Disable Emergency Access
              </button>
            ) : (
              <button type="button" className="sw-btn sw-btn-mint" onClick={() => openConfirm(true)}>
                <ShieldCheck size={15} /> Enable Emergency Access
              </button>
            )}
          </div>
        </div>

        <div className="sw-grid-2" style={{ marginTop: 18 }}>
          <div style={{ padding: 14, borderRadius: 10, background: '#faf9fc', border: '1px solid #e6e0ea' }}>
            <strong style={{ fontSize: 13, color: '#24132f' }}>Included Categories (One Complete Profile)</strong>
            <p className="sw-muted" style={{ margin: '4px 0 8px', fontSize: 12 }}>
              You enable or disable the entire profile as one choice. Individual categories cannot be turned on or off separately.
            </p>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
              {(settings?.includedCategories || []).map((c) => (
                <li key={c.code} style={{ marginBottom: 3 }}>{c.label}</li>
              ))}
            </ul>
            <p className="sw-muted" style={{ margin: '8px 0 0', fontSize: 12 }}>
              <strong>Never exposed:</strong> complete medical history, general lab reports, all prescriptions, full clinical notes, or unrelated uploaded documents.
            </p>
          </div>

          <div style={{ padding: 14, borderRadius: 10, background: '#faf9fc', border: '1px solid #e6e0ea' }}>
            <strong style={{ fontSize: 13, color: '#24132f' }}>Strict Authorization Rules</strong>
            <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 12.5, color: '#49265c' }}>
              <li style={{ marginBottom: 4 }}><strong>Who can request access:</strong> Only authenticated, authorized doctors (not nurses, lab staff, or admins) at active trusted hospitals who submit an emergency reason and justification.</li>
              <li style={{ marginBottom: 4 }}><strong>30-minute session:</strong> Access starts when authorized and expires automatically on the server after exactly 30 minutes. Refreshing the page does not reset the timer. Each doctor must authenticate separately.</li>
              <li style={{ marginBottom: 4 }}><strong>When Disabled:</strong> Emergency access is strictly denied. No doctor override, emergency-contact OTP override, or administrator bypass exists.</li>
              <li><strong>Audit & alerts:</strong> Every allowed and denied request is recorded in an immutable audit log. You receive a non-sensitive alert whenever access is granted.</li>
            </ul>
          </div>
        </div>
      </div>

      <div className="sw-card">
        <div className="sw-between" style={{ marginBottom: 10 }}>
          <div>
            <h2 style={{ fontSize: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Phone size={18} /> Optional Emergency Contact
            </h2>
            <p className="sw-muted" style={{ margin: '4px 0 0' }}>
              Informational contact and notification preference only. This contact does <strong>not</strong> need a Swasthya ID account, does <strong>not</strong> authenticate doctors, does <strong>not</strong> authorize emergency access, receives <strong>no</strong> medical records, and is not required during emergencies.
            </p>
          </div>
          {savedContact && !isEditingContact && (
            <div className="sw-row">
              <button type="button" className="sw-btn sw-btn-ghost sw-btn-sm" onClick={startEditContact}>
                <Edit3 size={14} /> Edit
              </button>
              <button
                type="button"
                className="sw-btn sw-btn-danger-outline sw-btn-sm"
                onClick={() => {
                  setContactError('');
                  setContactNotice('');
                  setConfirmRemoveContact(true);
                }}
              >
                <Trash2 size={14} /> Remove Contact
              </button>
            </div>
          )}
        </div>

        {contactError && <div className="sw-alert sw-alert-danger" role="alert" style={{ marginBottom: 12 }}>{contactError}</div>}
        {contactNotice && <div className="sw-alert sw-alert-ok" style={{ marginBottom: 12 }}>{contactNotice}</div>}

        {!savedContact && settings?.emergencyContact?.legacyTextNote && (
          <div className="sw-alert sw-alert-info" style={{ marginBottom: 12 }}>
            Legacy registration note on file: <strong>{settings.emergencyContact.legacyTextNote}</strong>. Add structured details below if you want to save an optional emergency contact.
          </div>
        )}

        {savedContact && !isEditingContact ? (
          <div className="sw-stack" style={{ gap: 12 }}>
            <div
              style={{
                padding: 16,
                borderRadius: 10,
                border: '1px solid #d8c3e8',
                background: '#faf7fc',
              }}
            >
              <div className="sw-between" style={{ marginBottom: 10 }}>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700, color: '#24132f' }}>{savedContact.name}</div>
                  {savedContact.relationship && (
                    <div className="sw-muted" style={{ marginTop: 2 }}>
                      Relationship: {savedContact.relationship}
                    </div>
                  )}
                </div>
                <span className={`sw-badge ${savedContact.notifyEnabled ? 'sw-badge-mint' : 'sw-badge-neutral'}`}>
                  <Bell size={12} /> {savedContact.notifyEnabled ? 'Notifications Enabled' : 'Notifications Disabled'}
                </span>
              </div>

              <div className="sw-row" style={{ gap: 16, fontSize: 13.5 }}>
                <span>
                  <Phone size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                  <strong>Phone:</strong> {savedContact.phone}
                </span>
                {savedContact.updatedAt && (
                  <span className="sw-muted">
                    Saved: {formatDateTime(savedContact.updatedAt)}
                  </span>
                )}
              </div>
            </div>

            {confirmRemoveContact && (
              <div className="sw-alert sw-alert-danger" role="alert" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
                <div>
                  <strong>Remove saved emergency contact?</strong>
                  <div style={{ fontSize: 12, marginTop: 2 }}>
                    This removes {savedContact.name} ({savedContact.phone}) and disables emergency-contact notifications.
                  </div>
                </div>
                <div className="sw-row">
                  <button
                    type="button"
                    className="sw-btn sw-btn-ghost sw-btn-sm"
                    disabled={removingContact}
                    onClick={() => setConfirmRemoveContact(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="sw-btn sw-btn-danger sw-btn-sm"
                    disabled={removingContact}
                    onClick={confirmRemoveSavedContact}
                  >
                    {removingContact ? 'Removing...' : 'Confirm Remove'}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={saveContact} noValidate>
            <div className="sw-grid-3">
              <div className="sw-field" style={{ marginBottom: 0 }}>
                <label htmlFor="ec-name">Contact Name *</label>
                <input
                  id="ec-name"
                  value={contact.name}
                  onChange={(e) => setContact({ ...contact, name: e.target.value })}
                  placeholder="e.g. Sunita Shrestha"
                  required
                />
              </div>
              <div className="sw-field" style={{ marginBottom: 0 }}>
                <label htmlFor="ec-rel">Relationship (optional)</label>
                <input
                  id="ec-rel"
                  value={contact.relationship}
                  onChange={(e) => setContact({ ...contact, relationship: e.target.value })}
                  placeholder="e.g. Spouse / Parent / Sibling"
                />
              </div>
              <div className="sw-field" style={{ marginBottom: 0 }}>
                <label htmlFor="ec-phone">Phone Number *</label>
                <input
                  id="ec-phone"
                  value={contact.phone}
                  onChange={(e) => setContact({ ...contact, phone: e.target.value })}
                  placeholder="+977-98XXXXXXXX"
                  required
                />
              </div>
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                marginTop: 14,
                padding: 12,
                borderRadius: 10,
                border: '1px solid #e6e0ea',
                background: contact.notifyEnabled ? '#eaf9f4' : '#faf9fc',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={contact.notifyEnabled}
                onChange={(e) => setContact({ ...contact, notifyEnabled: e.target.checked })}
                style={{ marginTop: 2 }}
              />
              <span style={{ fontSize: 13 }}>
                <strong>Allow emergency-access notifications to this contact</strong>
                <div className="sw-muted" style={{ fontSize: 12 }}>
                  If enabled, they receive a non-sensitive alert (hospital name & access time only — never blood group, allergies, medications, or diagnoses) when emergency access is granted.
                </div>
              </span>
            </label>

            <div className="sw-row" style={{ marginTop: 14 }}>
              <button type="submit" className="sw-btn sw-btn-primary" disabled={savingContact}>
                <CheckCircle2 size={15} /> {savingContact ? 'Saving...' : savedContact ? 'Save Changes' : 'Save Emergency Contact'}
              </button>
              {savedContact && (
                <button type="button" className="sw-btn sw-btn-ghost" disabled={savingContact} onClick={cancelEditContact}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        )}
      </div>

      <div className="sw-grid-2">
        <div className="sw-card">
          <h2 style={{ fontSize: 16, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 7 }}>
            <ShieldAlert size={16} /> Emergency Access Requests (Read-Only)
          </h2>
          {history.requests.length === 0 ? (
            <div className="sw-muted">No emergency access requests recorded.</div>
          ) : (
            <div className="sw-table-wrap">
              <table className="sw-table">
                <thead>
                  <tr><th>Time</th><th>Hospital / Doctor</th><th>Decision</th><th>Session</th></tr>
                </thead>
                <tbody>
                  {history.requests.map((r) => (
                    <tr key={r.id}>
                      <td>{formatDateTime(r.created_at)}</td>
                      <td>
                        <strong>{r.hospital_name || '—'}</strong>
                        <div className="sw-muted">{r.provider_name || ''} · <code>{r.emergency_reason_code}</code></div>
                      </td>
                      <td>
                        <span className={`sw-badge ${statusBadgeClass(r.decision === 'GRANTED' ? 'ALLOWED' : 'DENIED')}`}>
                          {r.decision}
                        </span>
                        {r.denial_reason_code && <div className="sw-muted"><code>{r.denial_reason_code}</code></div>}
                      </td>
                      <td className="sw-muted">
                        {r.session_status ? (
                          <>
                            <span className={`sw-badge ${statusBadgeClass(r.session_status === 'ACTIVE' ? 'AUTHORIZED' : r.session_status)}`}>
                              {r.session_status}
                            </span>
                            <div style={{ fontSize: 11, marginTop: 2 }}>Exp: {formatDateTime(r.expires_at)}</div>
                          </>
                        ) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="sw-card">
          <h2 style={{ fontSize: 16, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 7 }}>
            <Bell size={16} /> Notification Delivery Log
          </h2>
          {history.notifications.length === 0 ? (
            <div className="sw-muted">No emergency notifications dispatched yet.</div>
          ) : (
            <div className="sw-stack" style={{ gap: 8 }}>
              {history.notifications.slice(0, 10).map((n) => (
                <div key={n.id} style={{ padding: 10, borderRadius: 9, border: '1px solid #e6e0ea', background: '#faf9fc' }}>
                  <div className="sw-between">
                    <strong style={{ fontSize: 12.5 }}>
                      {n.recipient_type === 'EMERGENCY_CONTACT' ? 'Emergency Contact' : 'Patient'} · {n.channel}
                    </strong>
                    <span className={`sw-badge ${n.status === 'DELIVERED' || n.status === 'SIMULATED' ? 'sw-badge-mint' : n.status === 'FAILED' ? 'sw-badge-danger' : 'sw-badge-neutral'}`}>
                      {n.status}
                    </span>
                  </div>
                  <div className="sw-muted" style={{ fontSize: 11.5, marginTop: 3 }}>{n.message_preview}</div>
                  <div className="sw-muted" style={{ fontSize: 11, marginTop: 3 }}>
                    {n.destination_masked ? `${n.destination_masked} · ` : ''}{formatDateTime(n.created_at)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {pendingTarget !== null && (
        <div className="sw-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="emg-confirm-title">
          <div className="sw-modal">
            <h2 id="emg-confirm-title" style={{ fontSize: 19, marginBottom: 8 }}>
              Confirm {pendingTarget ? 'Enabling' : 'Disabling'} Emergency Access
            </h2>
            {pendingTarget ? (
              <div className="sw-alert sw-alert-warn" style={{ marginBottom: 14 }}>
                <ShieldAlert size={18} style={{ flexShrink: 0 }} />
                <div>
                  By enabling Emergency Access, authenticated authorized doctors at trusted active hospitals may view your <strong>5-category emergency medical profile</strong> (Blood group, Known allergies, Current medications, Previous major surgeries, Critical conditions) for up to <strong>30 minutes</strong> when they submit an emergency justification. You will be notified and every access is permanently logged.
                </div>
              </div>
            ) : (
              <div className="sw-alert sw-alert-danger" style={{ marginBottom: 14 }}>
                <ShieldOff size={18} style={{ flexShrink: 0 }} />
                <div>
                  By disabling Emergency Access, <strong>all emergency-profile requests will be denied</strong> — including during unconscious or critical emergencies. There is <strong>no doctor override, emergency-contact OTP override, or administrator bypass</strong>. Any currently active emergency session will be revoked immediately.
                </div>
              </div>
            )}

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 9, cursor: 'pointer', marginBottom: 18 }}>
              <input type="checkbox" checked={confirmChecked} onChange={(e) => setConfirmChecked(e.target.checked)} style={{ marginTop: 2 }} />
              <span style={{ fontSize: 13 }}>
                I understand the implications and confirm changing my Emergency Access preference to <strong>{pendingTarget ? 'Enabled' : 'Disabled'}</strong>.
              </span>
            </label>

            <div className="sw-row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="sw-btn sw-btn-ghost" onClick={() => setPendingTarget(null)} disabled={savingPref}>
                Cancel
              </button>
              <button
                type="button"
                className={`sw-btn ${pendingTarget ? 'sw-btn-mint' : 'sw-btn-danger'}`}
                disabled={!confirmChecked || savingPref}
                onClick={savePreference}
              >
                {savingPref ? 'Saving...' : `Confirm ${pendingTarget ? 'Enable' : 'Disable'}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
