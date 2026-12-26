import React, { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, Clock, Edit3, Phone, ShieldAlert, ShieldCheck, ShieldOff, Trash2 } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { api, statusBadgeClass } from '../../services/api.js';

const EMPTY_CONTACT = { name: '', relationship: '', phone: '', notifyEnabled: false };

function hasStructuredContact(ec) {
  return Boolean(ec && (ec.hasContact ?? (String(ec.name || '').trim() && String(ec.phone || '').trim())));
}

function validateContactForm(form, t) {
  const name = String(form?.name || '').trim().replace(/\s+/g, ' ');
  const relationship = String(form?.relationship || '').trim().replace(/\s+/g, ' ');
  const phone = String(form?.phone || '').trim().replace(/\s+/g, ' ');
  const digits = phone.replace(/\D/g, '');

  if (!name) return t('emergencySettings.errNameRequired');
  if (name.length < 2 || name.length > 120) return t('emergencySettings.errNameLength');
  if (relationship.length > 60) return t('emergencySettings.errRelLength');
  if (!phone) return t('emergencySettings.errPhoneRequired');
  if (!/^[+\d][\d\s()-]{6,31}$/.test(phone) || digits.length < 7 || digits.length > 15) {
    return t('emergencySettings.errPhoneInvalid');
  }
  return null;
}

