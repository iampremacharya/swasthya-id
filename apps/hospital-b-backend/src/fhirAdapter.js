import { config } from './config.js';
import { pool } from './db.js';

// Hospital B FHIR R4 Adapter
// Queries ONLY Hospital B's own database (swasthya_hospital_b) and maps its
// event/JSONB/split-name HMS schema into a FHIR R4 resource subset with provenance.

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

export async function getPersonAsPatientFhir(personCode, db = pool) {
  const res = await db.query(
    `SELECT person_code, given_name, family_name, birth_date, gender_code, contact_mobile, city_area, abo_group, risk_flags
     FROM person_registry
     WHERE person_code = $1`,
    [personCode]
  );
  if (res.rowCount === 0) return null;
  const p = res.rows[0];
  return {
    resourceType: 'Patient',
    id: p.person_code,
    meta: sourceMeta(p.person_code, 'PATIENT'),
    identifier: [
      { system: `urn:swasthya:hospital:${config.hospital.code}:person-code`, value: p.person_code },
    ],
    name: [{ family: p.family_name, given: [p.given_name], text: `${p.given_name} ${p.family_name}` }],
    gender: p.gender_code,
    birthDate: p.birth_date instanceof Date ? p.birth_date.toISOString().slice(0, 10) : String(p.birth_date).slice(0, 10),
    telecom: p.contact_mobile ? [{ system: 'phone', value: p.contact_mobile }] : [],
    address: [{ city: p.city_area || undefined }],
    extension: [
      { url: 'urn:swasthya:blood-type', valueString: p.abo_group || 'Unknown' },
      { url: 'urn:swasthya:risk-flags', valueString: Array.isArray(p.risk_flags) ? p.risk_flags.join(', ') : '' },
    ],
  };
}

export async function getEncountersFhir(personCode, { dateFrom, dateTo } = {}, db = pool) {
  const { from, to } = mapDateBounds(dateFrom, dateTo);
  const res = await db.query(
    `SELECT encounter_ref, person_code, occurred_start, occurred_end, care_class, service_unit, lead_clinician, reason_summary, outcome_status, facility_branch
     FROM encounters
     WHERE person_code = $1
       AND ($2::timestamptz IS NULL OR occurred_start >= $2::timestamptz)
       AND ($3::timestamptz IS NULL OR occurred_start <= $3::timestamptz)
     ORDER BY occurred_start DESC`,
    [personCode, from, to]
  );

  return res.rows.map((e) => ({
    resourceType: 'Encounter',
    id: e.encounter_ref,
    meta: sourceMeta(e.encounter_ref, 'ENCOUNTER'),
    status: e.outcome_status || 'finished',
    class: { system: 'urn:swasthya:synthetic-care-class', code: e.care_class, display: e.service_unit },
    type: [{ text: `${e.care_class} — ${e.service_unit} (${e.facility_branch})` }],
    subject: { reference: `Patient/${e.person_code}` },
    period: {
      start: new Date(e.occurred_start).toISOString(),
      end: e.occurred_end ? new Date(e.occurred_end).toISOString() : undefined,
    },
    reasonCode: [{ text: e.reason_summary }],
    participant: [{ individual: { display: e.lead_clinician } }],
    serviceProvider: { display: config.hospital.name },
  }));
}

export async function getConditionsFhir(personCode, { dateFrom, dateTo } = {}, db = pool) {
  const res = await db.query(
    `SELECT condition_ref, person_code, encounter_ref, icd_synthetic_code, label, verification_state, lifecycle_state, onset_date, clinician_note, authored_by
     FROM conditions
     WHERE person_code = $1
       AND ($2::date IS NULL OR onset_date >= $2::date)
       AND ($3::date IS NULL OR onset_date <= $3::date)
     ORDER BY onset_date DESC`,
    [personCode, dateFrom || null, dateTo || null]
  );

  return res.rows.map((c) => ({
    resourceType: 'Condition',
    id: c.condition_ref,
    meta: sourceMeta(c.condition_ref, 'DIAGNOSIS'),
    clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: c.lifecycle_state }] },
    verificationStatus: { coding: [{ code: c.verification_state }] },
    code: {
      coding: [{ system: 'urn:swasthya:synthetic:hospital-b-cond', code: c.icd_synthetic_code, display: c.label }],
      text: c.label,
    },
    subject: { reference: `Patient/${c.person_code}` },
    encounter: c.encounter_ref ? { reference: `Encounter/${c.encounter_ref}` } : undefined,
    onsetDateTime: c.onset_date instanceof Date ? c.onset_date.toISOString() : `${String(c.onset_date).slice(0, 10)}T00:00:00.000Z`,
    recorder: { display: c.authored_by },
    note: c.clinician_note ? [{ text: c.clinician_note }] : [],
  }));
}

