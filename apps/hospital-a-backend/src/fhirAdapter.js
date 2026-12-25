import { config } from './config.js';
import { pool } from './db.js';

// Hospital A FHIR R4 Adapter
// Queries ONLY Hospital A's own database (swasthya_hospital_a) and maps its
// traditional relational schema into a FHIR R4 resource subset with provenance.

const ALL_CATEGORIES = new Set([
  'ENCOUNTER',
  'DIAGNOSIS',
  'LAB_REPORT',
  'DIAGNOSTIC_REPORT',
  'PRESCRIPTION',
  'DOCUMENT',
]);

function sourceMeta(localRecordId, category) {
  return {
    source: `urn:swasthya:hospital:${config.hospital.code}`,
    tag: [
      { system: 'urn:swasthya:hospital-code', code: config.hospital.code, display: config.hospital.name },
      { system: 'urn:swasthya:local-record-id', code: localRecordId },
      { system: 'urn:swasthya:category', code: category },
      { system: 'urn:swasthya:demo-status', code: 'synthetic', display: 'Synthetic MVP Demo Record' },
    ],
  };
}

function mapDateBounds(dateFrom, dateTo) {
  const from = dateFrom ? new Date(`${dateFrom}T00:00:00.000Z`) : null;
  const to = dateTo ? new Date(`${dateTo}T23:59:59.999Z`) : null;
  return {
    from: from && !Number.isNaN(from.valueOf()) ? from : null,
    to: to && !Number.isNaN(to.valueOf()) ? to : null,
  };
}

function mapSexToFhir(sex) {
  if (sex === 'M') return 'male';
  if (sex === 'F') return 'female';
  return 'other';
}

export async function getPatientFhir(localPatientId, db = pool) {
  const res = await db.query(
    `SELECT local_patient_id, full_name, dob, sex, phone_number, district, municipality, blood_type, allergies_text
     FROM patient_master
     WHERE local_patient_id = $1`,
    [localPatientId]
  );
  if (res.rowCount === 0) return null;
  const p = res.rows[0];
  return {
    resourceType: 'Patient',
    id: p.local_patient_id,
    meta: sourceMeta(p.local_patient_id, 'PATIENT'),
    identifier: [
      { system: `urn:swasthya:hospital:${config.hospital.code}:mrn`, value: p.local_patient_id },
    ],
    name: [{ text: p.full_name }],
    gender: mapSexToFhir(p.sex),
    birthDate: p.dob instanceof Date ? p.dob.toISOString().slice(0, 10) : String(p.dob).slice(0, 10),
    telecom: p.phone_number ? [{ system: 'phone', value: p.phone_number }] : [],
    address: [
      {
        city: p.municipality || undefined,
        district: p.district || undefined,
      },
    ],
    extension: [
      { url: 'urn:swasthya:blood-type', valueString: p.blood_type || 'Unknown' },
      { url: 'urn:swasthya:allergies-summary', valueString: p.allergies_text || 'None documented' },
    ],
  };
}

export async function getEncountersFhir(localPatientId, { dateFrom, dateTo } = {}, db = pool) {
  const { from, to } = mapDateBounds(dateFrom, dateTo);
  const res = await db.query(
    `SELECT visit_id, local_patient_id, visit_date, dept_name, attending_doctor, visit_type, chief_complaint, clinical_notes, discharge_status
     FROM visit_history
     WHERE local_patient_id = $1
       AND ($2::timestamptz IS NULL OR visit_date >= $2::timestamptz)
       AND ($3::timestamptz IS NULL OR visit_date <= $3::timestamptz)
     ORDER BY visit_date DESC`,
    [localPatientId, from, to]
  );

  return res.rows.map((v) => ({
    resourceType: 'Encounter',
    id: v.visit_id,
    meta: sourceMeta(v.visit_id, 'ENCOUNTER'),
    status: v.discharge_status.toLowerCase().includes('discharged') || v.discharge_status === 'COMPLETED' ? 'finished' : 'in-progress',
    class: { system: 'urn:swasthya:synthetic-encounter-class', code: v.visit_type, display: v.dept_name },
    type: [{ text: `${v.visit_type} — ${v.dept_name}` }],
    subject: { reference: `Patient/${v.local_patient_id}` },
    period: { start: new Date(v.visit_date).toISOString() },
    reasonCode: [{ text: v.chief_complaint }],
    participant: [{ individual: { display: v.attending_doctor } }],
    serviceProvider: { display: config.hospital.name },
    extension: v.clinical_notes
      ? [{ url: 'urn:swasthya:clinical-notes', valueString: v.clinical_notes }]
      : [],
  }));
}

