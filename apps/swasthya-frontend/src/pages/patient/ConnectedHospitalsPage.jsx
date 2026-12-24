import React, { useEffect, useState } from 'react';
import { Building2, CheckCircle2, Database } from 'lucide-react';
import { api, formatDateTime } from '../../services/api.js';

export function ConnectedHospitalsPage() {
  const [hospitals, setHospitals] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/patients/me/hospitals')
      .then(setHospitals)
      .catch((err) => setError(err.message));
  }, []);

  return (
    <div className="sw-stack">
      <div>
        <h1 style={{ fontSize: 25 }}>Connected Hospitals & Identity Mappings</h1>
        <p className="sw-muted" style={{ margin: '4px 0 0' }}>
          Swasthya ID links your identity using explicit, verified mappings — never by name matching alone.
        </p>
      </div>
      {error && <div className="sw-alert sw-alert-danger">{error}</div>}
      <div className="sw-grid-2">
        {hospitals.map((h) => (
          <div className="sw-card" key={h.code}>
            <div className="sw-between" style={{ marginBottom: 10 }}>
              <div className="sw-row">
                <Building2 size={20} color="#49265c" />
                <div>
                  <h2 style={{ fontSize: 17 }}>{h.name}</h2>
                  <div className="sw-muted">{h.city}</div>
                </div>
              </div>
              <span className={`sw-badge ${h.connected ? 'sw-badge-mint' : 'sw-badge-neutral'}`}>
                {h.connected ? <><CheckCircle2 size={12} /> Verified</> : 'Not Linked'}
              </span>
            </div>
            <div style={{ fontSize: 13, color: '#625b6b' }}>
              <div><Database size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />Integration Mode: <code>{h.integrationMode}</code></div>
              <div style={{ marginTop: 6 }}>
                Local Patient ID: {h.localPatientId ? <code>{h.localPatientId}</code> : 'No mapping on file'}
              </div>
              {h.verifiedAt && <div className="sw-muted" style={{ marginTop: 4 }}>Verified: {formatDateTime(h.verifiedAt)}</div>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