export async function getTestResultsAsObservationsFhir(personCode, { dateFrom, dateTo } = {}, db = pool) {
  const { from, to } = mapDateBounds(dateFrom, dateTo);
  const res = await db.query(
    `SELECT result_ref, person_code, encounter_ref, panel_code, analyte_name, measurement, interpretation, sampled_ts, lab_unit, final_status
     FROM test_results
     WHERE person_code = $1
       AND ($2::timestamptz IS NULL OR sampled_ts >= $2::timestamptz)
       AND ($3::timestamptz IS NULL OR sampled_ts <= $3::timestamptz)
     ORDER BY sampled_ts DESC`,
    [personCode, from, to]
  );

  return res.rows.map((r) => {
    const m = r.measurement || {};
    const resource = {
      resourceType: 'Observation',
      id: r.result_ref,
      meta: sourceMeta(r.result_ref, 'LAB_REPORT'),
      status: r.final_status || 'final',
      category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'laboratory', display: 'Laboratory' }] }],
      code: {
        coding: [{ system: 'urn:swasthya:synthetic:hospital-b-panel', code: r.panel_code, display: r.analyte_name }],
        text: r.analyte_name,
      },
      subject: { reference: `Patient/${r.person_code}` },
      encounter: r.encounter_ref ? { reference: `Encounter/${r.encounter_ref}` } : undefined,
      effectiveDateTime: new Date(r.sampled_ts).toISOString(),
      performer: [{ display: r.lab_unit }],
      interpretation: [{ text: String(r.interpretation || 'normal').toUpperCase() }],
    };

    if (typeof m.value === 'number') {
      resource.valueQuantity = { value: m.value, unit: m.unit || '' };
    } else if (m.value !== undefined && m.value !== null) {
      resource.valueString = String(m.value);
    }
    if (m.refLow !== undefined && m.refHigh !== undefined) {
      resource.referenceRange = [{ text: `${m.refLow} - ${m.refHigh} ${m.unit || ''}`.trim() }];
    }
    return resource;
  });
}

export async function getStudiesAsDiagnosticReportsFhir(personCode, { dateFrom, dateTo } = {}, db = pool) {
  const { from, to } = mapDateBounds(dateFrom, dateTo);
  const res = await db.query(
    `SELECT study_ref, person_code, encounter_ref, category_code, study_name, conclusion, narrative, issued_ts, reporting_doctor, study_status
     FROM diagnostic_studies
     WHERE person_code = $1
       AND ($2::timestamptz IS NULL OR issued_ts >= $2::timestamptz)
       AND ($3::timestamptz IS NULL OR issued_ts <= $3::timestamptz)
     ORDER BY issued_ts DESC`,
    [personCode, from, to]
  );

  return res.rows.map((s) => ({
    resourceType: 'DiagnosticReport',
    id: s.study_ref,
    meta: sourceMeta(s.study_ref, 'DIAGNOSTIC_REPORT'),
    status: s.study_status || 'final',
    category: [{ text: s.category_code }],
    code: {
      coding: [{ system: 'urn:swasthya:synthetic:hospital-b-study', code: s.category_code, display: s.study_name }],
      text: s.study_name,
    },
    subject: { reference: `Patient/${s.person_code}` },
    encounter: s.encounter_ref ? { reference: `Encounter/${s.encounter_ref}` } : undefined,
    effectiveDateTime: new Date(s.issued_ts).toISOString(),
    performer: [{ display: s.reporting_doctor }],
    conclusion: s.conclusion,
    presentedForm: [{ contentType: 'text/plain', title: 'Narrative', data: s.narrative }],
  }));
}

