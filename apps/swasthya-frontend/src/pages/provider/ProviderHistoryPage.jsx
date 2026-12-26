import React, { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { useI18n } from '../../i18n/index.jsx';
import { api, statusBadgeClass } from '../../services/api.js';

export function ProviderHistoryPage() {
  const { t, formatDateTime } = useI18n();
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/providers/access-history')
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
            <Activity size={22} color="#1d7f6c" /> {t('history.providerTitle')}
          </h1>
          <p className="sw-muted" style={{ margin: '4px 0 0' }}>{t('history.providerSubtitle')}</p>
        </div>
      </div>

      {error && <div className="sw-alert sw-alert-danger">{error}</div>}

      <div className="sw-card sw-table-wrap">
        <table className="sw-table">
          <thead>
            <tr>
              <th>{t('history.colTime')}</th>
              <th>{t('history.colAction')}</th>
              <th>{t('history.colPatientId')}</th>
              <th>{t('history.colDecision')}</th>
              <th>{t('history.colReasonDetails')}</th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 ? (
              <tr><td colSpan={5} style={{ textAlign: 'center', padding: 24 }}>{t('history.emptyProvider')}</td></tr>
            ) : (
              logs.map((l) => {
                const readableAction = actionLabel(l.action);
                return (
                  <tr key={l.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatDateTime(l.created_at)}</td>
                    <td>
                      {readableAction && <div style={{ fontWeight: 600, color: '#24132f', marginBottom: 2 }}>{readableAction}</div>}
                      <code>{l.action}</code>
                    </td>
                    <td>{l.swasthya_id ? <code>{l.swasthya_id}</code> : t('common.notAvailableDash')}</td>
                    <td><span className={`sw-badge ${statusBadgeClass(l.decision)}`}>{statusText(l.decision)}</span></td>
                    <td className="sw-muted">
                      {l.reason_code ? (
                        <code>{l.reason_code}</code>
                      ) : l.metadata?.totalReturned !== undefined ? (
                        t('history.recordsCount', { count: l.metadata.totalReturned })
                      ) : (
                        t('common.notAvailableDash')
                      )}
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