export async function getConditionsFhir(localPatientId, { dateFrom, dateTo } = {}, db = pool) {
  const res = await db.query(
    `SELECT diag_id, local_patient_id, visit_id, diagnosis_code, diagnosis_title, severity, clinical_status, diagnosed_date, notes, recorded_by
     FROM diagnosis_records
     WHERE local_patient_id = $1
       AND ($2::date IS NULL OR diagnosed_date >= $2::date)
       AND ($3::date IS NULL OR diagnosed_date <= $3::date)
     ORDER BY diagnosed_date DESC`,
    [localPatientId, dateFrom || null, dateTo || null]
  );

  return res.rows.map((d) => ({
    resourceType: 'Condition',
    id: d.diag_id,
    meta: sourceMeta(d.diag_id, 'DIAGNOSIS'),
    clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: d.clinical_status }] },
    severity: { text: d.severity },
    code: {
      coding: [{ system: 'urn:swasthya:synthetic:hospital-a-dx', code: d.diagnosis_code, display: d.diagnosis_title }],
      text: d.diagnosis_title,
    },
    subject: { reference: `Patient/${d.local_patient_id}` },
    encounter: d.visit_id ? { reference: `Encounter/${d.visit_id}` } : undefined,
    onsetDateTime: d.diagnosed_date instanceof Date ? d.diagnosed_date.toISOString() : `${String(d.diagnosed_date).slice(0, 10)}T00:00:00.000Z`,
    recorder: { display: d.recorded_by },
    note: d.notes ? [{ text: d.notes }] : [],
  }));
}

export async function getObservationsFhir(localPatientId, { dateFrom, dateTo } = {}, db = pool) {
  const { from, to } = mapDateBounds(dateFrom, dateTo);
  const res = await db.query(
    `SELECT lab_id, local_patient_id, visit_id, test_code, test_name, result_numeric, result_text, result_unit, reference_range, abnormal_flag, collected_at, verified_by, report_status
     FROM lab_reports
     WHERE local_patient_id = $1
       AND ($2::timestamptz IS NULL OR collected_at >= $2::timestamptz)
       AND ($3::timestamptz IS NULL OR collected_at <= $3::timestamptz)
     ORDER BY collected_at DESC`,
    [localPatientId, from, to]
  );

  return res.rows.map((l) => {
    const resource = {
      resourceType: 'Observation',
      id: l.lab_id,
      meta: sourceMeta(l.lab_id, 'LAB_REPORT'),
      status: l.report_status || 'final',
      category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'laboratory', display: 'Laboratory' }] }],
      code: {
        coding: [{ system: 'urn:swasthya:synthetic:hospital-a-lab', code: l.test_code, display: l.test_name }],
        text: l.test_name,
      },
      subject: { reference: `Patient/${l.local_patient_id}` },
      encounter: l.visit_id ? { reference: `Encounter/${l.visit_id}` } : undefined,
      effectiveDateTime: new Date(l.collected_at).toISOString(),
      performer: [{ display: l.verified_by }],
      interpretation: [{ text: l.abnormal_flag }],
      referenceRange: l.reference_range ? [{ text: l.reference_range }] : [],
    };
    if (l.result_numeric !== null && l.result_numeric !== undefined) {
      resource.valueQuantity = {
        value: Number(l.result_numeric),
        unit: l.result_unit || '',
      };
    } else if (l.result_text) {
      resource.valueString = l.result_text;
    }
    return resource;
  });
}

