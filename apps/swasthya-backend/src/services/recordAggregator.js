import { pool } from '../db/pool.js';
import { getMessages } from '../i18n/messages.js';
import { SOURCE_LABELS } from '../utils/constants.js';
import { normalizeLocale } from '../utils/i18n.js';
import { normalizeFhirResource, normalizePlatformRecord } from './fhirNormalizer.js';
import { fetchHospitalFhirRecords } from './hospitalFhirClient.js';

function normalizeDateOnly(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

export async function aggregatePatientRecords({
  patientId,
  swasthyaId,
  sources,
  categories,
  dateFrom = null,
  dateTo = null,
  correlationId = null,
  locale = 'en',
}) {
  const norm = normalizeLocale(locale);
  const srcLabels = getMessages(norm).sourceLabels;
  const fromStr = normalizeDateOnly(dateFrom);
  const toStr = normalizeDateOnly(dateTo);
  const uniqueSources = Array.from(new Set(sources || []));
  const uniqueCategories = Array.from(new Set(categories || []));

  // Load verified hospital mappings from Swasthya ID database ONLY
  const mappingsRes = await pool.query(
    `SELECT h.code AS hospital_code, h.name AS hospital_name, m.external_patient_id, m.mapping_status
     FROM patient_hospital_mappings m
     JOIN hospitals h ON h.id = m.hospital_id
     WHERE m.patient_id = $1 AND m.mapping_status = 'VERIFIED' AND h.status = 'ACTIVE'`,
    [patientId]
  );
  const mappingByCode = new Map();
  for (const row of mappingsRes.rows) {
    mappingByCode.set(row.hospital_code, row);
  }

  const tasks = uniqueSources.map(async (sourceCode) => {
    if (sourceCode === 'swasthya_id') {
      try {
        const res = await pool.query(
          `SELECT local_record_id, resource_type, category, code, display, effective_date, status, value, unit, summary, performer
           FROM platform_records
           WHERE patient_id = $1
             AND (cardinality($2::text[]) = 0 OR category = ANY($2::text[]))
             AND ($3::timestamptz IS NULL OR effective_date >= $3::timestamptz)
             AND ($4::timestamptz IS NULL OR effective_date <= $4::timestamptz)
           ORDER BY effective_date DESC`,
          [
            patientId,
            uniqueCategories,
            fromStr ? `${fromStr}T00:00:00.000Z` : null,
            toStr ? `${toStr}T23:59:59.999Z` : null,
          ]
        );
        const normalized = res.rows.map((r) => normalizePlatformRecord(r, swasthyaId));
        return {
          sourceCode,
          sourceName: srcLabels.swasthya_id || SOURCE_LABELS.swasthya_id,
          status: 'OK',
          recordCount: normalized.length,
          records: normalized,
          message: null,
        };
      } catch (_err) {
        return {
          sourceCode,
          sourceName: srcLabels.swasthya_id || SOURCE_LABELS.swasthya_id,
          status: 'UNAVAILABLE',
          recordCount: 0,
          records: [],
          message:
            norm === 'ne'
              ? 'स्वास्थ्य आईडी प्लेटफर्म अभिलेख सोधपुछ असफल भयो।'
              : 'Swasthya ID platform records query failed.',
        };
      }
    }

    const mapping = mappingByCode.get(sourceCode);
    if (!mapping) {
      const label = srcLabels[sourceCode] || SOURCE_LABELS[sourceCode] || sourceCode;
      return {
        sourceCode,
        sourceName: label,
        status: 'NO_MAPPING',
        recordCount: 0,
        records: [],
        message:
          norm === 'ne'
            ? `${label} का लागि प्रमाणित बिरामी पहिचान लिङ्क फेला परेन।`
            : `No verified patient identity mapping found for ${label}.`,
      };
    }

    const fetched = await fetchHospitalFhirRecords({
      hospitalCode: sourceCode,
      externalPatientId: mapping.external_patient_id,
      categories: uniqueCategories,
      dateFrom: fromStr,
      dateTo: toStr,
      correlationId,
      locale: norm,
    });

    if (!fetched.ok) {
      return {
        sourceCode,
        sourceName: mapping.hospital_name,
        status: fetched.status,
        recordCount: 0,
        records: [],
        message: fetched.message,
      };
    }

    const normalized = fetched.resources
      .map((res) =>
        normalizeFhirResource(res, {
          hospitalCode: sourceCode,
          hospitalName: mapping.hospital_name,
          swasthyaId,
        })
      )
      .filter((rec) => uniqueCategories.length === 0 || uniqueCategories.includes(rec.category));

    return {
      sourceCode,
      sourceName: mapping.hospital_name,
      status: 'OK',
      recordCount: normalized.length,
      records: normalized,
      message: null,
    };
  });

  const outcomes = await Promise.all(tasks);
  const allRecords = [];
  const sourcesStatus = [];
  const warnings = [];
  let unavailableCount = 0;

  for (const outcome of outcomes) {
    allRecords.push(...outcome.records);
    sourcesStatus.push({
      sourceCode: outcome.sourceCode,
      sourceName: outcome.sourceName,
      status: outcome.status,
      recordCount: outcome.recordCount,
      message: outcome.message,
    });
    if (outcome.status === 'UNAVAILABLE' || outcome.status === 'AUTH_NOT_CONFIGURED' || outcome.status === 'NOT_CONFIGURED') {
      unavailableCount += 1;
      warnings.push(outcome.message);
    }
  }

  allRecords.sort((a, b) => {
    const da = a.effectiveDate ? new Date(a.effectiveDate).getTime() : 0;
    const db = b.effectiveDate ? new Date(b.effectiveDate).getTime() : 0;
    return db - da;
  });

  return {
    records: allRecords,
    total: allRecords.length,
    sourcesStatus,
    partialFailure: unavailableCount > 0,
    warnings,
  };
}
