import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';

import {
  createEmergencyAccessRequest,
  expireStaleEmergencySessions,
  getEmergencyProfileForSession,
  lookupPatientForEmergency,
  removePatientEmergencyContact,
  resolveHospitalDoctorActor,
  resolvePortalProviderActor,
  savePatientEmergencyContact,
} from '../src/services/emergencyService.js';
import { getEmergencyProfileBundle as getHospitalAEmergencyBundle } from '../../hospital-a-backend/src/fhirAdapter.js';
import { getEmergencyProfileBundle as getHospitalBEmergencyBundle } from '../../hospital-b-backend/src/fhirAdapter.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../../..');
dotenv.config({ path: path.join(ROOT, '.env') });

const hasPgAdmin = Boolean(process.env.PGADMIN_PASSWORD);

function adminClient(database = 'postgres') {
  return new pg.Client({
    host: process.env.PGHOST || 'localhost',
    port: Number(process.env.PGPORT || 5432),
    user: process.env.PGADMIN_USER || 'postgres',
    password: process.env.PGADMIN_PASSWORD,
    database,
  });
}

function makePool(database) {
  return new pg.Pool({
    host: process.env.PGHOST || 'localhost',
    port: Number(process.env.PGPORT || 5432),
    user: process.env.PGADMIN_USER || 'postgres',
    password: process.env.PGADMIN_PASSWORD,
    database,
  });
}

async function applyMigrations(dbName, dir) {
  const client = adminClient(dbName);
  await client.connect();
  try {
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
    for (const f of files) {
      const sql = fs.readFileSync(path.join(dir, f), 'utf8');
      await client.query(sql);
    }
  } finally {
    await client.end();
  }
}

