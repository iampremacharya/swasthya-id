// Deterministic synthetic seed for swasthya_hospital_b database.
// Organization: Kathmandu Metro Care Hospital
// ALL DATA IS SYNTHETIC / DEMO ONLY.

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSyntheticDiagnosticPng, buildSyntheticPdf } from '../scripts/sample-doc-assets.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HB_STORAGE_DIR = path.resolve(__dirname, '../../apps/hospital-b-backend/storage/uploads');

export async function seedHospitalB(client, { hashPassword }) {
  const staffPass = process.env.HOSPITAL_B_STAFF_PASSWORD || 'HospitalBDemo!2026';
  const passHash = hashPassword(staffPass);

  await client.query(
    `INSERT INTO clinician_accounts (email, pass_hash, display_name, clinician_role, unit_code, is_enabled)
     VALUES
       ('dr.adhikari@kmch.demo', $1, 'Dr. Priya Adhikari', 'PHYSICIAN', 'ER-MED', TRUE),
       ('diag.thapa@kmch.demo', $1, 'Dr. Nabin Thapa', 'DIAGNOSTICIAN', 'CARDIO-DIAG', TRUE)
     ON CONFLICT (email) DO UPDATE SET
       pass_hash = EXCLUDED.pass_hash,
       display_name = EXCLUDED.display_name,
       is_enabled = TRUE`,
    [passHash]
  );

  // Persons in Hospital B schema (person_registry — split given_name/family_name)
  const persons = [
    ['HB-871', 'Aarav', 'Shrestha', '1991-05-14', 'male', '+977-9801003210', 'Baneshwor, Kathmandu', 'O+', JSON.stringify(['penicillin_rash_reported', 'hypertension_followup'])],
    ['HB-904', 'Bikram', 'Rai', '1978-03-22', 'male', '+977-9803005520', 'Lazimpat, Kathmandu', 'B+', JSON.stringify(['cardiac_risk_monitoring'])],
    ['HB-918', 'Maya', 'Tamang', '1995-08-19', 'female', '+977-9804006630', 'Balaju, Kathmandu', 'AB+', JSON.stringify(['seasonal_asthma'])],
  ];

  for (const p of persons) {
    await client.query(
      `INSERT INTO person_registry
        (person_code, given_name, family_name, birth_date, gender_code, contact_mobile, city_area, abo_group, risk_flags)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)
       ON CONFLICT (person_code) DO UPDATE SET
         city_area = EXCLUDED.city_area,
         risk_flags = EXCLUDED.risk_flags`,
      p
    );
  }

  // Encounters
  const encounters = [
    ['HB-E-5001', 'HB-871', '2026-12-20T09:00:00Z', '2026-12-20T10:15:00Z', 'emergency', 'Emergency Medicine', 'Dr. Priya Adhikari', 'Persistent headache and post-travel fatigue after Dhading illness', 'finished', 'Kathmandu Central'],
    ['HB-E-5002', 'HB-871', '2026-12-22T11:30:00Z', '2026-12-22T12:10:00Z', 'ambulatory', 'Internal Medicine', 'Dr. Priya Adhikari', 'Follow-up blood pressure and recovery lab review', 'finished', 'Kathmandu Central'],
    ['HB-E-5003', 'HB-904', '2026-12-10T10:00:00Z', '2026-12-10T11:00:00Z', 'ambulatory', 'Cardiology Clinic', 'Dr. Nabin Thapa', 'Periodic lipid & ECG evaluation', 'finished', 'Kathmandu Central'],
    ['HB-E-5004', 'HB-918', '2026-12-14T15:00:00Z', '2026-12-14T15:45:00Z', 'telehealth', 'Pulmonology Outreach', 'Dr. Priya Adhikari', 'Winter asthma symptom review', 'finished', 'Patan Wing'],
  ];

  for (const e of encounters) {
    await client.query(
      `INSERT INTO encounters
        (encounter_ref, person_code, occurred_start, occurred_end, care_class, service_unit, lead_clinician, reason_summary, outcome_status, facility_branch)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (encounter_ref) DO UPDATE SET
         reason_summary = EXCLUDED.reason_summary,
         outcome_status = EXCLUDED.outcome_status`,
      e
    );
  }

  // Conditions
  const conditions = [
    ['HB-C-601', 'HB-871', 'HB-E-5001', 'SYN-HB-PVF', 'Post-viral Fatigue Syndrome (Synthetic)', 'confirmed', 'active', '2026-12-20', 'Follow-up requested on prior regional hospital illness history.', 'Dr. Priya Adhikari'],
    ['HB-C-602', 'HB-871', 'HB-E-5002', 'SYN-HB-HTN', 'Hypertension — Under Monitoring (Synthetic)', 'confirmed', 'active', '2026-12-22', 'Stable on current calcium channel blocker therapy.', 'Dr. Priya Adhikari'],
    ['HB-C-603', 'HB-904', 'HB-E-5003', 'SYN-HB-DYSL', 'Dyslipidemia (Synthetic)', 'confirmed', 'active', '2026-12-10', 'Encouraged Mediterranean-style diet and follow-up lipids.', 'Dr. Nabin Thapa'],
    ['HB-C-604', 'HB-918', 'HB-E-5004', 'SYN-HB-RHIN', 'Allergic Rhinitis (Synthetic)', 'confirmed', 'active', '2026-12-14', 'Flaring during cold dry Kathmandu morning air.', 'Dr. Priya Adhikari'],
  ];

  for (const c of conditions) {
    await client.query(
      `INSERT INTO conditions
        (condition_ref, person_code, encounter_ref, icd_synthetic_code, label, verification_state, lifecycle_state, onset_date, clinician_note, authored_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (condition_ref) DO UPDATE SET
         label = EXCLUDED.label,
         clinician_note = EXCLUDED.clinician_note`,
      c
    );
  }

  // Test results (JSONB measurement object!)
  const results = [
    ['HB-T-701', 'HB-871', 'HB-E-5001', 'SYN-PANEL-CBC', 'Hemoglobin (Follow-up)', { value: 14.1, unit: 'g/dL', refLow: 13.0, refHigh: 17.5 }, 'normal', '2026-12-20T09:40:00Z', 'KMCH Central Lab', 'final'],
    ['HB-T-702', 'HB-871', 'HB-E-5001', 'SYN-PANEL-CBC', 'Platelet Count (Recovered)', { value: 218, unit: '10^3/uL', refLow: 150, refHigh: 400 }, 'normal', '2026-12-20T09:40:00Z', 'KMCH Central Lab', 'final'],
    ['HB-T-703', 'HB-871', 'HB-E-5002', 'SYN-PANEL-INF', 'C-Reactive Protein (CRP)', { value: 6.4, unit: 'mg/L', refLow: 0, refHigh: 5.0 }, 'high', '2026-12-22T11:50:00Z', 'KMCH Central Lab', 'final'],
    ['HB-T-704', 'HB-871', 'HB-E-5002', 'SYN-PANEL-MET', 'HbA1c', { value: 5.5, unit: '%', refLow: 4.0, refHigh: 5.6 }, 'normal', '2026-12-22T11:55:00Z', 'KMCH Biochemistry', 'final'],
    ['HB-T-705', 'HB-904', 'HB-E-5003', 'SYN-PANEL-LIP', 'Total Cholesterol', { value: 238, unit: 'mg/dL', refLow: 120, refHigh: 200 }, 'high', '2026-12-10T10:35:00Z', 'KMCH Central Lab', 'final'],
    ['HB-T-706', 'HB-918', 'HB-E-5004', 'SYN-PANEL-IG', 'Serum Total IgE', { value: 190, unit: 'IU/mL', refLow: 0, refHigh: 100 }, 'high', '2026-12-14T16:10:00Z', 'KMCH Immunology', 'final'],
  ];

  for (const r of results) {
    await client.query(
      `INSERT INTO test_results
        (result_ref, person_code, encounter_ref, panel_code, analyte_name, measurement, interpretation, sampled_ts, lab_unit, final_status)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10)
       ON CONFLICT (result_ref) DO UPDATE SET
         measurement = EXCLUDED.measurement,
         interpretation = EXCLUDED.interpretation`,
      [r[0], r[1], r[2], r[3], r[4], JSON.stringify(r[5]), r[6], r[7], r[8], r[9]]
    );
  }

  // Diagnostic studies
  const studies = [
    ['HB-S-801', 'HB-871', 'HB-E-5001', 'CARDIOLOGY', '12-Lead Resting ECG', 'Normal sinus rhythm, rate 74 bpm', 'No ST-T wave changes or acute ischemic signs.', '2026-12-20T09:55:00Z', 'Dr. Nabin Thapa', 'final'],
    ['HB-S-802', 'HB-904', 'HB-E-5003', 'CARDIOLOGY', 'Transthoracic Echocardiogram', 'Preserved LV systolic function (EF 60%)', 'Mild concentric remodeling; normal valve morphology.', '2026-12-10T11:20:00Z', 'Dr. Nabin Thapa', 'final'],
  ];

  for (const s of studies) {
    await client.query(
      `INSERT INTO diagnostic_studies
        (study_ref, person_code, encounter_ref, category_code, study_name, conclusion, narrative, issued_ts, reporting_doctor, study_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (study_ref) DO UPDATE SET
         conclusion = EXCLUDED.conclusion,
         narrative = EXCLUDED.narrative`,
      s
    );
  }

  // Medication orders
  const orders = [
    ['HB-M-901', 'HB-871', 'HB-E-5002', 'SYN-MED-LOS25', 'Losartan 25 mg Film-coated Tablet', '1 tablet orally every evening', '25', 'mg', 'QHS', 30, '2026-12-22T12:05:00Z', 'Dr. Priya Adhikari', 'active'],
    ['HB-M-902', 'HB-871', 'HB-E-5001', 'SYN-MED-ORS', 'Oral Rehydration Salts (Low Osmolarity)', '1 sachet dissolved in 1 L water daily as needed', '1', 'sachet', 'PRN', 7, '2026-12-20T10:10:00Z', 'Dr. Priya Adhikari', 'active'],
    ['HB-M-903', 'HB-904', 'HB-E-5003', 'SYN-MED-ATOR10', 'Atorvastatin 10 mg Tablet', '1 tablet orally at bedtime', '10', 'mg', 'QHS', 90, '2026-12-10T10:55:00Z', 'Dr. Nabin Thapa', 'active'],
    ['HB-M-904', 'HB-918', 'HB-E-5004', 'SYN-MED-CET10', 'Cetirizine 10 mg Tablet', '1 tablet orally at night if symptomatic', '10', 'mg', 'QHS', 14, '2026-12-14T15:40:00Z', 'Dr. Priya Adhikari', 'active'],
  ];

  for (const m of orders) {
    await client.query(
      `INSERT INTO medication_orders
        (order_ref, person_code, encounter_ref, med_code, medication_label, sig_text, dose_value, dose_unit, schedule_code, course_days, ordered_ts, ordering_physician, order_state)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       ON CONFLICT (order_ref) DO UPDATE SET
         sig_text = EXCLUDED.sig_text,
         order_state = EXCLUDED.order_state`,
      m
    );
  }

  // Mark known seeded demo Swasthya ID links on Hospital B person_registry (idempotent)
  const demoLinks = [
    ['HB-871', 'SW-10001'],
    ['HB-904', 'SW-10003'],
    ['HB-918', 'SW-10004'],
  ];
  for (const [personCode, swRef] of demoLinks) {
    await client.query(
      `UPDATE person_registry
       SET swasthya_link_ref = $2,
           identity_link_state = 'VERIFIED',
           identity_linked_ts = COALESCE(identity_linked_ts, NOW())
       WHERE person_code = $1 AND identity_link_state = 'UNLINKED'`,
      [personCode, swRef]
    );
  }

  // Seed synthetic sample medical documents into Hospital B's local storage directory (NOT inside PostgreSQL!)
  fs.mkdirSync(HB_STORAGE_DIR, { recursive: true });
  const sampleDocs = [
    {
      ref: 'HB-DOC-951',
      personCode: 'HB-871',
      encounterRef: 'HB-E-5002',
      title: 'Synthetic Recovery Lab & CRP Report (PDF)',
      category: 'BLOOD_TEST',
      description: 'Sample synthetic blood test report stored exclusively in Hospital B.',
      filename: 'synthetic-crp-lab-hb871.pdf',
      objectKey: '22222222-2222-4222-8222-222222222951.pdf',
      contentType: 'application/pdf',
      authoredBy: 'KMCH Central Lab',
      createdTs: '2026-12-22T12:00:00Z',
      buffer: buildSyntheticPdf({
        hospitalName: 'Kathmandu Metro Care Hospital',
        hospitalCity: 'Kathmandu, Nepal',
        docType: 'Biochemistry & Hematology Report',
        title: 'Follow-up Recovery Panel & CRP Report',
        patientLabel: 'Aarav Shrestha (Synthetic)',
        patientId: 'HB-871',
        encounterId: 'HB-E-5002',
        dateStr: '2026-12-22',
        author: 'KMCH Central Lab',
        rows: [
          ['C-Reactive Protein (CRP)', '6.4 mg/L', 'Ref: 0.0 - 5.0 (HIGH)'],
          ['HbA1c', '5.5 %', 'Ref: 4.0 - 5.6 (NORMAL)'],
          ['Platelet Count (Prior Visit)', '218 10^3/uL', 'Ref: 150 - 400 (NORMAL)'],
        ],
        notes: [
          'Synthetic follow-up laboratory report originating at Kathmandu Metro Care Hospital (Hospital B).',
          'Stored locally by Hospital B backend storage and retrieved securely on demand via FHIR Binary.',
        ],
      }),
    },
    {
      ref: 'HB-DOC-952',
      personCode: 'HB-871',
      encounterRef: 'HB-E-5001',
      title: 'Synthetic 12-Lead ECG Tracing (PNG Illustration)',
      category: 'DIAGNOSTIC_IMAGE',
      description: 'Stylized synthetic ECG tracing image for cross-hospital viewer testing.',
      filename: 'synthetic-ecg-hb871.png',
      objectKey: '22222222-2222-4222-8222-222222222952.png',
      contentType: 'image/png',
      authoredBy: 'Dr. Nabin Thapa',
      createdTs: '2026-12-20T10:05:00Z',
      buffer: buildSyntheticDiagnosticPng({ patientId: 'HB-871', mode: 'ECG' }),
    },
    {
      ref: 'HB-DOC-953',
      personCode: 'HB-871',
      encounterRef: 'HB-E-5002',
      title: 'Synthetic Hypertension Follow-up Prescription (PDF)',
      category: 'PRESCRIPTION',
      description: 'Sample Hospital B medication order PDF.',
      filename: 'synthetic-prescription-hb871.pdf',
      objectKey: '22222222-2222-4222-8222-222222222953.pdf',
      contentType: 'application/pdf',
      authoredBy: 'Dr. Priya Adhikari',
      createdTs: '2026-12-22T12:15:00Z',
      buffer: buildSyntheticPdf({
        hospitalName: 'Kathmandu Metro Care Hospital',
        hospitalCity: 'Kathmandu, Nepal',
        docType: 'Medication Order',
        title: 'Outpatient Follow-up Prescription',
        patientLabel: 'Aarav Shrestha (Synthetic)',
        patientId: 'HB-871',
        encounterId: 'HB-E-5002',
        dateStr: '2026-12-22',
        author: 'Dr. Priya Adhikari',
        rows: [
          ['Losartan 25 mg Tablet', '1 tablet orally every evening', '30 days (Active)'],
        ],
        notes: [
          'Continue home blood pressure monitoring and review prior Hospital A records before dosage changes.',
          'SYNTHETIC DEMO PRESCRIPTION — not valid for real dispensing.',
        ],
      }),
    },
    {
      ref: 'HB-DOC-954',
      personCode: 'HB-904',
      encounterRef: 'HB-E-5003',
      title: 'Synthetic Cardiology Consultation & Echo Summary (PDF)',
      category: 'CONSULTATION_REPORT',
      description: 'Sample consultation report PDF for synthetic patient HB-904.',
      filename: 'synthetic-cardiology-hb904.pdf',
      objectKey: '22222222-2222-4222-8222-222222222954.pdf',
      contentType: 'application/pdf',
      authoredBy: 'Dr. Nabin Thapa',
      createdTs: '2026-12-10T11:30:00Z',
      buffer: buildSyntheticPdf({
        hospitalName: 'Kathmandu Metro Care Hospital',
        hospitalCity: 'Kathmandu, Nepal',
        docType: 'Cardiology Consultation Report',
        title: 'Periodic Lipid & Echocardiogram Evaluation',
        patientLabel: 'Bikram Rai (Synthetic)',
        patientId: 'HB-904',
        encounterId: 'HB-E-5003',
        dateStr: '2026-12-10',
        author: 'Dr. Nabin Thapa',
        rows: [
          ['Total Cholesterol', '238 mg/dL', 'Ref: 120 - 200 (HIGH)'],
          ['Ejection Fraction', '60%', 'Preserved LV function'],
        ],
        notes: [
          'Lifestyle guidance reinforced and statin therapy continued. SYNTHETIC DEMO DATA.',
        ],
      }),
    },
  ];

  for (const doc of sampleDocs) {
    const filePath = path.join(HB_STORAGE_DIR, doc.objectKey);
    fs.writeFileSync(filePath, doc.buffer);
    const checksum = crypto.createHash('sha256').update(doc.buffer).digest('hex');
    await client.query(
      `INSERT INTO clinical_attachments (
        attachment_ref, person_code, encounter_ref, title, category_code, summary_note,
        display_filename, object_key, storage_driver, content_type, byte_length,
        digest_sha256, authored_by, created_ts, doc_status, synthetic_flag
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'local_fs',$9,$10,$11,$12,$13,'current',TRUE)
      ON CONFLICT (attachment_ref) DO UPDATE SET
        title = EXCLUDED.title,
        summary_note = EXCLUDED.summary_note,
        byte_length = EXCLUDED.byte_length,
        digest_sha256 = EXCLUDED.digest_sha256`,
      [
        doc.ref,
        doc.personCode,
        doc.encounterRef,
        doc.title,
        doc.category,
        doc.description,
        doc.filename,
        doc.objectKey,
        doc.contentType,
        doc.buffer.length,
        checksum,
        doc.authoredBy,
        doc.createdTs,
      ]
    );
  }
}
