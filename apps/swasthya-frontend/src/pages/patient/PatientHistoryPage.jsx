import React, { useEffect, useState } from 'react';
import { useI18n } from '../../i18n/index.jsx';
import { api, statusBadgeClass } from '../../services/api.js';

export function PatientHistoryPage() {
  const { t, formatDateTime } = useI18n();
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/patients/me/access-history')
      .then(setLogs)
      .catch((err) => setError(err.message));
  }, []);

  const statusText = (s) => (t(`statuses.${s}`) !== `statuses.${s}` ? t(`statuses.${s}`) : s);

  return (
    <div className="sw-stack">
      <div>
        <h1 style={{ fontSize: 25 }}>{t('history.patientTitle')}</h1>
        <p className="sw-muted" style={{ margin: '4px 0 0' }}>{t('history.patientSubtitle')}</p>
      </div>
      {error && <div className="sw-alert sw-alert-danger">{error}</div>}
      <div className="sw-card sw-table-wrap">
        <table className="sw-table">
          <thead>
            <tr>
              <th>{t('history.colTime')}</th>
              <th>{t('history.colAction')}</th>
              <th>{t('history.colActorOrg')}</th>
              <th>{t('history.colDecision')}</th>
              <th>{t('history.colReasonDetails')}</th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 ? (
              <tr><td colSpan={5} style={{ textAlign: 'center', padding: 24 }}>{t('history.emptyPatient')}</td></tr>
            ) : (
              logs.map((l) => (
                <tr key={l.id}>
                  <td>{formatDateTime(l.created_at)}</td>
                  <td><code>{l.action}</code></td>
                  <td>
                    {l.provider_name
                      ? `${l.provider_name} (${l.hospital_name || ''})`
                      : t(`roles.${l.actor_role}`) !== `roles.${l.actor_role}`
                        ? t(`roles.${l.actor_role}`)
                        : l.actor_role}
                  </td>
                  <td><span className={`sw-badge ${statusBadgeClass(l.decision)}`}>{statusText(l.decision)}</span></td>
                  <td className="sw-muted">
                    {l.reason_code && <code>{l.reason_code}</code>}{' '}
                    {l.source_code && <span>{t('common.source')}: {l.source_code}</span>}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