export async function getMedicationOrdersFhir(personCode, { dateFrom, dateTo } = {}, db = pool) {
  const { from, to } = mapDateBounds(dateFrom, dateTo);
  const res = await db.query(
    `SELECT order_ref, person_code, encounter_ref, med_code, medication_label, sig_text, dose_value, dose_unit, schedule_code, course_days, ordered_ts, ordering_physician, order_state
     FROM medication_orders
     WHERE person_code = $1
       AND ($2::timestamptz IS NULL OR ordered_ts >= $2::timestamptz)
       AND ($3::timestamptz IS NULL OR ordered_ts <= $3::timestamptz)
     ORDER BY ordered_ts DESC`,
    [personCode, from, to]
  );

  return res.rows.map((m) => ({
    resourceType: 'MedicationRequest',
    id: m.order_ref,
    meta: sourceMeta(m.order_ref, 'PRESCRIPTION'),
    status: m.order_state || 'active',
    intent: 'order',
    medicationCodeableConcept: {
      coding: [{ system: 'urn:swasthya:synthetic:hospital-b-med', code: m.med_code, display: m.medication_label }],
      text: m.medication_label,
    },
    subject: { reference: `Patient/${m.person_code}` },
    encounter: m.encounter_ref ? { reference: `Encounter/${m.encounter_ref}` } : undefined,
    authoredOn: new Date(m.ordered_ts).toISOString(),
    requester: { display: m.ordering_physician },
    dosageInstruction: [
      {
        text: `${m.dose_value} ${m.dose_unit} (${m.schedule_code}, ${m.course_days} days) — ${m.sig_text}`,
      },
    ],
  }));
}

export async function getAttachmentsAsDocumentReferencesFhir(personCode, { dateFrom, dateTo } = {}, db = pool) {
  const { from, to } = mapDateBounds(dateFrom, dateTo);
  const res = await db.query(
    `SELECT attachment_ref, person_code, encounter_ref, title, category_code, summary_note,
            display_filename, content_type, byte_length, digest_sha256, authored_by, created_ts, doc_status, synthetic_flag
     FROM clinical_attachments
     WHERE person_code = $1
       AND ($2::timestamptz IS NULL OR created_ts >= $2::timestamptz)
       AND ($3::timestamptz IS NULL OR created_ts <= $3::timestamptz)
     ORDER BY created_ts DESC`,
    [personCode, from, to]
  );

  return res.rows.map((d) => ({
    resourceType: 'DocumentReference',
    id: d.attachment_ref,
    meta: sourceMeta(d.attachment_ref, 'DOCUMENT'),
    status: d.doc_status || 'current',
    docStatus: 'final',
    type: {
      coding: [{ system: 'urn:swasthya:synthetic:doc-category', code: d.category_code, display: d.category_code }],
      text: d.title,
    },
    category: [
      {
        coding: [{ system: 'urn:swasthya:synthetic:doc-category', code: d.category_code, display: d.category_code }],
        text: d.category_code,
      },
    ],
    subject: { reference: `Patient/${d.person_code}` },
    date: new Date(d.created_ts).toISOString(),
    author: [{ display: d.authored_by }],
    description: d.summary_note || d.title,
    content: [
      {
        attachment: {
          contentType: d.content_type,
          title: d.title,
          size: Number(d.byte_length),
          hash: d.digest_sha256,
          url: `Binary/${d.attachment_ref}`,
          creation: new Date(d.created_ts).toISOString(),
        },
      },
    ],
    context: d.encounter_ref
      ? {
          encounter: [{ reference: `Encounter/${d.encounter_ref}` }],
        }
      : undefined,
    extension: [
      { url: 'urn:swasthya:original-filename', valueString: d.display_filename },
      { url: 'urn:swasthya:sha256', valueString: d.digest_sha256 },
      { url: 'urn:swasthya:synthetic-document', valueBoolean: Boolean(d.synthetic_flag) },
    ],
  }));
}

export async function getAttachmentMetadataForPerson(docRef, personCode, db = pool) {
  const res = await db.query(
    `SELECT attachment_ref, person_code, encounter_ref, title, category_code, summary_note,
            display_filename, object_key, storage_driver, content_type, byte_length,
            digest_sha256, authored_by, created_ts, doc_status, synthetic_flag
     FROM clinical_attachments
     WHERE attachment_ref = $1 AND person_code = $2`,
    [docRef, personCode]
  );
  if (res.rowCount === 0) return null;
  return res.rows[0];
}

