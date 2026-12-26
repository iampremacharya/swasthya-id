import React, { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { useI18n } from '../../i18n/index.jsx';
import { SOURCE_META, api, statusBadgeClass } from '../../services/api.js';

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
  const actionLabel = (action) => {
    const key = `history.actionLabels.${action}`;
    const val = t(key);
    return val !== key ? val : null;
  };

  return (
    <div className="sw-stack">
      <div className="sw-page-header">
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <History size={22} color="#49265c" /> {t('history.patientTitle')}
          </h1>
          <p className="sw-muted" style={{ margin: '4px 0 0' }}>{t('history.patientSubtitle')}</p>
        </div>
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
              logs.map((l) => {
                const readableAction = actionLabel(l.action);
                const hospName = l.source_code && SOURCE_META[l.source_code]
                  ? t(`sources.${l.source_code}.label`)
                  : l.source_code;
                return (
                  <tr key={l.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatDateTime(l.created_at)}</td>
                    <td>
                      {readableAction && <div style={{ fontWeight: 600, color: '#24132f', marginBottom: 2 }}>{readableAction}</div>}
                      <code>{l.action}</code>
                    </td>
                    <td>
                      {l.provider_name
                        ? (
                          <div>
                            <div style={{ fontWeight: 600 }}>{l.provider_name}</div>
                            {l.hospital_name && <div className="sw-muted">{l.hospital_name}</div>}
                          </div>
                        )
                        : t(`roles.${l.actor_role}`) !== `roles.${l.actor_role}`
                          ? t(`roles.${l.actor_role}`)
                          : l.actor_role}
                    </td>
                    <td><span className={`sw-badge ${statusBadgeClass(l.decision)}`}>{statusText(l.decision)}</span></td>
                    <td className="sw-muted">
                      {l.reason_code && <code style={{ marginRight: 6 }}>{l.reason_code}</code>}
                      {l.source_code && <span>{t('common.source')}: {hospName}</span>}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
