import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, RefreshCw, Search, X } from 'lucide-react';
import { DocumentViewerModal } from '../../components/DocumentViewerModal.jsx';
import { RecordList, SourceStatusBanner } from '../../components/RecordList.jsx';
import { useI18n } from '../../i18n/index.jsx';
import { CATEGORY_OPTIONS, SOURCE_META, api } from '../../services/api.js';

export function HealthWalletPage() {
  const { t, locale, formatDateTime } = useI18n();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sourceFilter, setSourceFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [viewerDoc, setViewerDoc] = useState(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ category: 'LAB_REPORT', display: '', value: '', unit: '', summary: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams();
    if (sourceFilter) params.set('source', sourceFilter);
    if (categoryFilter) params.set('category', categoryFilter);
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    try {
      const res = await api(`/api/patients/me/records?${params.toString()}`);
      setData(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [sourceFilter, categoryFilter, dateFrom, dateTo, locale]);

  useEffect(() => {
    load();
  }, [load]);

  async function addSelfRecord(e) {
    e.preventDefault();
    setError('');
    try {
      await api('/api/patients/me/records', { method: 'POST', body: JSON.stringify(form) });
      setForm({ category: 'LAB_REPORT', display: '', value: '', unit: '', summary: '' });
      setShowAdd(false);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  const allRecords = data?.records || [];
  const visibleRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allRecords;
    return allRecords.filter((rec) => {
      const haystack = [
        rec.display,
        rec.summary,
        rec.performer,
        rec.sourceRecordId,
        rec.sourceHospital?.name,
        rec.category,
        rec.resourceType,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [allRecords, searchQuery]);

  const buildPatientDocUrl = (rec) =>
    `/api/patients/me/documents/${encodeURIComponent(rec.sourceHospital.code)}/${encodeURIComponent(rec.document.docId)}/content`;

  const hasFilters = Boolean(sourceFilter || categoryFilter || dateFrom || dateTo || searchQuery);

  return (
    <div className="sw-stack">
      <div className="sw-page-header">
        <div>
          <h1>{t('wallet.title')}</h1>
          <p className="sw-muted" style={{ margin: '4px 0 0' }}>{t('wallet.subtitle')}</p>
        </div>
        <div className="sw-row">
          <button type="button" className="sw-btn sw-btn-ghost sw-btn-sm" onClick={load}>
            <RefreshCw size={14} /> {t('common.refresh')}
          </button>
          <button type="button" className="sw-btn sw-btn-primary sw-btn-sm" onClick={() => setShowAdd((v) => !v)}>
            <Plus size={14} /> {t('wallet.addSelfLog')}
          </button>
        </div>
      </div>

      {showAdd && (
        <form className="sw-card" onSubmit={addSelfRecord}>
          <h3 style={{ marginBottom: 12 }}>{t('wallet.addFormTitle')}</h3>
          <div className="sw-grid-3">
            <div className="sw-field">
              <label>{t('wallet.category')}</label>
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {CATEGORY_OPTIONS.filter((c) => c.code !== 'DOCUMENT').map((c) => (
                  <option key={c.code} value={c.code}>{t(`categories.${c.code}`)}</option>
                ))}
              </select>
            </div>
            <div className="sw-field">
              <label>{t('wallet.titleObservation')}</label>
              <input value={form.display} onChange={(e) => setForm({ ...form, display: e.target.value })} placeholder={t('wallet.titlePlaceholder')} required />
            </div>
            <div className="sw-field">
              <label>{t('wallet.valueAndUnit')}</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} placeholder="72" />
                <input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} placeholder="bpm" style={{ width: 90 }} />
              </div>
            </div>
          </div>
          <div className="sw-field">
            <label>{t('wallet.notesSummary')}</label>
            <input value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} />
          </div>
          <div className="sw-row">
            <button type="submit" className="sw-btn sw-btn-primary sw-btn-sm">{t('wallet.saveToWallet')}</button>
            <button type="button" className="sw-btn sw-btn-ghost sw-btn-sm" onClick={() => setShowAdd(false)}>{t('common.cancel')}</button>
          </div>
        </form>
      )}

      <div className="sw-card sw-stack" style={{ gap: 12 }}>
        <div className="sw-grid-2" style={{ gap: 12 }}>
          <div className="sw-field" style={{ marginBottom: 0 }}>
            <label htmlFor="wf-search">{t('wallet.searchLabel')}</label>
            <div className="sw-input-wrap">
              <input
                id="wf-search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('wallet.searchPlaceholder')}
              />
              {searchQuery ? (
                <button
                  type="button"
                  className="sw-input-icon-btn"
                  onClick={() => setSearchQuery('')}
                  aria-label={t('common.clear')}
                >
                  <X size={14} />
                </button>
              ) : (
                <span className="sw-input-icon-btn" style={{ pointerEvents: 'none' }} aria-hidden="true">
                  <Search size={14} />
                </span>
              )}
            </div>
          </div>

          <div className="sw-grid-2" style={{ gap: 10 }}>
            <div className="sw-field" style={{ marginBottom: 0 }}>
              <label htmlFor="wf-src">{t('wallet.hospitalSource')}</label>
              <select id="wf-src" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
                <option value="">{t('wallet.allSources')}</option>
                {Object.keys(SOURCE_META).map((k) => <option key={k} value={k}>{t(`sources.${k}.label`)}</option>)}
              </select>
            </div>
            <div className="sw-field" style={{ marginBottom: 0 }}>
              <label htmlFor="wf-cat">{t('wallet.recordCategory')}</label>
              <select id="wf-cat" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                <option value="">{t('wallet.allCategories')}</option>
                {CATEGORY_OPTIONS.map((c) => <option key={c.code} value={c.code}>{t(`categories.${c.code}`)}</option>)}
              </select>
            </div>
          </div>
        </div>

        <div className="sw-between" style={{ alignItems: 'flex-end' }}>
          <div className="sw-row">
            <div className="sw-field" style={{ marginBottom: 0, minWidth: 155 }}>
              <label htmlFor="wf-from">{t('wallet.dateFrom')}</label>
              <input id="wf-from" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </div>
            <div className="sw-field" style={{ marginBottom: 0, minWidth: 155 }}>
              <label htmlFor="wf-to">{t('wallet.dateTo')}</label>
              <input id="wf-to" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </div>
            {hasFilters && (
              <button
                type="button"
                className="sw-btn sw-btn-ghost sw-btn-sm"
                style={{ marginTop: 22 }}
                onClick={() => {
                  setSourceFilter('');
                  setCategoryFilter('');
                  setDateFrom('');
                  setDateTo('');
                  setSearchQuery('');
                }}
              >
                {t('common.clear')}
              </button>
            )}
          </div>

          {!loading && data && (
            <div className="sw-muted" style={{ fontWeight: 600 }}>
              {t('wallet.showingCount', { shown: visibleRecords.length, total: allRecords.length })}
            </div>
          )}
        </div>
      </div>

      {error && <div className="sw-alert sw-alert-danger">{error}</div>}
      {data && (
        <SourceStatusBanner
          sourcesStatus={data.sourcesStatus}
          partialFailure={data.partialFailure}
          warnings={data.warnings}
          onRetry={load}
        />
      )}
      {loading ? (
        <div className="sw-card">{t('wallet.loadingRecords')}</div>
      ) : (
        <RecordList
          records={visibleRecords}
          onSelect={(rec) => {
            if (rec.resourceType === 'DocumentReference' && rec.document?.docId) {
              setViewerDoc({ record: rec, url: buildPatientDocUrl(rec) });
            } else {
              setSelectedRecord(rec);
            }
          }}
          documentUrlBuilder={buildPatientDocUrl}
          onOpenDocument={(rec, url) => setViewerDoc({ record: rec, url })}
        />
      )}

      {selectedRecord && (
        <div className="sw-modal-backdrop" onClick={() => setSelectedRecord(null)} role="dialog" aria-modal="true">
          <div className="sw-modal" onClick={(e) => e.stopPropagation()}>
            <div className="sw-between" style={{ marginBottom: 12, paddingBottom: 10, borderBottom: '1px solid #e4dde9' }}>
              <h2 style={{ fontSize: 19 }}>{selectedRecord.display}</h2>
              <button type="button" className="sw-btn sw-btn-ghost sw-btn-sm" onClick={() => setSelectedRecord(null)} aria-label={t('common.close')}>
                <X size={16} />
              </button>
            </div>
            <div className="sw-stack" style={{ gap: 8, fontSize: 13.5 }}>
              <div><strong>{t('wallet.detailSourceOrg')}</strong> {selectedRecord.sourceHospital?.name} (<code>{selectedRecord.sourceHospital?.code}</code>)</div>
              <div><strong>{t('wallet.detailLocalId')}</strong> <code>{selectedRecord.sourceRecordId}</code></div>
              <div><strong>{t('wallet.detailFhirType')}</strong> {selectedRecord.resourceType}</div>
              <div><strong>{t('wallet.detailCategory')}</strong> {t(`categories.${selectedRecord.category}`) !== `categories.${selectedRecord.category}` ? t(`categories.${selectedRecord.category}`) : selectedRecord.category}</div>
              <div><strong>{t('wallet.detailDate')}</strong> {formatDateTime(selectedRecord.effectiveDate)}</div>
              <div><strong>{t('wallet.detailResult')}</strong> {selectedRecord.value ? `${selectedRecord.value} ${selectedRecord.unit || ''}` : t('common.notAvailableDash')}</div>
              <div><strong>{t('wallet.detailPerformer')}</strong> {selectedRecord.performer || t('common.notAvailableDash')}</div>
              <div><strong>{t('wallet.detailSummary')}</strong> {selectedRecord.summary || t('common.notAvailableDash')}</div>
              <div className="sw-alert sw-alert-info">
                <span>
                  {t('wallet.detailProvenancePrefix')}
                  <code>{selectedRecord.sourceSystem}</code>
                  {t('wallet.detailProvenanceSuffix')}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {viewerDoc && (
        <DocumentViewerModal
          record={viewerDoc.record}
          documentUrl={viewerDoc.url}
          onClose={() => setViewerDoc(null)}
        />
      )}
    </div>
  );
}