export async function getRecordsBundle(personCode, { categories, dateFrom, dateTo } = {}, db = pool) {
  const patient = await getPersonAsPatientFhir(personCode, db);
  if (!patient) return null;

  const requested = Array.isArray(categories) && categories.length
    ? categories.filter((c) => ALL_CATEGORIES.has(c))
    : Array.from(ALL_CATEGORIES);

  const tasks = [];
  if (requested.includes('ENCOUNTER')) {
    tasks.push(getEncountersFhir(personCode, { dateFrom, dateTo }, db));
  }
  if (requested.includes('DIAGNOSIS')) {
    tasks.push(getConditionsFhir(personCode, { dateFrom, dateTo }, db));
  }
  if (requested.includes('LAB_REPORT')) {
    tasks.push(getTestResultsAsObservationsFhir(personCode, { dateFrom, dateTo }, db));
  }
  if (requested.includes('DIAGNOSTIC_REPORT')) {
    tasks.push(getStudiesAsDiagnosticReportsFhir(personCode, { dateFrom, dateTo }, db));
  }
  if (requested.includes('PRESCRIPTION')) {
    tasks.push(getMedicationOrdersFhir(personCode, { dateFrom, dateTo }, db));
  }
  if (requested.includes('DOCUMENT')) {
    tasks.push(getAttachmentsAsDocumentReferencesFhir(personCode, { dateFrom, dateTo }, db));
  }

  const results = await Promise.all(tasks);
  const entry = [];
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

function emergencyMeta(localRecordId, emergencyCategory, verificationStatus, lastUpdatedIso, sourceRef) {
  return {
    source: `urn:swasthya:hospital:${config.hospital.code}`,
    lastUpdated: lastUpdatedIso || undefined,
    tag: [
      { system: 'urn:swasthya:hospital-code', code: config.hospital.code, display: config.hospital.name },
      { system: 'urn:swasthya:local-record-id', code: localRecordId },
      { system: 'urn:swasthya:emergency-category', code: emergencyCategory },
      { system: 'urn:swasthya:verification-status', code: verificationStatus || 'UNVERIFIED' },
      { system: 'urn:swasthya:source-ref', code: sourceRef || localRecordId },
      { system: 'urn:swasthya:demo-status', code: 'synthetic', display: 'Synthetic MVP Demo Record' },
    ],
  };
}

const ALLERGY_FLAG_PATTERN = /(allerg|penicillin|sulfa|anaphylax|intoleran|rash_reported)/i;

// Predefined Emergency Profile FHIR R4 Bundle (ONLY the 5 agreed categories).
// Queries ONLY Hospital B's own database (swasthya_hospital_b).
// Does NOT expose encounters, general test_results, diagnostic_studies, completed meds, or attachments.
export async function getEmergencyProfileBundle(personCode, db = pool) {
  const personRes = await db.query(
    `SELECT person_code, abo_group, abo_updated_ts, abo_verification_state, abo_source_ref,
            risk_flags, allergy_entries, allergies_updated_ts
     FROM person_registry
     WHERE person_code = $1`,
    [personCode]
  );
  if (personRes.rowCount === 0) return null;
  const p = personRes.rows[0];
  const entry = [];

  // 1. Blood group (only if recorded; never invent)
  const abo = String(p.abo_group || '').trim();
  if (abo && abo.toLowerCase() !== 'unknown') {
    const updatedIso = p.abo_updated_ts ? new Date(p.abo_updated_ts).toISOString() : null;
    const verif = p.abo_verification_state || 'UNVERIFIED';
    const srcRef = p.abo_source_ref || `person_registry:${p.person_code}#abo_group`;
    entry.push({
      fullUrl: `urn:swasthya:${config.hospital.code}:Observation:ABO-${p.person_code}`,
      resource: {
        resourceType: 'Observation',
        id: `ABO-${p.person_code}`,
        meta: emergencyMeta(`ABO-${p.person_code}`, 'BLOOD_GROUP', verif, updatedIso, srcRef),
        status: verif === 'LAB_VERIFIED' ? 'final' : 'preliminary',
        code: {
          coding: [{ system: 'http://loinc.org', code: '882-1', display: 'ABO and Rh group [Type] in Blood' }],
          text: 'Blood Group',
        },
        subject: { reference: `Patient/${p.person_code}` },
        effectiveDateTime: updatedIso || undefined,
        valueString: abo,
      },
    });
  }

  // 2. Known allergies (structured allergy_entries first; fallback to explicit allergy flags in risk_flags marked SELF_REPORTED)
  const structuredAllergies = Array.isArray(p.allergy_entries) ? p.allergy_entries : [];
  if (structuredAllergies.length > 0) {
    for (let idx = 0; idx < structuredAllergies.length; idx += 1) {
      const a = structuredAllergies[idx] || {};
      const label = [a.substance, a.reaction ? `(${a.reaction})` : ''].filter(Boolean).join(' ').trim();
      if (!label) continue;
      const aRef = a.ref || `ALG-${p.person_code}-${idx + 1}`;
      const aVerif = a.verificationState || 'SELF_REPORTED';
      const aUpdated = a.updatedAt ? new Date(a.updatedAt).toISOString() : (p.allergies_updated_ts ? new Date(p.allergies_updated_ts).toISOString() : null);
      entry.push({
        fullUrl: `urn:swasthya:${config.hospital.code}:AllergyIntolerance:${aRef}`,
        resource: {
          resourceType: 'AllergyIntolerance',
          id: aRef,
          meta: emergencyMeta(aRef, 'ALLERGIES', aVerif, aUpdated, `person_registry:${p.person_code}#allergy_entries:${aRef}`),
          clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical', code: 'active' }] },
          verificationStatus: {
            coding: [{ code: aVerif === 'LAB_VERIFIED' || aVerif === 'CLINICIAN_RECORDED' ? 'confirmed' : 'unconfirmed' }],
          },
          code: { text: label },
          patient: { reference: `Patient/${p.person_code}` },
          recordedDate: aUpdated || undefined,
        },
      });
    }
  } else if (Array.isArray(p.risk_flags)) {
    const allergyFlags = p.risk_flags.filter((f) => typeof f === 'string' && ALLERGY_FLAG_PATTERN.test(f));
    for (let idx = 0; idx < allergyFlags.length; idx += 1) {
      const readable = allergyFlags[idx].replace(/_/g, ' ');
      const aRef = `FLAG-${p.person_code}-${idx + 1}`;
      const aUpdated = p.allergies_updated_ts ? new Date(p.allergies_updated_ts).toISOString() : null;
      entry.push({
        fullUrl: `urn:swasthya:${config.hospital.code}:AllergyIntolerance:${aRef}`,
        resource: {
          resourceType: 'AllergyIntolerance',
          id: aRef,
          meta: emergencyMeta(aRef, 'ALLERGIES', 'SELF_REPORTED', aUpdated, `person_registry:${p.person_code}#risk_flags`),
          clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical', code: 'active' }] },
          verificationStatus: { coding: [{ code: 'unconfirmed' }] },
          code: { text: readable },
          patient: { reference: `Patient/${p.person_code}` },
          recordedDate: aUpdated || undefined,
        },
      });
    }
  }

  // 3. Current medications (ACTIVE orders only)
  const medsRes = await db.query(
    `SELECT order_ref, med_code, medication_label, dose_value, dose_unit, schedule_code,
            ordered_ts, updated_ts, ordering_physician, verification_state
     FROM medication_orders
     WHERE person_code = $1 AND order_state = 'active'
     ORDER BY COALESCE(updated_ts, ordered_ts) DESC`,
    [personCode]
  );
  for (const m of medsRes.rows) {
    const updatedIso = new Date(m.updated_ts || m.ordered_ts).toISOString();
    const verif = m.verification_state || 'CLINICIAN_RECORDED';
    entry.push({
      fullUrl: `urn:swasthya:${config.hospital.code}:MedicationStatement:${m.order_ref}`,
      resource: {
        resourceType: 'MedicationStatement',
        id: m.order_ref,
        meta: emergencyMeta(m.order_ref, 'CURRENT_MEDICATIONS', verif, updatedIso, `medication_orders:${m.order_ref}`),
        status: 'active',
        medicationCodeableConcept: {
          coding: [{ system: 'urn:swasthya:synthetic:hospital-b-med', code: m.med_code, display: m.medication_label }],
          text: m.medication_label,
        },
        subject: { reference: `Patient/${personCode}` },
        effectiveDateTime: updatedIso,
        informationSource: { display: m.ordering_physician },
        dosage: [{ text: `${m.dose_value} ${m.dose_unit} · ${m.schedule_code}` }],
      },
    });
  }

  // 4. Previous major surgeries (major_flag = TRUE ONLY)
  const surgRes = await db.query(
    `SELECT surgery_ref, procedure_code, procedure_title, performed_ts, lead_surgeon, verification_state, recorded_ts
     FROM surgical_events
     WHERE person_code = $1 AND major_flag = TRUE
     ORDER BY performed_ts DESC, recorded_ts DESC`,
    [personCode]
  );
  for (const s of surgRes.rows) {
    const performedIso = new Date(s.performed_ts).toISOString();
    const updatedIso = new Date(s.recorded_ts).toISOString();
    const verif = s.verification_state || 'CLINICIAN_RECORDED';
    entry.push({
      fullUrl: `urn:swasthya:${config.hospital.code}:Procedure:${s.surgery_ref}`,
      resource: {
        resourceType: 'Procedure',
        id: s.surgery_ref,
        meta: emergencyMeta(s.surgery_ref, 'PREVIOUS_MAJOR_SURGERIES', verif, updatedIso, `surgical_events:${s.surgery_ref}`),
        status: 'completed',
        code: {
          coding: [{ system: 'urn:swasthya:synthetic:hospital-b-proc', code: s.procedure_code, display: s.procedure_title }],
          text: s.procedure_title,
        },
        subject: { reference: `Patient/${personCode}` },
        performedDateTime: performedIso,
        performer: [{ actor: { display: s.lead_surgeon } }],
      },
    });
  }

  // 5. Critical medical conditions (active AND criticality_level = 'CRITICAL')
  const condRes = await db.query(
    `SELECT condition_ref, icd_synthetic_code, label, verification_state, lifecycle_state, onset_date, updated_ts, authored_by
     FROM conditions
     WHERE person_code = $1
       AND lifecycle_state IN ('active', 'recurrence')
       AND criticality_level = 'CRITICAL'
     ORDER BY COALESCE(updated_ts, onset_date::timestamptz) DESC`,
    [personCode]
  );
  for (const c of condRes.rows) {
    const onsetStr = c.onset_date instanceof Date ? c.onset_date.toISOString().slice(0, 10) : String(c.onset_date).slice(0, 10);
    const updatedIso = c.updated_ts ? new Date(c.updated_ts).toISOString() : `${onsetStr}T00:00:00.000Z`;
    const verif = c.verification_state === 'confirmed' ? 'CLINICIAN_RECORDED' : 'UNVERIFIED';
    entry.push({
      fullUrl: `urn:swasthya:${config.hospital.code}:Condition:${c.condition_ref}`,
      resource: {
        resourceType: 'Condition',
        id: c.condition_ref,
        meta: emergencyMeta(c.condition_ref, 'CRITICAL_MEDICAL_CONDITIONS', verif, updatedIso, `conditions:${c.condition_ref}`),
        clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: c.lifecycle_state }] },
        severity: { text: 'CRITICAL' },
        code: {
          coding: [{ system: 'urn:swasthya:synthetic:hospital-b-cond', code: c.icd_synthetic_code, display: c.label }],
          text: c.label,
        },
        subject: { reference: `Patient/${personCode}` },
        onsetDateTime: `${onsetStr}T00:00:00.000Z`,
        recorder: { display: c.authored_by },
      },
    });
  }

  return {
    resourceType: 'Bundle',
    type: 'collection',
    timestamp: new Date().toISOString(),
    total: entry.length,
    meta: {
      profile: ['urn:swasthya:profile:emergency-v1'],
      tag: [
        { system: 'urn:swasthya:hospital-code', code: config.hospital.code, display: config.hospital.name },
        { system: 'urn:swasthya:conformance', code: 'emergency-profile-r4-subset-v1' },
      ],
    },
    entry,
  };
}
