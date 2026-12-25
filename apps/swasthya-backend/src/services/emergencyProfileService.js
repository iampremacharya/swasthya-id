import { EMERGENCY_CATEGORIES, SOURCE_LABELS, VERIFICATION_RANK } from '../utils/constants.js';
import { fetchHospitalEmergencyProfile } from './hospitalFhirClient.js';

function findTag(meta, system) {
  if (!meta || !Array.isArray(meta.tag)) return null;
  return meta.tag.find((t) => t.system === system)?.code || null;
}

function normalizeBloodGroup(val) {
  const s = String(val || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!s || s === 'UNKNOWN' || s === 'N/A') return null;
  return s;
}

function normalizeTextKey(val) {
  return String(val || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function isNoneKnownAllergy(text) {
  const n = normalizeTextKey(text);
  return (
    n === 'none' ||
    n === 'none known' ||
    n === 'nkda' ||
    n === 'nka' ||
    n === 'no known allergies' ||
    n === 'no known drug allergies'
  );
}

function extractDrugBaseKey(text) {
  const cleaned = normalizeTextKey(text);
  if (!cleaned) return '';
  return cleaned.split(' ')[0];
}

function toTimestampMs(iso) {
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

// Sort latest available record first; tie-break by verification rank (LAB_VERIFIED > CLINICIAN_RECORDED > SELF_REPORTED > UNVERIFIED).
// Records with explicit timestamps always precede records with unknown dates.
export function compareEmergencyRecency(a, b) {
  const ta = toTimestampMs(a.lastUpdated);
  const tb = toTimestampMs(b.lastUpdated);
  if (ta !== tb) return tb - ta;
  const va = VERIFICATION_RANK[a.verificationStatus] || 0;
  const vb = VERIFICATION_RANK[b.verificationStatus] || 0;
  return vb - va;
}

// Extract strictly allowed emergency-profile records from a FHIR R4 Bundle resource list.
// Explicitly drops unrelated resource types (DiagnosticReport, DocumentReference, Encounter, non-blood-group Labs).
export function extractEmergencyItemsFromFhirResources(resources, { hospitalCode, hospitalName }) {
  const extracted = {
    BLOOD_GROUP: [],
    ALLERGIES: [],
    CURRENT_MEDICATIONS: [],
    PREVIOUS_MAJOR_SURGERIES: [],
    CRITICAL_MEDICAL_CONDITIONS: [],
  };

  for (const r of resources || []) {
    if (!r || typeof r !== 'object') continue;
    const categoryTag = findTag(r.meta, 'urn:swasthya:emergency-category');
    const localRecordId = findTag(r.meta, 'urn:swasthya:local-record-id') || r.id || 'unknown';
    const verificationStatus = findTag(r.meta, 'urn:swasthya:verification-status') || 'UNVERIFIED';
    const sourceRef = findTag(r.meta, 'urn:swasthya:source-ref') || `${hospitalCode}:${r.resourceType}:${localRecordId}`;
    const lastUpdated = r.meta?.lastUpdated || null;
    const sourceHospital = {
      code: hospitalCode,
      name: hospitalName || SOURCE_LABELS[hospitalCode] || hospitalCode,
    };

    if (r.resourceType === 'Observation' && categoryTag === 'BLOOD_GROUP') {
      const value = normalizeBloodGroup(r.valueString);
      if (!value) continue;
      extracted.BLOOD_GROUP.push({
        id: `${hospitalCode}:BLOOD_GROUP:${localRecordId}`,
        category: 'BLOOD_GROUP',
        value,
        displayValue: value,
        detail: null,
        sourceHospital,
        lastUpdated: lastUpdated || r.effectiveDateTime || null,
        verificationStatus,
        sourceRef,
        recordId: localRecordId,
      });
    } else if (r.resourceType === 'AllergyIntolerance' && categoryTag === 'ALLERGIES') {
      const text = String(r.code?.text || '').trim();
      if (!text) continue;
      extracted.ALLERGIES.push({
        id: `${hospitalCode}:ALLERGIES:${localRecordId}`,
        category: 'ALLERGIES',
        value: text,
        displayValue: text,
        normalizedKey: normalizeTextKey(text),
        isNoneKnown: isNoneKnownAllergy(text),
        detail: r.verificationStatus?.coding?.[0]?.code || null,
        sourceHospital,
        lastUpdated: lastUpdated || r.recordedDate || null,
        verificationStatus,
        sourceRef,
        recordId: localRecordId,
      });
    } else if (r.resourceType === 'MedicationStatement' && categoryTag === 'CURRENT_MEDICATIONS' && r.status === 'active') {
      const medName = String(r.medicationCodeableConcept?.text || '').trim();
      if (!medName) continue;
      const dosage = String(r.dosage?.[0]?.text || '').trim() || null;
      extracted.CURRENT_MEDICATIONS.push({
        id: `${hospitalCode}:CURRENT_MEDICATIONS:${localRecordId}`,
        category: 'CURRENT_MEDICATIONS',
        value: medName,
        displayValue: dosage ? `${medName} — ${dosage}` : medName,
        dosage,
        drugBaseKey: extractDrugBaseKey(medName),
        code: r.medicationCodeableConcept?.coding?.[0]?.code || null,
        sourceHospital,
        lastUpdated: lastUpdated || r.effectiveDateTime || null,
        verificationStatus,
        sourceRef,
        recordId: localRecordId,
      });
    } else if (r.resourceType === 'Procedure' && categoryTag === 'PREVIOUS_MAJOR_SURGERIES') {
      const procName = String(r.code?.text || '').trim();
      if (!procName) continue;
      extracted.PREVIOUS_MAJOR_SURGERIES.push({
        id: `${hospitalCode}:PREVIOUS_MAJOR_SURGERIES:${localRecordId}`,
        category: 'PREVIOUS_MAJOR_SURGERIES',
        value: procName,
        displayValue: procName,
        code: r.code?.coding?.[0]?.code || null,
        performedDate: r.performedDateTime ? String(r.performedDateTime).slice(0, 10) : null,
        detail: r.performer?.[0]?.actor?.display ? `Surgeon: ${r.performer[0].actor.display}` : null,
        sourceHospital,
        lastUpdated: lastUpdated || r.performedDateTime || null,
        verificationStatus,
        sourceRef,
        recordId: localRecordId,
      });
    } else if (r.resourceType === 'Condition' && categoryTag === 'CRITICAL_MEDICAL_CONDITIONS') {
      const label = String(r.code?.text || '').trim();
      if (!label) continue;
      extracted.CRITICAL_MEDICAL_CONDITIONS.push({
        id: `${hospitalCode}:CRITICAL_MEDICAL_CONDITIONS:${localRecordId}`,
        category: 'CRITICAL_MEDICAL_CONDITIONS',
        value: label,
        displayValue: label,
        code: r.code?.coding?.[0]?.code || null,
        severity: r.severity?.text || 'CRITICAL',
        clinicalStatus: r.clinicalStatus?.coding?.[0]?.code || 'active',
        onsetDate: r.onsetDateTime ? String(r.onsetDateTime).slice(0, 10) : null,
        sourceHospital,
        lastUpdated: lastUpdated || r.onsetDateTime || null,
        verificationStatus,
        sourceRef,
        recordId: localRecordId,
      });
    }
  }

  return extracted;
}

// Pure conflict-resolution & latest-record builder for unit testing and production retrieval.
export function buildPredefinedEmergencyProfile({
  buckets,
  hospitalsStatus,
  mappedHospitalCount,
}) {
  const unavailableHospitals = hospitalsStatus.filter((h) => h.status === 'UNAVAILABLE' || h.status === 'NOT_CONFIGURED' || h.status === 'AUTH_NOT_CONFIGURED');
  const partialAvailability = unavailableHospitals.length > 0;

  // 1. Blood group
  const bgSorted = [...buckets.BLOOD_GROUP].sort(compareEmergencyRecency);
  const distinctBgValues = Array.from(new Set(bgSorted.map((r) => r.value)));
  const bgHasConflict = distinctBgValues.length > 1;
  const bloodGroup = {
    category: 'BLOOD_GROUP',
    label: 'Blood Group',
    status: bgSorted.length > 0 ? 'AVAILABLE' : partialAvailability ? 'PARTIAL_UNAVAILABLE' : 'NOT_RECORDED',
    displayValue: bgSorted.length > 0 ? bgSorted[0].value : partialAvailability ? 'Not available (mapped hospital offline)' : 'Not recorded',
    primary: bgSorted[0] || null,
    items: bgSorted,
    hasConflict: bgHasConflict,
    conflictSummary: bgHasConflict
      ? `Conflicting blood group records detected across sources (${bgSorted
          .map((r) => `${r.sourceHospital.name}: ${r.value}`)
          .join(' vs ')}). Do NOT assume the newest record is clinically correct — confirm before transfusion.`
      : null,
    conflictingRecords: bgHasConflict ? bgSorted.slice(1) : [],
  };

  // 2. Known allergies
  const algSorted = [...buckets.ALLERGIES].sort(compareEmergencyRecency);
  const hasNoneKnown = algSorted.some((r) => r.isNoneKnown);
  const activeAllergies = algSorted.filter((r) => !r.isNoneKnown);
  const distinctActiveKeys = Array.from(new Set(activeAllergies.map((r) => r.normalizedKey)));
  const distinctAllergyHospitals = Array.from(new Set(algSorted.map((r) => r.sourceHospital.code)));
  // Critical conflict if one source reports "None known" while another reports an actual allergy,
  // or if multiple sources report differing allergy entries.
  const algCriticalConflict = hasNoneKnown && activeAllergies.length > 0;
  const algDiffAcrossSources = distinctAllergyHospitals.length > 1 && distinctActiveKeys.length > 1;
  const algHasConflict = algCriticalConflict || algDiffAcrossSources;

  const allergies = {
    category: 'ALLERGIES',
    label: 'Known Allergies',
    status: algSorted.length > 0 ? 'AVAILABLE' : partialAvailability ? 'PARTIAL_UNAVAILABLE' : 'NOT_RECORDED',
    displayValue: algSorted.length > 0 ? algSorted[0].displayValue : partialAvailability ? 'Not available (mapped hospital offline)' : 'Not recorded',
    primary: algSorted[0] || null,
    items: algSorted,
    hasConflict: algHasConflict,
    conflictSummary: algCriticalConflict
      ? 'Conflicting allergy status: one source reports "None known" while another reports an active allergy. Treat allergies cautiously and verify clinically.'
      : algDiffAcrossSources
        ? 'Different allergy records exist across sources. Review every listed item and its verification status.'
        : null,
    conflictingRecords: algHasConflict ? algSorted.slice(1) : [],
  };

  // 3. Current medications (active only)
  const medSorted = [...buckets.CURRENT_MEDICATIONS].sort(compareEmergencyRecency);
  const byDrug = new Map();
  for (const m of medSorted) {
    if (!m.drugBaseKey) continue;
    if (!byDrug.has(m.drugBaseKey)) byDrug.set(m.drugBaseKey, []);
    byDrug.get(m.drugBaseKey).push(m);
  }
  const medConflicts = [];
  for (const [, group] of byDrug.entries()) {
    const distinctDosages = Array.from(new Set(group.map((g) => normalizeTextKey(g.dosage || g.value))));
    const distinctHosp = Array.from(new Set(group.map((g) => g.sourceHospital.code)));
    if (distinctDosages.length > 1 && distinctHosp.length > 1) {
      medConflicts.push(...group);
    }
  }
  const medHasConflict = medConflicts.length > 0;
  const currentMedications = {
    category: 'CURRENT_MEDICATIONS',
    label: 'Current Medications',
    status: medSorted.length > 0 ? 'AVAILABLE' : partialAvailability ? 'PARTIAL_UNAVAILABLE' : 'NOT_RECORDED',
    displayValue:
      medSorted.length > 0
        ? medSorted.map((m) => m.value).join(', ')
        : partialAvailability
          ? 'Not available (mapped hospital offline)'
          : 'Not recorded',
    primary: medSorted[0] || null,
    items: medSorted,
    hasConflict: medHasConflict,
    conflictSummary: medHasConflict
      ? 'Conflicting dosage or frequency records detected for the same medication across hospitals. Reconcile before administering.'
      : null,
    conflictingRecords: medHasConflict ? medConflicts : [],
  };

  // 4. Previous major surgeries
  const surgSorted = [...buckets.PREVIOUS_MAJOR_SURGERIES].sort(compareEmergencyRecency);
  const surgByCode = new Map();
  for (const s of surgSorted) {
    const key = normalizeTextKey(s.value);
    if (!surgByCode.has(key)) surgByCode.set(key, []);
    surgByCode.get(key).push(s);
  }
  const surgConflicts = [];
  for (const [, group] of surgByCode.entries()) {
    const distinctDates = Array.from(new Set(group.map((g) => g.performedDate || 'unknown')));
    const distinctHosp = Array.from(new Set(group.map((g) => g.sourceHospital.code)));
    if (distinctDates.length > 1 && distinctHosp.length > 1) {
      surgConflicts.push(...group);
    }
  }
  const surgHasConflict = surgConflicts.length > 0;
  const previousMajorSurgeries = {
    category: 'PREVIOUS_MAJOR_SURGERIES',
    label: 'Previous Major Surgeries',
    status: surgSorted.length > 0 ? 'AVAILABLE' : partialAvailability ? 'PARTIAL_UNAVAILABLE' : 'NOT_RECORDED',
    displayValue:
      surgSorted.length > 0
        ? surgSorted.map((s) => s.value).join(', ')
        : partialAvailability
          ? 'Not available (mapped hospital offline)'
          : 'Not recorded',
    primary: surgSorted[0] || null,
    items: surgSorted,
    hasConflict: surgHasConflict,
    conflictSummary: surgHasConflict
      ? 'Conflicting dates recorded across hospitals for the same surgical procedure.'
      : null,
    conflictingRecords: surgHasConflict ? surgConflicts : [],
  };

  // 5. Critical medical conditions
  const condSorted = [...buckets.CRITICAL_MEDICAL_CONDITIONS].sort(compareEmergencyRecency);
  const condByKey = new Map();
  for (const c of condSorted) {
    const key = normalizeTextKey(c.value);
    if (!condByKey.has(key)) condByKey.set(key, []);
    condByKey.get(key).push(c);
  }
  const condConflicts = [];
  for (const [, group] of condByKey.entries()) {
    const distinctStates = Array.from(new Set(group.map((g) => `${g.clinicalStatus}:${g.severity}`)));
    const distinctHosp = Array.from(new Set(group.map((g) => g.sourceHospital.code)));
    if (distinctStates.length > 1 && distinctHosp.length > 1) {
      condConflicts.push(...group);
    }
  }
  const condHasConflict = condConflicts.length > 0;
  const criticalMedicalConditions = {
    category: 'CRITICAL_MEDICAL_CONDITIONS',
    label: 'Critical Medical Conditions',
    status: condSorted.length > 0 ? 'AVAILABLE' : partialAvailability ? 'PARTIAL_UNAVAILABLE' : 'NOT_RECORDED',
    displayValue:
      condSorted.length > 0
        ? condSorted.map((c) => c.value).join(', ')
        : partialAvailability
          ? 'Not available (mapped hospital offline)'
          : 'Not recorded',
    primary: condSorted[0] || null,
    items: condSorted,
    hasConflict: condHasConflict,
    conflictSummary: condHasConflict
      ? 'Conflicting severity or clinical status recorded across hospitals for the same critical condition.'
      : null,
    conflictingRecords: condHasConflict ? condConflicts : [],
  };

  const categories = {
    bloodGroup,
    allergies,
    currentMedications,
    previousMajorSurgeries,
    criticalMedicalConditions,
  };

  const conflictCategories = Object.values(categories)
    .filter((c) => c.hasConflict)
    .map((c) => c.category);

  return {
    profileSchema: 'swasthya-emergency-profile-v1',
    includedCategories: EMERGENCY_CATEGORIES,
    categories,
    hasAnyConflict: conflictCategories.length > 0,
    conflictCategories,
    hospitalsStatus,
    mappedHospitalCount,
    partialAvailability,
    warnings: unavailableHospitals.map(
      (h) =>
        `${h.hospitalName} is unavailable. Do NOT assume this hospital has no records; existing records may be missing from this view.`
    ),
    retrievedAt: new Date().toISOString(),
  };
}

// Live multi-hospital emergency-profile retrieval (never caches clinical data centrally).
export async function retrieveLiveEmergencyProfile(
  { patient, db, correlationId, fetcher = fetchHospitalEmergencyProfile }
) {
  // Load active hospitals & verified mappings for this patient
  const hospRes = await db.query(
    `SELECT h.id, h.code, h.name, h.city, m.external_patient_id, m.mapping_status
     FROM hospitals h
     LEFT JOIN patient_hospital_mappings m
       ON m.hospital_id = h.id AND m.patient_id = $1 AND m.mapping_status = 'VERIFIED'
     WHERE h.status = 'ACTIVE'
     ORDER BY h.code ASC`,
    [patient.id]
  );

  const buckets = {
    BLOOD_GROUP: [],
    ALLERGIES: [],
    CURRENT_MEDICATIONS: [],
    PREVIOUS_MAJOR_SURGERIES: [],
    CRITICAL_MEDICAL_CONDITIONS: [],
  };

  // Optional central self-reported blood group (strictly SELF_REPORTED — never LAB_VERIFIED!)
  // Do NOT use patients.updated_at because unrelated profile/settings edits bump updated_at.
  const selfBg = normalizeBloodGroup(patient.blood_group);
  if (selfBg) {
    buckets.BLOOD_GROUP.push({
      id: `swasthya_id:BLOOD_GROUP:profile-${patient.swasthya_id}`,
      category: 'BLOOD_GROUP',
      value: selfBg,
      displayValue: selfBg,
      detail: 'Entered during Swasthya ID registration (self-reported)',
      sourceHospital: { code: 'swasthya_id', name: SOURCE_LABELS.swasthya_id },
      lastUpdated: null,
      verificationStatus: 'SELF_REPORTED',
      sourceRef: `patients:${patient.swasthya_id}#blood_group`,
      recordId: `profile-${patient.swasthya_id}`,
    });
  }

  // Optional central self-reported allergy records ONLY (explicitly allergy-coded; never general BP/vaccine/lab wallet logs)
  const selfAlgRes = await db.query(
    `SELECT local_record_id, code, display, effective_date, value, performer
     FROM platform_records
     WHERE patient_id = $1 AND (code ILIKE 'SYN-ALLERG%' OR code ILIKE '%ALLERGY%')
     ORDER BY effective_date DESC`,
    [patient.id]
  );
  for (const row of selfAlgRes.rows) {
    buckets.ALLERGIES.push({
      id: `swasthya_id:ALLERGIES:${row.local_record_id}`,
      category: 'ALLERGIES',
      value: row.display,
      displayValue: row.value ? `${row.display} (${row.value})` : row.display,
      normalizedKey: normalizeTextKey(row.display),
      isNoneKnown: isNoneKnownAllergy(row.display),
      detail: row.performer || 'Self-reported in Swasthya ID wallet',
      sourceHospital: { code: 'swasthya_id', name: SOURCE_LABELS.swasthya_id },
      lastUpdated: row.effective_date ? new Date(row.effective_date).toISOString() : null,
      verificationStatus: 'SELF_REPORTED',
      sourceRef: `platform_records:${row.local_record_id}`,
      recordId: row.local_record_id,
    });
  }

  const mappedHospitals = hospRes.rows.filter((h) => Boolean(h.external_patient_id));
  const hospitalsStatus = [];

  const fetchTasks = hospRes.rows.map(async (h) => {
    if (!h.external_patient_id) {
      return {
        hospitalCode: h.code,
        hospitalName: h.name,
        city: h.city,
        mapped: false,
        status: 'NOT_MAPPED',
        itemCount: 0,
        message: 'Patient has no verified mapping at this hospital.',
        extracted: null,
      };
    }

    const res = await fetcher({
      hospitalCode: h.code,
      externalPatientId: h.external_patient_id,
      correlationId,
    });

    if (!res.ok) {
      return {
        hospitalCode: h.code,
        hospitalName: h.name,
        city: h.city,
        mapped: true,
        status: res.status || 'UNAVAILABLE',
        itemCount: 0,
        message: res.message || `${h.name} is currently unavailable.`,
        extracted: null,
      };
    }

    const extracted = extractEmergencyItemsFromFhirResources(res.resources, {
      hospitalCode: h.code,
      hospitalName: h.name,
    });
    const itemCount = Object.values(extracted).reduce((sum, list) => sum + list.length, 0);

    return {
      hospitalCode: h.code,
      hospitalName: h.name,
      city: h.city,
      mapped: true,
      status: 'OK',
      itemCount,
      message: itemCount === 0 ? 'Hospital online — no emergency-profile items recorded.' : null,
      extracted,
    };
  });

  const outcomes = await Promise.all(fetchTasks);
  for (const out of outcomes) {
    hospitalsStatus.push({
      hospitalCode: out.hospitalCode,
      hospitalName: out.hospitalName,
      city: out.city,
      mapped: out.mapped,
      status: out.status,
      itemCount: out.itemCount,
      message: out.message,
    });
    if (out.extracted) {
      for (const cat of EMERGENCY_CATEGORIES) {
        buckets[cat].push(...out.extracted[cat]);
      }
    }
  }

  return buildPredefinedEmergencyProfile({
    buckets,
    hospitalsStatus,
    mappedHospitalCount: mappedHospitals.length,
  });
}
