import { SOURCE_LABELS } from '../utils/constants.js';

const RESOURCE_TYPE_TO_CATEGORY = {
  Encounter: 'ENCOUNTER',
  Condition: 'DIAGNOSIS',
  Observation: 'LAB_REPORT',
  DiagnosticReport: 'DIAGNOSTIC_REPORT',
  MedicationRequest: 'PRESCRIPTION',
};

function findTag(meta, system) {
  if (!meta || !Array.isArray(meta.tag)) return null;
  return meta.tag.find((t) => t.system === system) || null;
}

export function normalizeFhirResource(resource, { hospitalCode, hospitalName, swasthyaId }) {
  const categoryTag = findTag(resource.meta, 'urn:swasthya:category');
  const localIdTag = findTag(resource.meta, 'urn:swasthya:local-record-id');
  const category = categoryTag?.code || RESOURCE_TYPE_TO_CATEGORY[resource.resourceType] || 'OTHER';
  const sourceRecordId = localIdTag?.code || resource.id;

  let code = null;
  let display = resource.resourceType;
  let effectiveDate = null;
  let status = resource.status || 'final';
  let value = null;
  let unit = null;
  let summary = null;
  let performer = null;
  let interpretation = null;
  let referenceRange = null;

  switch (resource.resourceType) {
    case 'Encounter':
      code = resource.class?.code || 'ENCOUNTER';
      display = resource.type?.[0]?.text || resource.reasonCode?.[0]?.text || 'Clinical Visit';
      effectiveDate = resource.period?.start || null;
      value = resource.class?.display || null;
      summary = [
        resource.reasonCode?.[0]?.text,
        resource.extension?.find((e) => e.url === 'urn:swasthya:clinical-notes')?.valueString,
      ]
        .filter(Boolean)
        .join(' — ');
      performer = resource.participant?.[0]?.individual?.display || null;
      break;

    case 'Condition':
      code = resource.code?.coding?.[0]?.code || 'CONDITION';
      display = resource.code?.text || resource.code?.coding?.[0]?.display || 'Condition';
      effectiveDate = resource.onsetDateTime || null;
      status = resource.clinicalStatus?.coding?.[0]?.code || 'active';
      value = resource.severity?.text || resource.verificationStatus?.coding?.[0]?.code || null;
      summary = resource.note?.map((n) => n.text).filter(Boolean).join(' ') || null;
      performer = resource.recorder?.display || null;
      break;

    case 'Observation':
      code = resource.code?.coding?.[0]?.code || 'OBS';
      display = resource.code?.text || resource.code?.coding?.[0]?.display || 'Lab Result';
      effectiveDate = resource.effectiveDateTime || null;
      if (resource.valueQuantity) {
        value = String(resource.valueQuantity.value);
        unit = resource.valueQuantity.unit || null;
      } else if (resource.valueString !== undefined) {
        value = String(resource.valueString);
      }
      interpretation = resource.interpretation?.[0]?.text || null;
      referenceRange = resource.referenceRange?.[0]?.text || null;
      summary = referenceRange ? `Reference range: ${referenceRange}` : null;
      performer = resource.performer?.[0]?.display || null;
      break;

    case 'DiagnosticReport':
      code = resource.code?.coding?.[0]?.code || resource.category?.[0]?.text || 'STUDY';
      display = resource.code?.text || resource.code?.coding?.[0]?.display || 'Diagnostic Study';
      effectiveDate = resource.effectiveDateTime || null;
      value = resource.conclusion || null;
      summary = resource.presentedForm?.[0]?.data || null;
      performer = resource.performer?.[0]?.display || null;
      break;

    case 'MedicationRequest':
      code = resource.medicationCodeableConcept?.coding?.[0]?.code || 'MED';
      display =
        resource.medicationCodeableConcept?.text ||
        resource.medicationCodeableConcept?.coding?.[0]?.display ||
        'Medication Order';
      effectiveDate = resource.authoredOn || null;
      value = resource.dosageInstruction?.[0]?.text || null;
      summary = resource.dosageInstruction?.[0]?.route?.text ? `Route: ${resource.dosageInstruction[0].route.text}` : null;
      performer = resource.requester?.display || null;
      break;

    default:
      break;
  }

  return {
    id: `${hospitalCode}:${resource.resourceType}:${sourceRecordId}`,
    sourceRecordId,
    swasthyaId,
    resourceType: resource.resourceType,
    category,
    code,
    display,
    effectiveDate,
    status,
    value,
    unit,
    interpretation,
    referenceRange,
    summary,
    performer,
    sourceHospital: {
      code: hospitalCode,
      name: hospitalName || SOURCE_LABELS[hospitalCode] || hospitalCode,
    },
    sourceSystem: 'FHIR_R4_HTTP_ADAPTER',
    synthetic: true,
  };
}

export function normalizePlatformRecord(row, swasthyaId) {
  return {
    id: `swasthya_id:${row.resource_type}:${row.local_record_id}`,
    sourceRecordId: row.local_record_id,
    swasthyaId,
    resourceType: row.resource_type,
    category: row.category,
    code: row.code,
    display: row.display,
    effectiveDate: row.effective_date instanceof Date ? row.effective_date.toISOString() : row.effective_date,
    status: row.status,
    value: row.value,
    unit: row.unit,
    interpretation: null,
    referenceRange: null,
    summary: row.summary,
    performer: row.performer,
    sourceHospital: {
      code: 'swasthya_id',
      name: SOURCE_LABELS.swasthya_id,
    },
    sourceSystem: 'SWASTHYA_PLATFORM_DB',
    synthetic: true,
  };
}