export function EmergencySettingsPage() {
  const { refresh } = useAuth();
  const { t, locale, formatDateTime, renderNotification } = useI18n();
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
  }, [locale]);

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
          ? t('emergencySettings.enabledNotice')
          : `${t('emergencySettings.disabledNotice')}${res.revokedActiveSessions ? t('emergencySettings.disabledRevokedSuffix', { count: res.revokedActiveSessions }) : ''}`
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

    const validationErr = validateContactForm(contact, t);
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
        throw new Error(t('emergencySettings.errPersistContact'));
      }
      await load();
      setIsEditingContact(false);
      setConfirmRemoveContact(false);
      setContactNotice(wasEditingExisting ? t('emergencySettings.contactUpdated') : t('emergencySettings.contactSaved'));
    } catch (err) {
      setContactError(err.message || t('emergencySettings.errSaveContact'));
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
        throw new Error(t('emergencySettings.errRemoveConfirm'));
      }
      setConfirmRemoveContact(false);
      setIsEditingContact(false);
      await load();
      setContactNotice(t('emergencySettings.contactRemoved'));
    } catch (err) {
      setContactError(err.message || t('emergencySettings.errRemoveContact'));
    } finally {
      setRemovingContact(false);
    }
  }

  if (loading) return <div className="sw-card">{t('emergencySettings.loading')}</div>;

  const enabled = Boolean(settings?.emergencyAccessEnabled);
  const statusText = (s) => (t(`statuses.${s}`) !== `statuses.${s}` ? t(`statuses.${s}`) : s);

  return (
    <div className="sw-stack">
      <div>
        <h1 style={{ fontSize: 25 }}>{t('emergencySettings.title')}</h1>
        <p className="sw-muted" style={{ margin: '4px 0 0' }}>{t('emergencySettings.subtitle')}</p>
      </div>

      <div className="sw-alert sw-alert-info">
        <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} />
        <div>
          <strong>{t('emergencySettings.distinctionTitle')}</strong>
          <div style={{ marginTop: 2 }}>{t('emergencySettings.distinctionBody')}</div>
        </div>
      </div>

      {error && <div className="sw-alert sw-alert-danger">{error}</div>}
      {notice && <div className="sw-alert sw-alert-ok">{notice}</div>}

      <div className="sw-card" style={{ borderColor: enabled ? '#62c9b4' : '#e6e0ea', borderWidth: 2 }}>
        <div className="sw-between">
          <div>
            <div className="sw-row" style={{ marginBottom: 6 }}>
              {enabled ? (
                <span className="sw-badge sw-badge-mint"><ShieldCheck size={13} /> {t('emergencySettings.enabledBadge')}</span>
              ) : (
                <span className="sw-badge sw-badge-danger"><ShieldOff size={13} /> {t('emergencySettings.disabledBadge')}</span>
              )}
              <span className="sw-badge sw-badge-plum"><Clock size={12} /> {t('emergencySettings.sessionLimitBadge')}</span>
            </div>
            <h2 style={{ fontSize: 19 }}>{t('emergencySettings.sectionTitle')}</h2>
            {settings?.emergencyAccessUpdatedAt && (
              <div className="sw-muted" style={{ marginTop: 2 }}>
                {t('emergencySettings.lastUpdated')} {formatDateTime(settings.emergencyAccessUpdatedAt)}
              </div>
            )}
          </div>

          <div className="sw-row">
            {enabled ? (
              <button type="button" className="sw-btn sw-btn-danger-outline" onClick={() => openConfirm(false)}>
                <ShieldOff size={15} /> {t('emergencySettings.disableBtn')}
              </button>
            ) : (
              <button type="button" className="sw-btn sw-btn-mint" onClick={() => openConfirm(true)}>
                <ShieldCheck size={15} /> {t('emergencySettings.enableBtn')}
              </button>
            )}
          </div>
        </div>

        <div className="sw-grid-2" style={{ marginTop: 18 }}>
          <div style={{ padding: 14, borderRadius: 10, background: '#faf9fc', border: '1px solid #e6e0ea' }}>
            <strong style={{ fontSize: 13, color: '#24132f' }}>{t('emergencySettings.includedTitle')}</strong>
            <p className="sw-muted" style={{ margin: '4px 0 8px', fontSize: 12 }}>
              {t('emergencySettings.includedDesc')}
            </p>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
              {(settings?.includedCategories || []).map((c) => (
                <li key={c.code} style={{ marginBottom: 3 }}>{c.label}</li>
              ))}
            </ul>
            <p className="sw-muted" style={{ margin: '8px 0 0', fontSize: 12 }}>
              <strong>{t('emergencySettings.neverExposedLabel')}</strong>
              {t('emergencySettings.neverExposedText')}
            </p>
          </div>

          <div style={{ padding: 14, borderRadius: 10, background: '#faf9fc', border: '1px solid #e6e0ea' }}>
            <strong style={{ fontSize: 13, color: '#24132f' }}>{t('emergencySettings.rulesTitle')}</strong>
            <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 12.5, color: '#49265c' }}>
              <li style={{ marginBottom: 4 }}><strong>{t('emergencySettings.rule1Lead')}</strong>{t('emergencySettings.rule1Text')}</li>
              <li style={{ marginBottom: 4 }}><strong>{t('emergencySettings.rule2Lead')}</strong>{t('emergencySettings.rule2Text')}</li>
              <li style={{ marginBottom: 4 }}><strong>{t('emergencySettings.rule3Lead')}</strong>{t('emergencySettings.rule3Text')}</li>
              <li><strong>{t('emergencySettings.rule4Lead')}</strong>{t('emergencySettings.rule4Text')}</li>
            </ul>
          </div>
        </div>
      </div>

      <div className="sw-card">
        <div className="sw-between" style={{ marginBottom: 10 }}>
          <div>
            <h2 style={{ fontSize: 18, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Phone size={18} /> {t('emergencySettings.contactTitle')}
            </h2>
            <p className="sw-muted" style={{ margin: '4px 0 0' }}>
              {t('emergencySettings.contactDescPrefix')}
              <strong>{t('emergencySettings.contactDescNot1')}</strong>
              {t('emergencySettings.contactDescMid1')}
              <strong>{t('emergencySettings.contactDescNot1')}</strong>
              {t('emergencySettings.contactDescMid2')}
              <strong>{t('emergencySettings.contactDescNot1')}</strong>
              {t('emergencySettings.contactDescMid3')}
              <strong>{t('emergencySettings.contactDescNo')}</strong>
              {t('emergencySettings.contactDescSuffix')}
            </p>
          </div>
          {savedContact && !isEditingContact && (
            <div className="sw-row">
              <button type="button" className="sw-btn sw-btn-ghost sw-btn-sm" onClick={startEditContact}>
                <Edit3 size={14} /> {t('common.edit')}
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
                <Trash2 size={14} /> {t('emergencySettings.removeContactBtn')}
              </button>
            </div>
          )}
        </div>

        {contactError && <div className="sw-alert sw-alert-danger" role="alert" style={{ marginBottom: 12 }}>{contactError}</div>}
        {contactNotice && <div className="sw-alert sw-alert-ok" style={{ marginBottom: 12 }}>{contactNotice}</div>}

        {!savedContact && settings?.emergencyContact?.legacyTextNote && (
          <div className="sw-alert sw-alert-info" style={{ marginBottom: 12 }}>
            <div>
              {t('emergencySettings.legacyNotePrefix')}
              <strong>{settings.emergencyContact.legacyTextNote}</strong>
              {t('emergencySettings.legacyNoteSuffix')}
            </div>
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
                      {t('emergencySettings.relationshipLabel', { rel: savedContact.relationship })}
                    </div>
                  )}
                </div>
                <span className={`sw-badge ${savedContact.notifyEnabled ? 'sw-badge-mint' : 'sw-badge-neutral'}`}>
                  <Bell size={12} /> {savedContact.notifyEnabled ? t('emergencySettings.notifEnabled') : t('emergencySettings.notifDisabled')}
                </span>
              </div>

              <div className="sw-row" style={{ gap: 16, fontSize: 13.5 }}>
                <span>
                  <Phone size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                  <strong>{t('emergencySettings.phoneLabel')}</strong> {savedContact.phone}
                </span>
                {savedContact.updatedAt && (
                  <span className="sw-muted">
                    {t('emergencySettings.savedLabel')} {formatDateTime(savedContact.updatedAt)}
                  </span>
                )}
              </div>
            </div>

            {confirmRemoveContact && (
              <div className="sw-alert sw-alert-danger" role="alert" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap' }}>
                <div>
                  <strong>{t('emergencySettings.removeConfirmTitle')}</strong>
                  <div style={{ fontSize: 12, marginTop: 2 }}>
                    {t('emergencySettings.removeConfirmDesc', { name: savedContact.name, phone: savedContact.phone })}
                  </div>
                </div>
                <div className="sw-row">
                  <button
                    type="button"
                    className="sw-btn sw-btn-ghost sw-btn-sm"
                    disabled={removingContact}
                    onClick={() => setConfirmRemoveContact(false)}
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="button"
                    className="sw-btn sw-btn-danger sw-btn-sm"
                    disabled={removingContact}
                    onClick={confirmRemoveSavedContact}
                  >
                    {removingContact ? t('emergencySettings.removing') : t('emergencySettings.confirmRemove')}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={saveContact} noValidate>
            <div className="sw-grid-3">
              <div className="sw-field" style={{ marginBottom: 0 }}>
                <label htmlFor="ec-name">{t('emergencySettings.contactNameLabel')}</label>
                <input
                  id="ec-name"
                  value={contact.name}
                  onChange={(e) => setContact({ ...contact, name: e.target.value })}
                  placeholder={t('emergencySettings.contactNamePlaceholder')}
                  required
                />
              </div>
              <div className="sw-field" style={{ marginBottom: 0 }}>
                <label htmlFor="ec-rel">{t('emergencySettings.contactRelLabel')}</label>
                <input
                  id="ec-rel"
                  value={contact.relationship}
                  onChange={(e) => setContact({ ...contact, relationship: e.target.value })}
                  placeholder={t('emergencySettings.contactRelPlaceholder')}
                />
              </div>
              <div className="sw-field" style={{ marginBottom: 0 }}>
                <label htmlFor="ec-phone">{t('emergencySettings.contactPhoneLabel')}</label>
                <input
                  id="ec-phone"
                  value={contact.phone}
                  onChange={(e) => setContact({ ...contact, phone: e.target.value })}
                  placeholder={t('emergencySettings.contactPhonePlaceholder')}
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
                <strong>{t('emergencySettings.allowNotifLabel')}</strong>
                <div className="sw-muted" style={{ fontSize: 12 }}>
                  {t('emergencySettings.allowNotifDesc')}
                </div>
              </span>
            </label>

            <div className="sw-row" style={{ marginTop: 14 }}>
              <button type="submit" className="sw-btn sw-btn-primary" disabled={savingContact}>
                <CheckCircle2 size={15} /> {savingContact ? t('emergencySettings.saving') : savedContact ? t('emergencySettings.saveChanges') : t('emergencySettings.saveContact')}
              </button>
              {savedContact && (
                <button type="button" className="sw-btn sw-btn-ghost" disabled={savingContact} onClick={cancelEditContact}>
                  {t('common.cancel')}
                </button>
              )}
            </div>
          </form>
        )}
      </div>

      <div className="sw-grid-2">
        <div className="sw-card">
          <h2 style={{ fontSize: 16, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 7 }}>
            <ShieldAlert size={16} /> {t('emergencySettings.reqTableTitle')}
          </h2>
          {history.requests.length === 0 ? (
            <div className="sw-muted">{t('emergencySettings.noRequests')}</div>
          ) : (
            <div className="sw-table-wrap">
              <table className="sw-table">
                <thead>
                  <tr>
                    <th>{t('emergencySettings.colTime')}</th>
                    <th>{t('emergencySettings.colHospitalDoctor')}</th>
                    <th>{t('emergencySettings.colDecision')}</th>
                    <th>{t('emergencySettings.colSession')}</th>
                  </tr>
                </thead>
                <tbody>
                  {history.requests.map((r) => (
                    <tr key={r.id}>
                      <td>{formatDateTime(r.created_at)}</td>
                      <td>
                        <strong>{r.hospital_name || t('common.notAvailableDash')}</strong>
                        <div className="sw-muted">{r.provider_name || ''} · <code>{r.emergency_reason_code}</code></div>
                      </td>
                      <td>
                        <span className={`sw-badge ${statusBadgeClass(r.decision === 'GRANTED' ? 'ALLOWED' : 'DENIED')}`}>
                          {statusText(r.decision)}
                        </span>
                        {r.denial_reason_code && <div className="sw-muted"><code>{r.denial_reason_code}</code></div>}
                      </td>
                      <td className="sw-muted">
                        {r.session_status ? (
                          <>
                            <span className={`sw-badge ${statusBadgeClass(r.session_status === 'ACTIVE' ? 'AUTHORIZED' : r.session_status)}`}>
                              {statusText(r.session_status)}
                            </span>
                            <div style={{ fontSize: 11, marginTop: 2 }}>{t('emergencySettings.expPrefix', { time: formatDateTime(r.expires_at) })}</div>
                          </>
                        ) : t('common.notAvailableDash')}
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
            <Bell size={16} /> {t('emergencySettings.notifLogTitle')}
          </h2>
          {history.notifications.length === 0 ? (
            <div className="sw-muted">{t('emergencySettings.noNotifs')}</div>
          ) : (
            <div className="sw-stack" style={{ gap: 8 }}>
              {history.notifications.slice(0, 10).map((n) => {
                const rendered = renderNotification(n);
                return (
                  <div key={n.id} style={{ padding: 10, borderRadius: 9, border: '1px solid #e6e0ea', background: '#faf9fc' }}>
                    <div className="sw-between">
                      <strong style={{ fontSize: 12.5 }}>
                        {n.recipient_type === 'EMERGENCY_CONTACT' ? t('emergencySettings.recipientEmergencyContact') : t('emergencySettings.recipientPatient')} ·{' '}
                        {t(`channels.${n.channel}`) !== `channels.${n.channel}` ? t(`channels.${n.channel}`) : n.channel}
                      </strong>
                      <span className={`sw-badge ${n.status === 'DELIVERED' || n.status === 'SIMULATED' ? 'sw-badge-mint' : n.status === 'FAILED' ? 'sw-badge-danger' : 'sw-badge-neutral'}`}>
                        {statusText(n.status)}
                      </span>
                    </div>
                    <div className="sw-muted" style={{ fontSize: 11.5, marginTop: 3 }}>{rendered.message}</div>
                    <div className="sw-muted" style={{ fontSize: 11, marginTop: 3 }}>
                      {n.destination_masked ? `${n.destination_masked} · ` : ''}{formatDateTime(n.created_at)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {pendingTarget !== null && (
        <div className="sw-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="emg-confirm-title">
          <div className="sw-modal">
            <h2 id="emg-confirm-title" style={{ fontSize: 19, marginBottom: 8 }}>
              {pendingTarget ? t('emergencySettings.modalEnableTitle') : t('emergencySettings.modalDisableTitle')}
            </h2>
            {pendingTarget ? (
              <div className="sw-alert sw-alert-warn" style={{ marginBottom: 14 }}>
                <ShieldAlert size={18} style={{ flexShrink: 0 }} />
                <div>{t('emergencySettings.modalEnableDesc')}</div>
              </div>
            ) : (
              <div className="sw-alert sw-alert-danger" style={{ marginBottom: 14 }}>
                <ShieldOff size={18} style={{ flexShrink: 0 }} />
                <div>{t('emergencySettings.modalDisableDesc')}</div>
              </div>
            )}

            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 9, cursor: 'pointer', marginBottom: 18 }}>
              <input type="checkbox" checked={confirmChecked} onChange={(e) => setConfirmChecked(e.target.checked)} style={{ marginTop: 2 }} />
              <span style={{ fontSize: 13 }}>
                {t('emergencySettings.modalConfirmCheck')}
                <strong>{pendingTarget ? t('common.enabled') : t('common.disabled')}</strong>.
              </span>
            </label>

            <div className="sw-row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="sw-btn sw-btn-ghost" onClick={() => setPendingTarget(null)} disabled={savingPref}>
                {t('common.cancel')}
              </button>
              <button
                type="button"
                className={`sw-btn ${pendingTarget ? 'sw-btn-mint' : 'sw-btn-danger'}`}
                disabled={!confirmChecked || savingPref}
                onClick={savePreference}
              >
                {savingPref ? t('emergencySettings.saving') : pendingTarget ? t('emergencySettings.confirmEnableBtn') : t('emergencySettings.confirmDisableBtn')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