export async function getDiagnosticReportsFhir(localPatientId, { dateFrom, dateTo } = {}, db = pool) {
  const { from, to } = mapDateBounds(dateFrom, dateTo);
  const res = await db.query(
    `SELECT report_id, local_patient_id, visit_id, modality, study_code, study_title, findings, impression, performed_at, radiologist_name, status
     FROM imaging_diagnostics
     WHERE local_patient_id = $1
       AND ($2::timestamptz IS NULL OR performed_at >= $2::timestamptz)
       AND ($3::timestamptz IS NULL OR performed_at <= $3::timestamptz)
     ORDER BY performed_at DESC`,
    [localPatientId, from, to]
  );

  return res.rows.map((i) => ({
    resourceType: 'DiagnosticReport',
    id: i.report_id,
    meta: sourceMeta(i.report_id, 'DIAGNOSTIC_REPORT'),
    status: i.status || 'final',
    category: [{ text: i.modality }],
    code: {
      coding: [{ system: 'urn:swasthya:synthetic:hospital-a-imaging', code: i.study_code, display: i.study_title }],
      text: i.study_title,
    },
    subject: { reference: `Patient/${i.local_patient_id}` },
    encounter: i.visit_id ? { reference: `Encounter/${i.visit_id}` } : undefined,
    effectiveDateTime: new Date(i.performed_at).toISOString(),
    performer: [{ display: i.radiologist_name }],
    conclusion: i.impression,
    presentedForm: [{ contentType: 'text/plain', title: 'Findings', data: i.findings }],
  }));
}

export async function getMedicationRequestsFhir(localPatientId, { dateFrom, dateTo } = {}, db = pool) {
  const { from, to } = mapDateBounds(dateFrom, dateTo);
  const res = await db.query(
    `SELECT rx_id, local_patient_id, visit_id, drug_code, drug_name, dosage, frequency, route, duration_days, instructions, prescribed_on, prescribed_by, rx_status
     FROM prescriptions
     WHERE local_patient_id = $1
       AND ($2::timestamptz IS NULL OR prescribed_on >= $2::timestamptz)
       AND ($3::timestamptz IS NULL OR prescribed_on <= $3::timestamptz)
     ORDER BY prescribed_on DESC`,
    [localPatientId, from, to]
  );

  return res.rows.map((rx) => ({
    resourceType: 'MedicationRequest',
    id: rx.rx_id,
    meta: sourceMeta(rx.rx_id, 'PRESCRIPTION'),
    status: rx.rx_status || 'active',
    intent: 'order',
    medicationCodeableConcept: {
      coding: [{ system: 'urn:swasthya:synthetic:hospital-a-rx', code: rx.drug_code, display: rx.drug_name }],
      text: rx.drug_name,
    },
    subject: { reference: `Patient/${rx.local_patient_id}` },
    encounter: rx.visit_id ? { reference: `Encounter/${rx.visit_id}` } : undefined,
    authoredOn: new Date(rx.prescribed_on).toISOString(),
    requester: { display: rx.prescribed_by },
    dosageInstruction: [
      {
        text: `${rx.dosage} — ${rx.frequency} (${rx.route}, ${rx.duration_days} days). ${rx.instructions || ''}`.trim(),
        route: { text: rx.route },
      },
    ],
  }));
}