test(
  'Emergency Access end-to-end policy, multi-hospital FHIR, conflicts, offline fallback, 30-min session, isolation, notifications, and immutable audit',
  { skip: !hasPgAdmin ? 'PGADMIN_PASSWORD not set in root .env' : false },
  async () => {
    const suffix = Date.now().toString().slice(-6);
    const dbSw = `swasthya_emg_test_sw_${suffix}`;
    const dbHa = `swasthya_emg_test_ha_${suffix}`;
    const dbHb = `swasthya_emg_test_hb_${suffix}`;

    const admin = adminClient('postgres');
    await admin.connect();
    await admin.query(`CREATE DATABASE "${dbSw}"`);
    await admin.query(`CREATE DATABASE "${dbHa}"`);
    await admin.query(`CREATE DATABASE "${dbHb}"`);

    let poolSw;
    let poolHa;
    let poolHb;

    try {
      await applyMigrations(dbSw, path.join(ROOT, 'database/swasthya_id/migrations'));
      await applyMigrations(dbHa, path.join(ROOT, 'database/hospital_a/migrations'));
      await applyMigrations(dbHb, path.join(ROOT, 'database/hospital_b/migrations'));

      poolSw = makePool(dbSw);
      poolHa = makePool(dbHa);
      poolHb = makePool(dbHb);

      // Seed synthetic hospitals
      const haRes = await poolSw.query(
        `INSERT INTO hospitals (code, name, city, status) VALUES ('hospital-a', 'Dhading Valley General Hospital', 'Dhading', 'ACTIVE') RETURNING *`
      );
      const hbRes = await poolSw.query(
        `INSERT INTO hospitals (code, name, city, status) VALUES ('hospital-b', 'Kathmandu Metro Care Hospital', 'Kathmandu', 'ACTIVE') RETURNING *`
      );
      const hospitalA = haRes.rows[0];
      const hospitalB = hbRes.rows[0];

      // Seed synthetic doctors (Hospital A & Hospital B) and one unauthorized staff user
      const uDrA = await poolSw.query(`INSERT INTO users (email, password_hash, role) VALUES ('dra@test.local', 'x', 'PROVIDER') RETURNING id`);
      const uDrB = await poolSw.query(`INSERT INTO users (email, password_hash, role) VALUES ('drb@test.local', 'x', 'PROVIDER') RETURNING id`);
      const uPat = await poolSw.query(`INSERT INTO users (email, password_hash, role) VALUES ('pat@test.local', 'x', 'PATIENT') RETURNING id`);
      const uPatEmpty = await poolSw.query(`INSERT INTO users (email, password_hash, role) VALUES ('empty@test.local', 'x', 'PATIENT') RETURNING id`);

      await poolSw.query(
        `INSERT INTO providers (user_id, hospital_id, provider_code, full_name, specialty, license_number, clinical_role, emergency_access_enabled, hms_identifier)
         VALUES ($1,$2,'DR-T1','Dr. Test Alpha','Emergency','LIC-T1','DOCTOR',TRUE,'dr.alpha')`,
        [uDrA.rows[0].id, hospitalA.id]
      );
      await poolSw.query(
        `INSERT INTO providers (user_id, hospital_id, provider_code, full_name, specialty, license_number, clinical_role, emergency_access_enabled, hms_identifier)
         VALUES ($1,$2,'DR-T2','Dr. Test Beta','Emergency','LIC-T2','PHYSICIAN',TRUE,'dr.beta@test.local')`,
        [uDrB.rows[0].id, hospitalB.id]
      );

      // Synthetic patient (starts DISABLED by default!)
      const pIns = await poolSw.query(
        `INSERT INTO patients (user_id, swasthya_id, full_name, date_of_birth, gender, phone, blood_group, emergency_contact, emergency_contact_name, emergency_contact_phone, emergency_contact_notify_enabled)
         VALUES ($1,'SW-99001','Synthetic Test Patient','1990-01-01','MALE','+977-9800001111','B+','Legacy Note (+977-9800009999)','Test Contact','+977-9800002222',FALSE)
         RETURNING id, emergency_access_enabled`,
        [uPat.rows[0].id]
      );
      assert.equal(pIns.rows[0].emergency_access_enabled, false);
      const patientId = pIns.rows[0].id;
      const patientUserId = uPat.rows[0].id;

      // Second patient with NO clinical records anywhere (enabled, legacy text only -> NOT a structured contact!)
      const pEmpty = await poolSw.query(
        `INSERT INTO patients (user_id, swasthya_id, full_name, date_of_birth, gender, phone, emergency_contact, emergency_access_enabled)
         VALUES ($1,'SW-99002','Synthetic Empty Patient','1992-02-02','FEMALE','+977-9800003333','Legacy Empty Note',TRUE)
         RETURNING id`,
        [uPatEmpty.rows[0].id]
      );

      // Mappings for SW-99001 across BOTH hospitals
      await poolSw.query(
        `INSERT INTO patient_hospital_mappings (patient_id, hospital_id, external_patient_id, mapping_status, verified_at)
         VALUES ($1,$2,'HA-901','VERIFIED',NOW()), ($1,$3,'HB-901','VERIFIED',NOW())`,
        [patientId, hospitalA.id, hospitalB.id]
      );

      // Seed Hospital A clinical records (CONFLICTING blood group A+, "None known" allergy, active + completed Rx, major surgery, critical + mild dx, unrelated lab/visit)
      await poolHa.query(
        `INSERT INTO patient_master (local_patient_id, full_name, dob, sex, blood_type, blood_type_updated_at, blood_type_verification_status, allergies_text, allergies_updated_at, allergies_verification_status)
         VALUES ('HA-901','Synthetic Test','1990-01-01','M','A+','2026-12-20T09:00:00Z','CLINICIAN_RECORDED','None known','2026-11-01T09:00:00Z','SELF_REPORTED')`
      );
      await poolHa.query(
        `INSERT INTO visit_history (visit_id, local_patient_id, visit_date, dept_name, attending_doctor, visit_type, chief_complaint, clinical_notes)
         VALUES ('HAV-1','HA-901','2026-12-20T09:00:00Z','ER','Dr. A','EMERGENCY','Private visit note','SECRET_CLINICAL_NOTE_MUST_NOT_LEAK')`
      );
      await poolHa.query(
        `INSERT INTO lab_reports (lab_id, local_patient_id, test_code, test_name, result_numeric, result_unit, collected_at, verified_by)
         VALUES ('HAL-1','HA-901','CBC-SEC','Secret General Lab',12.3,'g/dL','2026-12-20T09:00:00Z','LabTech')`
      );
      await poolHa.query(
        `INSERT INTO prescriptions (rx_id, local_patient_id, drug_code, drug_name, dosage, frequency, route, duration_days, prescribed_on, prescribed_by, rx_status)
         VALUES
           ('HARX-ACT','HA-901','AML5','Amlodipine 5 mg','5 mg','QD','Oral',30,'2026-12-10T09:00:00Z','Dr. A','active'),
           ('HARX-OLD','HA-901','AMX500','Completed Amoxicillin','500 mg','TID','Oral',5,'2025-01-01T09:00:00Z','Dr. A','completed')`
      );
      await poolHa.query(
        `INSERT INTO surgical_procedures (procedure_id, local_patient_id, procedure_code, procedure_name, performed_date, is_major, surgeon_name, verification_status, recorded_at)
         VALUES
           ('HASURG-1','HA-901','APP','Appendectomy','2020-05-10',TRUE,'Dr. Surgeon','CLINICIAN_RECORDED','2026-12-01T00:00:00Z'),
           ('HASURG-MIN','HA-901','SUT','Minor Suture Removal','2024-01-01',FALSE,'Dr. Nurse','CLINICIAN_RECORDED','2026-12-01T00:00:00Z')`
      );
      await poolHa.query(
        `INSERT INTO diagnosis_records (diag_id, local_patient_id, diagnosis_code, diagnosis_title, severity, clinical_status, diagnosed_date, recorded_by, is_critical)
         VALUES
           ('HADX-CRIT','HA-901','CAD','Severe Coronary Artery Disease','SEVERE','active','2026-03-01','Dr. A',TRUE),
           ('HADX-MILD','HA-901','FLU','Mild Seasonal Cold','MILD','active','2026-12-01','Dr. A',FALSE)`
      );

      // Seed Hospital B clinical records (CONFLICTING O+ lab-verified, Penicillin anaphylaxis, active Losartan, non-critical condition)
      await poolHb.query(
        `INSERT INTO person_registry (person_code, given_name, family_name, birth_date, gender_code, abo_group, abo_updated_ts, abo_verification_state, allergy_entries, allergies_updated_ts)
         VALUES ('HB-901','Synthetic','Test','1990-01-01','male','O+','2026-12-01T09:00:00Z','LAB_VERIFIED',
                 '[{"ref":"HBA-1","substance":"Penicillin","reaction":"anaphylaxis","verificationState":"CLINICIAN_RECORDED","updatedAt":"2026-12-22T09:00:00Z"}]'::jsonb,
                 '2026-12-22T09:00:00Z')`
      );
      await poolHb.query(
        `INSERT INTO medication_orders (order_ref, person_code, med_code, medication_label, sig_text, dose_value, dose_unit, schedule_code, course_days, ordered_ts, ordering_physician, order_state)
         VALUES ('HBM-ACT','HB-901','LOS25','Losartan 25 mg','1 tab QHS','25','mg','QHS',30,'2026-12-21T09:00:00Z','Dr. B','active')`
      );
      await poolHb.query(
        `INSERT INTO conditions (condition_ref, person_code, icd_synthetic_code, label, verification_state, lifecycle_state, onset_date, authored_by, criticality_level)
         VALUES ('HBC-NONCRIT','HB-901','RHIN','Allergic Rhinitis','confirmed','active','2026-12-10','Dr. B','NON_CRITICAL')`
      );

      // 1. Unauthorized role rejected & audited
      await assert.rejects(
        () =>
          resolveHospitalDoctorActor(
            {
              hospital: hospitalA,
              actor: { doctorExternalId: '99', doctorUsername: 'lab.tech', doctorName: 'Lab', doctorRole: 'LAB_TECH' },
            },
            poolSw
          ),
        (err) => err.code === 'ROLE_NOT_ALLOWED' && err.status === 403
      );

      // 2. Unregistered doctor rejected & audited
      await assert.rejects(
        () =>
          resolveHospitalDoctorActor(
            {
              hospital: hospitalA,
              actor: { doctorExternalId: '77', doctorUsername: 'ghost.doc', doctorName: 'Ghost', doctorRole: 'DOCTOR' },
            },
            poolSw
          ),
        (err) => err.code === 'DOCTOR_NOT_AUTHORIZED' && err.status === 403
      );

      // Resolve authorized doctors
      const actorA = await resolveHospitalDoctorActor(
        {
          hospital: hospitalA,
          actor: { doctorExternalId: '1', doctorUsername: 'dr.alpha', doctorName: 'Dr. Test Alpha', doctorRole: 'DOCTOR' },
        },
        poolSw
      );
      const actorB = await resolveHospitalDoctorActor(
        {
          hospital: hospitalB,
          actor: { doctorExternalId: '2', doctorUsername: 'dr.beta@test.local', doctorName: 'Dr. Test Beta', doctorRole: 'PHYSICIAN' },
        },
        poolSw
      );

      // 3. Lookup reveals identity confirmation ONLY — NO medical data or emergency preference
      const lookup = await lookupPatientForEmergency({ actor: actorA, swasthyaId: 'SW-99001' }, poolSw);
      assert.equal(lookup.swasthyaId, 'SW-99001');
      assert.equal(lookup.mappedHospitalCount, 2);
      assert.equal('bloodGroup' in lookup, false);
      assert.equal('emergencyAccessEnabled' in lookup, false);
      assert.equal('emergencyContact' in lookup, false);

      // 3b. Emergency contact save, edit, invalid overwrite protection, and removal persistence
      const savedContact = await savePatientEmergencyContact(
        {
          userId: patientUserId,
          role: 'PATIENT',
          patientId,
          input: { name: 'Sunita Shrestha', relationship: '', phone: '+977-9801003211', notifyEnabled: true },
        },
        poolSw
      );
      assert.equal(savedContact.hasContact, true);
      assert.equal(savedContact.name, 'Sunita Shrestha');
      assert.equal(savedContact.relationship, '');
      assert.equal(savedContact.phone, '+977-9801003211');
      assert.equal(savedContact.notifyEnabled, true);

      // Empty submission must fail validation AND leave saved contact intact!
      await assert.rejects(
        () =>
          savePatientEmergencyContact(
            {
              userId: patientUserId,
              role: 'PATIENT',
              patientId,
              input: { name: '', relationship: '', phone: '', notifyEnabled: false },
            },
            poolSw
          ),
        (err) => err.code === 'CONTACT_NAME_REQUIRED' && err.status === 400
      );
      const stillPersisted = await poolSw.query(
        `SELECT emergency_contact_name, emergency_contact_phone, emergency_contact_notify_enabled FROM patients WHERE id = $1`,
        [patientId]
      );
      assert.equal(stillPersisted.rows[0].emergency_contact_name, 'Sunita Shrestha');
      assert.equal(stillPersisted.rows[0].emergency_contact_phone, '+977-9801003211');
      assert.equal(stillPersisted.rows[0].emergency_contact_notify_enabled, true);

      // Editing updates existing row without duplicating
      const editedContact = await savePatientEmergencyContact(
        {
          userId: patientUserId,
          role: 'PATIENT',
          patientId,
          input: { name: 'Sunita K. Shrestha', relationship: 'Spouse', phone: '+977-9801003212', notifyEnabled: false },
        },
        poolSw
      );
      assert.equal(editedContact.name, 'Sunita K. Shrestha');
      assert.equal(editedContact.relationship, 'Spouse');
      assert.equal(editedContact.phone, '+977-9801003212');
      assert.equal(editedContact.notifyEnabled, false);

      // 4. Missing justification rejected & audited
      await assert.rejects(
        () =>
          createEmergencyAccessRequest(
            { actor: actorA, swasthyaId: 'SW-99001', reasonCode: 'UNCONSCIOUS_PATIENT', justification: 'short' },
            poolSw
          ),
        (err) => err.code === 'MISSING_JUSTIFICATION'
      );

      // 5. Disabled preference strictly denies request (no override!) & is audited
      await assert.rejects(
        () =>
          createEmergencyAccessRequest(
            {
              actor: actorA,
              swasthyaId: 'SW-99001',
              reasonCode: 'LIFE_THREATENING_EMERGENCY',
              justification: 'Patient arrived unconscious in emergency department.',
            },
            poolSw
          ),
        (err) => err.code === 'EMERGENCY_ACCESS_DISABLED' && err.status === 403
      );

      const deniedAudit = await poolSw.query(
        `SELECT decision, reason_code FROM audit_logs WHERE patient_id = $1 AND action = 'EMERGENCY_ACCESS_DENIED' AND reason_code = 'EMERGENCY_ACCESS_DISABLED'`,
        [patientId]
      );
      assert.equal(deniedAudit.rowCount, 1);

      // 6. Patient enables Emergency Access -> request GRANTED, contact notification SKIPPED (no permission)
      await poolSw.query(`UPDATE patients SET emergency_access_enabled = TRUE WHERE id = $1`, [patientId]);
      const granted = await createEmergencyAccessRequest(
        {
          actor: actorA,
          swasthyaId: 'SW-99001',
          reasonCode: 'UNCONSCIOUS_PATIENT',
          justification: 'Unconscious trauma patient requiring immediate medication and allergy check.',
        },
        poolSw
      );
      assert.equal(granted.decision, 'GRANTED');
      assert.equal(granted.durationMinutes, 30);
      assert.ok(granted.remainingSeconds > 1700 && granted.remainingSeconds <= 1800);

      const contactSkipped = granted.notificationStatus.find((n) => n.recipientType === 'EMERGENCY_CONTACT');
      assert.equal(contactSkipped.status, 'SKIPPED_NO_PERMISSION');

      // 7. Live multi-hospital FHIR retrieval (strictly 5 categories, conflicts flagged, no leaks!)
      const liveFetcher = async ({ hospitalCode, externalPatientId }) => {
        if (hospitalCode === 'hospital-a') {
          const b = await getHospitalAEmergencyBundle(externalPatientId, poolHa);
          return { ok: true, status: 'OK', resources: b.entry.map((e) => e.resource) };
        }
        const b = await getHospitalBEmergencyBundle(externalPatientId, poolHb);
        return { ok: true, status: 'OK', resources: b.entry.map((e) => e.resource) };
      };

      const profPayload = await getEmergencyProfileForSession(
        { sessionId: granted.sessionId, actor: actorA, fetcher: liveFetcher },
        poolSw
      );
      // Hospital integration channel must NOT receive central optional emergency contact
      assert.equal(profPayload.emergencyContact, null);

      // Central Swasthya ID Provider Portal session DOES receive saved optional emergency contact
      const portalActorA = await resolvePortalProviderActor(
        { role: 'PROVIDER', providerId: actorA.providerId },
        poolSw
      );
      const portalGranted = await createEmergencyAccessRequest(
        {
          actor: portalActorA,
          swasthyaId: 'SW-99001',
          reasonCode: 'UNCONSCIOUS_PATIENT',
          justification: 'Central provider portal authorized emergency view check.',
        },
        poolSw
      );
      const portalProf = await getEmergencyProfileForSession(
        { sessionId: portalGranted.sessionId, actor: portalActorA, fetcher: liveFetcher },
        poolSw
      );
      assert.deepEqual(portalProf.emergencyContact, {
        name: 'Sunita K. Shrestha',
        relationship: 'Spouse',
        phone: '+977-9801003212',
        notifyEnabled: false,
      });

      // Patient with ONLY legacy emergency_contact text must return emergencyContact: null even on Portal
      const portalEmptyGranted = await createEmergencyAccessRequest(
        {
          actor: portalActorA,
          swasthyaId: 'SW-99002',
          reasonCode: 'ACUTE_TRAUMA',
          justification: 'Verify legacy emergency text is not exposed as structured contact.',
        },
        poolSw
      );
      const portalEmptyProf = await getEmergencyProfileForSession(
        { sessionId: portalEmptyGranted.sessionId, actor: portalActorA, fetcher: liveFetcher },
        poolSw
      );
      assert.equal(portalEmptyProf.emergencyContact, null);

      // Removing emergency contact clears DB columns and hides it from subsequent authorized views
      const removedContact = await removePatientEmergencyContact(
        { userId: patientUserId, role: 'PATIENT', patientId },
        poolSw
      );
      assert.equal(removedContact.hasContact, false);
      const afterRemoveProf = await getEmergencyProfileForSession(
        { sessionId: portalGranted.sessionId, actor: portalActorA, fetcher: liveFetcher },
        poolSw
      );
      assert.equal(afterRemoveProf.emergencyContact, null);

      // Restore contact for downstream notification delivery test
      await savePatientEmergencyContact(
        {
          userId: patientUserId,
          role: 'PATIENT',
          patientId,
          input: { name: 'Test Contact', relationship: '', phone: '+977-9800002222', notifyEnabled: false },
        },
        poolSw
      );
      const cats = profPayload.profile.categories;

      // Blood group: latest is Hospital A (A+, 2026-12-20), conflicts with Hospital B (O+, 2026-12-01) and central B+!
      assert.equal(cats.bloodGroup.primary.value, 'A+');
      assert.equal(cats.bloodGroup.hasConflict, true);
      assert.equal(cats.bloodGroup.items.length, 3);
      assert.ok(cats.bloodGroup.items.some((i) => i.verificationStatus === 'SELF_REPORTED'));
      assert.ok(cats.bloodGroup.items.some((i) => i.verificationStatus === 'LAB_VERIFIED'));

      // Allergies: latest is Hospital B (Penicillin anaphylaxis), conflicts with Hospital A ("None known")
      assert.equal(cats.allergies.primary.sourceHospital.code, 'hospital-b');
      assert.equal(cats.allergies.hasConflict, true);

      // Medications: ONLY active Amlodipine + Losartan (NOT Completed Amoxicillin!)
      const medValues = cats.currentMedications.items.map((m) => m.value).join(' ');
      assert.match(medValues, /Amlodipine/);
      assert.match(medValues, /Losartan/);
      assert.doesNotMatch(medValues, /Completed Amoxicillin/);

      // Surgeries: ONLY major Appendectomy (NOT Minor Suture Removal!)
      assert.equal(cats.previousMajorSurgeries.items.length, 1);
      assert.equal(cats.previousMajorSurgeries.items[0].value, 'Appendectomy');

      // Critical conditions: ONLY Severe CAD (NOT Mild Seasonal Cold, NOT Allergic Rhinitis!)
      assert.equal(cats.criticalMedicalConditions.items.length, 1);
      assert.equal(cats.criticalMedicalConditions.items[0].value, 'Severe Coronary Artery Disease');

      // Ensure unrelated clinical notes & labs never leaked anywhere in payload
      const serialized = JSON.stringify(profPayload);
      assert.doesNotMatch(serialized, /SECRET_CLINICAL_NOTE_MUST_NOT_LEAK|Secret General Lab/);

      // 8. Offline hospital handling (Hospital B offline -> partial availability, Hospital A still returned!)
      const partialFetcher = async ({ hospitalCode, externalPatientId }) => {
        if (hospitalCode === 'hospital-a') {
          const b = await getHospitalAEmergencyBundle(externalPatientId, poolHa);
          return { ok: true, status: 'OK', resources: b.entry.map((e) => e.resource) };
        }
        return { ok: false, status: 'UNAVAILABLE', message: 'Hospital B is offline.' };
      };
      const partialPayload = await getEmergencyProfileForSession(
        { sessionId: granted.sessionId, actor: actorA, fetcher: partialFetcher },
        poolSw
      );
      assert.equal(partialPayload.profile.partialAvailability, true);
      assert.equal(partialPayload.profile.categories.bloodGroup.primary.value, 'A+');
      const hbStatus = partialPayload.profile.hospitalsStatus.find((h) => h.hospitalCode === 'hospital-b');
      assert.equal(hbStatus.status, 'UNAVAILABLE');

      // 9. Second doctor CANNOT inherit Doctor A's session!
      await assert.rejects(
        () => getEmergencyProfileForSession({ sessionId: granted.sessionId, actor: actorB, fetcher: liveFetcher }, poolSw),
        (err) => err.code === 'SESSION_OWNER_MISMATCH' && err.status === 403
      );

      // 10. Missing medical information clearly reports "Not recorded"
      const emptyGranted = await createEmergencyAccessRequest(
        {
          actor: actorB,
          swasthyaId: 'SW-99002',
          reasonCode: 'ACUTE_TRAUMA',
          justification: 'Emergency trauma check with no prior hospital records.',
        },
        poolSw
      );
      const emptyProf = await getEmergencyProfileForSession(
        { sessionId: emptyGranted.sessionId, actor: actorB, fetcher: liveFetcher },
        poolSw
      );
      assert.equal(emptyProf.profile.categories.bloodGroup.status, 'NOT_RECORDED');
      assert.equal(emptyProf.profile.categories.bloodGroup.displayValue, 'Not recorded');
      assert.equal(emptyProf.profile.categories.allergies.displayValue, 'Not recorded');

      // 11. Contact notification sent when permission enabled + SMS outage does NOT undo authorization!
      await poolSw.query(`UPDATE patients SET emergency_contact_notify_enabled = TRUE WHERE id = $1`, [patientId]);
      const grantedWithSmsFailure = await createEmergencyAccessRequest(
        {
          actor: actorB,
          swasthyaId: 'SW-99001',
          reasonCode: 'CARDIAC_OR_RESPIRATORY_ARREST',
          justification: 'Patient in acute cardiac distress requiring immediate emergency review.',
          smsAdapter: {
            channel: 'SMS_GATEWAY',
            sendSms: async () => ({ ok: false, error: 'SIMULATED_OUTAGE' }),
          },
        },
        poolSw
      );
      assert.equal(grantedWithSmsFailure.decision, 'GRANTED');
      assert.ok(
        grantedWithSmsFailure.notificationStatus.some((n) => n.recipientType === 'EMERGENCY_CONTACT' && n.status === 'FAILED')
      );
      const failedNotifAudit = await poolSw.query(
        `SELECT COUNT(*)::int AS c FROM audit_logs WHERE emergency_session_id = $1 AND action = 'EMERGENCY_NOTIFICATION_FAILED'`,
        [grantedWithSmsFailure.sessionId]
      );
      assert.ok(failedNotifAudit.rows[0].c >= 1);

      // Verify notification previews contain zero medical details
      const previews = await poolSw.query(`SELECT message_preview FROM notification_deliveries WHERE patient_id = $1`, [patientId]);
      for (const row of previews.rows) {
        assert.doesNotMatch(row.message_preview, /A\+|O\+|B\+|Penicillin|Amlodipine|Losartan|Appendectomy|Coronary/i);
      }

      // 12. Server-side 30-minute expiry enforced & audited ONCE
      await poolSw.query(
        `UPDATE emergency_access_sessions SET started_at = NOW() - INTERVAL '31 minutes', expires_at = NOW() - INTERVAL '1 minute' WHERE id = $1`,
        [granted.sessionId]
      );
      await assert.rejects(
        () => getEmergencyProfileForSession({ sessionId: granted.sessionId, actor: actorA, fetcher: liveFetcher }, poolSw),
        (err) => err.code === 'SESSION_EXPIRED' && err.status === 410
      );
      await expireStaleEmergencySessions(poolSw);
      const expAudits = await poolSw.query(
        `SELECT COUNT(*)::int AS c FROM audit_logs WHERE emergency_session_id = $1 AND action = 'EMERGENCY_SESSION_EXPIRED'`,
        [granted.sessionId]
      );
      assert.equal(expAudits.rows[0].c, 1);

      // 13. Mid-session revocation if patient disables Emergency Access
      await poolSw.query(`UPDATE patients SET emergency_access_enabled = FALSE WHERE id = $1`, [patientId]);
      await assert.rejects(
        () => getEmergencyProfileForSession({ sessionId: grantedWithSmsFailure.sessionId, actor: actorB, fetcher: liveFetcher }, poolSw),
        (err) => err.code === 'EMERGENCY_ACCESS_DISABLED' && err.status === 403
      );

      // 14. Immutable audit log trigger prevents UPDATE and DELETE of emergency audit rows!
      await assert.rejects(() =>
        poolSw.query(`DELETE FROM audit_logs WHERE action LIKE 'EMERGENCY_%'`)
      );
      await assert.rejects(() =>
        poolSw.query(`UPDATE audit_logs SET reason_code = 'TAMPERED' WHERE action LIKE 'EMERGENCY_%'`)
      );

      // 15. Verify no sensitive clinical values leaked inside audit_logs.metadata
      const auditMeta = await poolSw.query(`SELECT metadata FROM audit_logs WHERE action LIKE 'EMERGENCY_%'`);
      for (const row of auditMeta.rows) {
        assert.doesNotMatch(JSON.stringify(row.metadata), /Penicillin|Amlodipine|Losartan|Appendectomy|Coronary/i);
      }
    } finally {
      if (poolSw) await poolSw.end().catch(() => {});
      if (poolHa) await poolHa.end().catch(() => {});
      if (poolHb) await poolHb.end().catch(() => {});
      for (const name of [dbSw, dbHa, dbHb]) {
        await admin.query(
          `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
          [name]
        ).catch(() => {});
        await admin.query(`DROP DATABASE IF EXISTS "${name}"`).catch(() => {});
      }
      await admin.end().catch(() => {});
    }
  }
);