export async function getDocumentReferencesFhir(localPatientId, { dateFrom, dateTo } = {}, db = pool) {
  const { from, to } = mapDateBounds(dateFrom, dateTo);
  const res = await db.query(
    `SELECT doc_id, local_patient_id, visit_id, doc_title, doc_category, description,
            original_filename, mime_type, file_size_bytes, sha256_checksum, uploaded_by, uploaded_at, status, is_synthetic
     FROM medical_documents
     WHERE local_patient_id = $1
       AND ($2::timestamptz IS NULL OR uploaded_at >= $2::timestamptz)
       AND ($3::timestamptz IS NULL OR uploaded_at <= $3::timestamptz)
     ORDER BY uploaded_at DESC`,
    [localPatientId, from, to]
  );

  return res.rows.map((d) => ({
    resourceType: 'DocumentReference',
    id: d.doc_id,
    meta: sourceMeta(d.doc_id, 'DOCUMENT'),
    status: d.status || 'current',
    docStatus: 'final',
    type: {
      coding: [{ system: 'urn:swasthya:synthetic:doc-category', code: d.doc_category, display: d.doc_category }],
      text: d.doc_title,
    },
    category: [
      {
        coding: [{ system: 'urn:swasthya:synthetic:doc-category', code: d.doc_category, display: d.doc_category }],
        text: d.doc_category,
      },
    ],
    subject: { reference: `Patient/${d.local_patient_id}` },
    date: new Date(d.uploaded_at).toISOString(),
    author: [{ display: d.uploaded_by }],
    description: d.description || d.doc_title,
    content: [
      {
        attachment: {
          contentType: d.mime_type,
          title: d.doc_title,
          size: Number(d.file_size_bytes),
          hash: d.sha256_checksum,
          url: `Binary/${d.doc_id}`,
          creation: new Date(d.uploaded_at).toISOString(),
        },
      },
    ],
    context: d.visit_id
      ? {
          encounter: [{ reference: `Encounter/${d.visit_id}` }],
        }
      : undefined,
    extension: [
      { url: 'urn:swasthya:original-filename', valueString: d.original_filename },
      { url: 'urn:swasthya:sha256', valueString: d.sha256_checksum },
      { url: 'urn:swasthya:synthetic-document', valueBoolean: Boolean(d.is_synthetic) },
    ],
  }));
}

export async function getDocumentMetadataForPatient(docId, localPatientId, db = pool) {
  const res = await db.query(
    `SELECT doc_id, local_patient_id, visit_id, doc_title, doc_category, description,
            original_filename, storage_key, storage_backend, mime_type, file_size_bytes,
            sha256_checksum, uploaded_by, uploaded_at, status, is_synthetic
     FROM medical_documents
     WHERE doc_id = $1 AND local_patient_id = $2`,
    [docId, localPatientId]
  );
  if (res.rowCount === 0) return null;
  return res.rows[0];
}

export async function getRecordsBundle(localPatientId, { categories, dateFrom, dateTo } = {}, db = pool) {
  const patient = await getPatientFhir(localPatientId, db);
  if (!patient) return null;

  const requested = Array.isArray(categories) && categories.length
    ? categories.filter((c) => ALL_CATEGORIES.has(c))
    : Array.from(ALL_CATEGORIES);

  const entry = [];
  const tasks = [];

  if (requested.includes('ENCOUNTER')) {
    tasks.push(getEncountersFhir(localPatientId, { dateFrom, dateTo }, db));
  }
  if (requested.includes('DIAGNOSIS')) {
    tasks.push(getConditionsFhir(localPatientId, { dateFrom, dateTo }, db));
  }
  if (requested.includes('LAB_REPORT')) {
    tasks.push(getObservationsFhir(localPatientId, { dateFrom, dateTo }, db));
  }
  if (requested.includes('DIAGNOSTIC_REPORT')) {
    tasks.push(getDiagnosticReportsFhir(localPatientId, { dateFrom, dateTo }, db));
  }
  if (requested.includes('PRESCRIPTION')) {
    tasks.push(getMedicationRequestsFhir(localPatientId, { dateFrom, dateTo }, db));
  }
  if (requested.includes('DOCUMENT')) {
    tasks.push(getDocumentReferencesFhir(localPatientId, { dateFrom, dateTo }, db));
  }

  const results = await Promise.all(tasks);
  for (const list of results) {
    for (const resource of list) {
      entry.push({
        fullUrl: `urn:swasthya:${config.hospital.code}:${resource.resourceType}:${resource.id}`,
        resource,
      });
    }
  }

  return {
    resourceType: 'Bundle',
    type: 'searchset',
    timestamp: new Date().toISOString(),
    total: entry.length,
    meta: {
      tag: [
        { system: 'urn:swasthya:hospital-code', code: config.hospital.code, display: config.hospital.name },
        { system: 'urn:swasthya:conformance', code: 'partial-r4-subset-demo' },
      ],
    },
    entry,
  };
}
