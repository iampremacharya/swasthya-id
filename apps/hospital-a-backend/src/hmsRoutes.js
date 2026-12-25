import crypto from 'node:crypto';
import express from 'express';
import { z } from 'zod';
import { config } from './config.js';
import { pool } from './db.js';
import { generateOpaqueToken, sha256Hex, verifyPassword } from './crypto.js';
import {
  createCentralLinkRequest,
  fetchCentralLinkStatus,
  centralEmergencyLookup,
  centralEmergencyCreateRequest,
  centralEmergencyListSessions,
  centralEmergencyGetProfile,
} from './centralClient.js';
import { parseSingleFileMultipart } from './multipart.js';
import {
  buildContentDisposition,
  deleteFile,
  fileExists,
  openReadStream,
  saveFile,
  validateUploadedFile,
} from './storage.js';

export const hmsRouter = express.Router();

const DOC_CATEGORIES = [
  'BLOOD_TEST',
  'RADIOLOGY_REPORT',
  'XRAY_IMAGE',
  'PRESCRIPTION',
  'DISCHARGE_SUMMARY',
  'CONSULTATION_REPORT',
  'DIAGNOSTIC_IMAGE',
  'OTHER',
];

const loginSchema = z.object({
  username: z.string().min(2).max(80),
  password: z.string().min(1).max(200),
});

const patientRegisterSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required.').max(120),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.').optional().or(z.literal('')),
  ageYears: z.coerce.number().int().min(0).max(125).optional().nullable(),
  sex: z.enum(['M', 'F', 'O']),
  phoneNumber: z.string().trim().max(32).optional().default(''),
  district: z.string().trim().max(64).optional().default(''),
  municipality: z.string().trim().max(128).optional().default(''),
  addressLine: z.string().trim().max(240).optional().default(''),
  bloodType: z.string().trim().max(8).optional().default(''),
  allergiesText: z.string().trim().max(400).optional().default(''),
  emergencyContact: z.string().trim().max(160).optional().default(''),
  swasthyaId: z.string().trim().max(32).optional().default(''),
});

const linkSwasthyaSchema = z.object({
  swasthyaId: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^SW-\d{4,8}$/, 'Enter a valid Swasthya ID (for example: SW-10001).'),
});

const visitSchema = z.object({
  localPatientId: z.string().min(2).max(32),
  deptName: z.string().min(2).max(64),
  visitType: z.enum(['OPD', 'EMERGENCY', 'IPD', 'FOLLOW_UP']),
  chiefComplaint: z.string().min(3).max(500),
  clinicalNotes: z.string().max(2000).optional().default(''),
  visitDate: z.string().optional(),
});

const diagnosisSchema = z.object({
  localPatientId: z.string().min(2).max(32),
  visitId: z.string().max(32).optional().nullable(),
  diagnosisCode: z.string().trim().min(2).max(32),
  diagnosisTitle: z.string().trim().min(2).max(180),
  severity: z.enum(['MILD', 'MODERATE', 'SEVERE']).default('MODERATE'),
  clinicalStatus: z.enum(['active', 'resolved', 'remission']).default('active'),
  diagnosedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().max(1000).optional().default(''),
  isCritical: z.boolean().optional().default(false),
  verificationStatus: z.enum(['LAB_VERIFIED', 'CLINICIAN_RECORDED', 'SELF_REPORTED', 'UNVERIFIED']).optional().default('CLINICIAN_RECORDED'),
});

const emergencyBasicsSchema = z.object({
  bloodType: z.string().trim().max(8).optional(),
  bloodTypeVerificationStatus: z.enum(['LAB_VERIFIED', 'CLINICIAN_RECORDED', 'SELF_REPORTED', 'UNVERIFIED']).optional(),
  allergiesText: z.string().trim().max(400).optional(),
  allergiesVerificationStatus: z.enum(['LAB_VERIFIED', 'CLINICIAN_RECORDED', 'SELF_REPORTED', 'UNVERIFIED']).optional(),
});

const surgerySchema = z.object({
  localPatientId: z.string().min(2).max(32),
  visitId: z.string().max(32).optional().nullable(),
  procedureCode: z.string().trim().min(2).max(32),
  procedureName: z.string().trim().min(2).max(180),
  performedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.'),
  isMajor: z.boolean().optional().default(true),
  outcomeSummary: z.string().max(500).optional().default(''),
  verificationStatus: z.enum(['LAB_VERIFIED', 'CLINICIAN_RECORDED', 'SELF_REPORTED', 'UNVERIFIED']).optional().default('CLINICIAN_RECORDED'),
});

const emgLookupSchema = z.object({
  swasthyaId: z.string().trim().toUpperCase().regex(/^SW-\d{4,8}$/, 'Enter a valid Swasthya ID (for example: SW-10001).'),
});

const emgRequestSchema = z.object({
  swasthyaId: z.string().trim().toUpperCase().regex(/^SW-\d{4,8}$/, 'Enter a valid Swasthya ID (for example: SW-10001).'),
  reasonCode: z.enum([
    'UNCONSCIOUS_PATIENT',
    'LIFE_THREATENING_EMERGENCY',
    'ACUTE_TRAUMA',
    'CARDIAC_OR_RESPIRATORY_ARREST',
    'SEVERE_ALLERGIC_REACTION',
    'IMMEDIATE_SURGICAL_INTERVENTION',
    'OTHER_CRITICAL_EMERGENCY',
  ]),
  justification: z.string().trim().min(10, 'Provide a clear emergency justification (at least 10 characters).').max(500),
});

const labSchema = z.object({
  localPatientId: z.string().min(2).max(32),
  visitId: z.string().max(32).optional().nullable(),
  testCode: z.string().min(2).max(32),
  testName: z.string().min(2).max(120),
  resultNumeric: z.number().optional().nullable(),
  resultText: z.string().max(64).optional().nullable(),
  resultUnit: z.string().max(32).optional().default(''),
  referenceRange: z.string().max(64).optional().default(''),
  abnormalFlag: z.enum(['NORMAL', 'HIGH', 'LOW', 'ABNORMAL']).default('NORMAL'),
});

const imagingSchema = z.object({
  localPatientId: z.string().min(2).max(32),
  visitId: z.string().max(32).optional().nullable(),
  modality: z.string().trim().min(2).max(32),
  studyCode: z.string().trim().min(2).max(32),
  studyTitle: z.string().trim().min(2).max(180),
  findings: z.string().trim().min(2).max(2000),
  impression: z.string().trim().min(2).max(1000),
});

const prescriptionSchema = z.object({
  localPatientId: z.string().min(2).max(32),
  visitId: z.string().max(32).optional().nullable(),
  drugCode: z.string().trim().min(2).max(32),
  drugName: z.string().trim().min(2).max(180),
  dosage: z.string().trim().min(1).max(64),
  frequency: z.string().trim().min(1).max(64),
  route: z.string().trim().min(1).max(32).default('Oral'),
  durationDays: z.coerce.number().int().min(1).max(365),
  instructions: z.string().max(1000).optional().default(''),
  rxStatus: z.enum(['active', 'completed', 'stopped']).default('active'),
});

const docMetaSchema = z.object({
  title: z.string().trim().min(2, 'Document title is required.').max(180),
  category: z.enum(DOC_CATEGORIES),
  description: z.string().trim().max(1000).optional().default(''),
  visitId: z.string().trim().max(32).optional().nullable(),
});

function normalizeDigits(phone) {
  return String(phone || '').replace(/\D+/g, '');
}

function makeShortId(prefix) {
  return `${prefix}-${Date.now().toString().slice(-5)}${crypto.randomBytes(1).toString('hex').toUpperCase()}`;
}

async function nextLocalPatientId() {
  const maxRes = await pool.query(
    `SELECT COALESCE(MAX(CAST(SUBSTRING(local_patient_id FROM 4) AS INTEGER)), 215) AS max_num
     FROM patient_master
     WHERE local_patient_id ~ '^HA-[0-9]+$'`
  );
  return `HA-${Number(maxRes.rows[0].max_num) + 1}`;
}

async function assertValidVisitForPatient(visitId, localPatientId) {
  if (!visitId) return null;
  const r = await pool.query(
    'SELECT visit_id FROM visit_history WHERE visit_id = $1 AND local_patient_id = $2',
    [visitId, localPatientId]
  );
  if (r.rowCount === 0) {
    const err = new Error('Selected clinical encounter does not belong to this patient.');
    err.code = 'INVALID_VISIT';
    err.status = 400;
    throw err;
  }
  return r.rows[0].visit_id;
}

async function requireStaff(req, res, next) {
  try {
    const rawToken = req.cookies?.[config.cookieName];
    if (!rawToken) {
      return res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Hospital A staff sign-in required.' } });
    }
    const tokenHash = sha256Hex(rawToken);
    const result = await pool.query(
      `SELECT u.staff_id, u.username, u.full_name, u.role, u.department
       FROM staff_sessions s
       JOIN staff_users u ON u.staff_id = s.staff_id
       WHERE s.session_token_hash = $1 AND s.expires_at > NOW() AND u.active = TRUE`,
      [tokenHash]
    );
    if (result.rowCount === 0) {
      return res.status(401).json({ success: false, error: { code: 'SESSION_EXPIRED', message: 'HMS session expired. Please sign in again.' } });
    }
    req.staff = result.rows[0];
    next();
  } catch (err) {
    next(err);
  }
}

async function syncPendingLinkForPatient(patientRow) {
  if (!patientRow || patientRow.swasthya_link_status !== 'PENDING' || !patientRow.link_request_id) {
    return patientRow;
  }
  const remote = await fetchCentralLinkStatus(patientRow.link_request_id);
  if (!remote.ok || !remote.data) {
    return patientRow;
  }
  const remoteStatus = remote.data.status;
  let newStatus = patientRow.swasthya_link_status;
  let linkedAt = patientRow.linked_at;
  if (remoteStatus === 'VERIFIED') {
    newStatus = 'VERIFIED';
    linkedAt = remote.data.verifiedAt || new Date().toISOString();
  } else if (remoteStatus === 'REJECTED') {
    newStatus = 'REJECTED';
  } else if (remoteStatus === 'EXPIRED' || remoteStatus === 'CANCELLED') {
    newStatus = 'FAILED';
  }
  if (newStatus !== patientRow.swasthya_link_status) {
    const updated = await pool.query(
      `UPDATE patient_master
       SET swasthya_link_status = $2,
           linked_swasthya_id = COALESCE($3, linked_swasthya_id),
           linked_at = COALESCE($4::timestamptz, linked_at)
       WHERE local_patient_id = $1
       RETURNING *`,
      [patientRow.local_patient_id, newStatus, remote.data.swasthyaId || null, linkedAt]
    );
    return updated.rows[0];
  }
  return patientRow;
}

async function initiateCentralLink({ localPatientId, swasthyaId, staffName }) {
  const remote = await createCentralLinkRequest({
    swasthyaId,
    externalPatientId: localPatientId,
    externalPatientLabel: `${localPatientId} at ${config.hospital.name}`,
    staffName,
  });

  if (!remote.ok) {
    await pool.query(
      `UPDATE patient_master
       SET linked_swasthya_id = $2, swasthya_link_status = 'FAILED', link_request_id = NULL
       WHERE local_patient_id = $1 AND swasthya_link_status <> 'VERIFIED'`,
      [localPatientId, swasthyaId]
    );
    return {
      ok: false,
      linkStatus: 'FAILED',
      code: remote.code,
      message: remote.message,
    };
  }

  const d = remote.data;
  if (d.status === 'ALREADY_VERIFIED') {
    await pool.query(
      `UPDATE patient_master
       SET linked_swasthya_id = $2, swasthya_link_status = 'VERIFIED', linked_at = COALESCE(linked_at, NOW())
       WHERE local_patient_id = $1`,
      [localPatientId, swasthyaId]
    );
    return {
      ok: true,
      linkStatus: 'VERIFIED',
      requestId: d.requestId || null,
      message: 'This Hospital A patient is already verified and linked to that Swasthya ID.',
    };
  }

  await pool.query(
    `UPDATE patient_master
     SET linked_swasthya_id = $2, swasthya_link_status = 'PENDING', link_request_id = $3
     WHERE local_patient_id = $1`,
    [localPatientId, swasthyaId, d.requestId]
  );

  return {
    ok: true,
    linkStatus: 'PENDING',
    requestId: d.requestId,
    expiresAt: d.expiresAt,
    verificationMode: d.verificationMode,
    message:
      'Linking request sent to Swasthya ID. Status is PENDING until the patient verifies ownership via simulated OTP in their Swasthya ID Portal.',
  };
}

// ============================================================================
// STAFF AUTH
// ============================================================================
hmsRouter.post('/auth/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_INPUT', message: 'Username and password are required.' } });
    }
    const { username, password } = parsed.data;
    const found = await pool.query(
      `SELECT staff_id, username, password_hash, full_name, role, department, active
       FROM staff_users WHERE username = $1`,
      [username.trim().toLowerCase()]
    );
    if (found.rowCount === 0 || !found.rows[0].active || !verifyPassword(password, found.rows[0].password_hash)) {
      return res.status(401).json({ success: false, error: { code: 'INVALID_CREDENTIALS', message: 'Invalid Hospital A HMS credentials.' } });
    }
    const user = found.rows[0];
    const token = generateOpaqueToken(32);
    const expiresAt = new Date(Date.now() + config.sessionTtlHours * 3600 * 1000);
    await pool.query(
      `INSERT INTO staff_sessions (session_token_hash, staff_id, expires_at) VALUES ($1, $2, $3)`,
      [sha256Hex(token), user.staff_id, expiresAt]
    );
    res.cookie(config.cookieName, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.env === 'production',
      expires: expiresAt,
      path: '/',
    });
    res.json({
      success: true,
      data: {
        staff: {
          staffId: user.staff_id,
          username: user.username,
          fullName: user.full_name,
          role: user.role,
          department: user.department,
        },
        hospital: config.hospital,
      },
    });
  } catch (err) {
    next(err);
  }
});

hmsRouter.post('/auth/logout', async (req, res, next) => {
  try {
    const rawToken = req.cookies?.[config.cookieName];
    if (rawToken) {
      await pool.query(`DELETE FROM staff_sessions WHERE session_token_hash = $1`, [sha256Hex(rawToken)]);
    }
    res.clearCookie(config.cookieName, { path: '/' });
    res.json({ success: true, data: { loggedOut: true } });
  } catch (err) {
    next(err);
  }
});

hmsRouter.get('/auth/me', requireStaff, (req, res) => {
  res.json({
    success: true,
    data: {
      staff: {
        staffId: req.staff.staff_id,
        username: req.staff.username,
        fullName: req.staff.full_name,
        role: req.staff.role,
        department: req.staff.department,
      },
      hospital: config.hospital,
    },
  });
});

// ============================================================================
// OVERVIEW & PATIENT MANAGEMENT
// ============================================================================
hmsRouter.get('/overview', requireStaff, async (_req, res, next) => {
  try {
    const [pCount, vCount, lCount, rxCount, iCount, docCount] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS c FROM patient_master'),
      pool.query('SELECT COUNT(*)::int AS c FROM visit_history'),
      pool.query('SELECT COUNT(*)::int AS c FROM lab_reports'),
      pool.query('SELECT COUNT(*)::int AS c FROM prescriptions'),
      pool.query('SELECT COUNT(*)::int AS c FROM imaging_diagnostics'),
      pool.query('SELECT COUNT(*)::int AS c FROM medical_documents'),
    ]);
    res.json({
      success: true,
      data: {
        hospital: config.hospital,
        databaseLabel: 'swasthya_hospital_a (Traditional Relational HMS)',
        counts: {
          patients: pCount.rows[0].c,
          visits: vCount.rows[0].c,
          labReports: lCount.rows[0].c,
          prescriptions: rxCount.rows[0].c,
          imaging: iCount.rows[0].c,
          documents: docCount.rows[0].c,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

hmsRouter.get('/patients', requireStaff, async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const pattern = search ? `%${search}%` : null;
    const result = await pool.query(
      `SELECT pm.local_patient_id, pm.full_name, pm.dob, pm.sex, pm.phone_number, pm.district,
              pm.municipality, pm.address_line, pm.blood_type, pm.allergies_text, pm.emergency_contact,
              pm.registered_on, pm.linked_swasthya_id, pm.swasthya_link_status, pm.link_request_id, pm.linked_at,
              (SELECT COUNT(*)::int FROM visit_history v WHERE v.local_patient_id = pm.local_patient_id) AS visit_count,
              (SELECT COUNT(*)::int FROM lab_reports l WHERE l.local_patient_id = pm.local_patient_id) AS lab_count,
              (SELECT COUNT(*)::int FROM medical_documents d WHERE d.local_patient_id = pm.local_patient_id) AS doc_count
       FROM patient_master pm
       WHERE ($1::text IS NULL
          OR pm.local_patient_id ILIKE $1
          OR pm.full_name ILIKE $1
          OR COALESCE(pm.phone_number, '') ILIKE $1
          OR COALESCE(pm.linked_swasthya_id, '') ILIKE $1)
       ORDER BY pm.local_patient_id ASC`,
      [pattern]
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

hmsRouter.post('/patients', requireStaff, async (req, res, next) => {
  try {
    const parsed = patientRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid patient registration details.' },
      });
    }
    const d = parsed.data;
    let dob = d.dob ? d.dob.trim() : '';
    let dobEstimated = false;
    if (!dob) {
      if (d.ageYears === null || d.ageYears === undefined) {
        return res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Provide either a Date of Birth or Age in years.' },
        });
      }
      const year = new Date().getUTCFullYear() - d.ageYears;
      dob = `${year}-01-01`;
      dobEstimated = true;
    }

    const swasthyaId = d.swasthyaId ? d.swasthyaId.trim().toUpperCase() : '';
    if (swasthyaId && !/^SW-\d{4,8}$/.test(swasthyaId)) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_SWASTHYA_ID', message: 'Optional Swasthya ID must look like SW-10001.' },
      });
    }

    // Accidental duplicate prevention (exact normalized name+dob, phone+dob, or phone+name)
    const normalizedName = d.fullName.trim().toLowerCase().replace(/\s+/g, ' ');
    const phoneDigits = normalizeDigits(d.phoneNumber);
    const dupCheck = await pool.query(
      `SELECT local_patient_id, full_name, dob, phone_number
       FROM patient_master
       WHERE (LOWER(REGEXP_REPLACE(TRIM(full_name), '\\s+', ' ', 'g')) = $1 AND dob = $2::date)
          OR ($3 <> '' AND REGEXP_REPLACE(COALESCE(phone_number, ''), '\\D', '', 'g') = $3 AND dob = $2::date)
          OR ($3 <> '' AND REGEXP_REPLACE(COALESCE(phone_number, ''), '\\D', '', 'g') = $3
              AND LOWER(REGEXP_REPLACE(TRIM(full_name), '\\s+', ' ', 'g')) = $1)`,
      [normalizedName, dob, phoneDigits]
    );
    if (dupCheck.rowCount > 0) {
      return res.status(409).json({
        success: false,
        error: {
          code: 'DUPLICATE_PATIENT',
          message: `Possible duplicate registration found: ${dupCheck.rows.map((r) => `${r.local_patient_id} (${r.full_name})`).join(', ')}. Open the existing patient record instead.`,
          existingPatients: dupCheck.rows,
        },
      });
    }

    let localPatientId = await nextLocalPatientId();
    let inserted = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const resIns = await pool.query(
          `INSERT INTO patient_master (
            local_patient_id, full_name, dob, sex, phone_number, district, municipality,
            address_line, blood_type, allergies_text, emergency_contact, registered_on,
            swasthya_link_status
          ) VALUES ($1,$2,$3::date,$4,$5,$6,$7,$8,$9,$10,$11,CURRENT_DATE,'UNLINKED')
          RETURNING *`,
          [
            localPatientId,
            d.fullName.trim(),
            dob,
            d.sex,
            d.phoneNumber || null,
            d.district || null,
            d.municipality || null,
            d.addressLine || null,
            d.bloodType || null,
            d.allergiesText || null,
            d.emergencyContact || null,
          ]
        );
        inserted = resIns.rows[0];
        break;
      } catch (err) {
        if (err.code === '23505') {
          localPatientId = await nextLocalPatientId();
          continue;
        }
        throw err;
      }
    }

    let linkResult = null;
    if (swasthyaId) {
      linkResult = await initiateCentralLink({
        localPatientId: inserted.local_patient_id,
        swasthyaId,
        staffName: `${req.staff.full_name} (${req.staff.role})`,
      });
      const refreshed = await pool.query('SELECT * FROM patient_master WHERE local_patient_id = $1', [inserted.local_patient_id]);
      inserted = refreshed.rows[0];
    }

    res.status(201).json({
      success: true,
      data: {
        patient: inserted,
        dobEstimated,
        linkResult,
      },
    });
  } catch (err) {
    next(err);
  }
});

hmsRouter.get('/patients/:id', requireStaff, async (req, res, next) => {
  try {
    const id = req.params.id;
    const patientRes = await pool.query('SELECT * FROM patient_master WHERE local_patient_id = $1', [id]);
    if (patientRes.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Local patient not found in Hospital A.' } });
    }
    const patient = await syncPendingLinkForPatient(patientRes.rows[0]);
    const [visits, diagnoses, labs, imaging, prescriptions, documents, surgeries] = await Promise.all([
      pool.query('SELECT * FROM visit_history WHERE local_patient_id = $1 ORDER BY visit_date DESC', [id]),
      pool.query('SELECT * FROM diagnosis_records WHERE local_patient_id = $1 ORDER BY diagnosed_date DESC', [id]),
      pool.query('SELECT * FROM lab_reports WHERE local_patient_id = $1 ORDER BY collected_at DESC', [id]),
      pool.query('SELECT * FROM imaging_diagnostics WHERE local_patient_id = $1 ORDER BY performed_at DESC', [id]),
      pool.query('SELECT * FROM prescriptions WHERE local_patient_id = $1 ORDER BY prescribed_on DESC', [id]),
      pool.query(
        `SELECT doc_id, local_patient_id, visit_id, doc_title, doc_category, description,
                original_filename, storage_backend, mime_type, file_size_bytes,
                sha256_checksum, uploaded_by, uploaded_at, status, is_synthetic
         FROM medical_documents
         WHERE local_patient_id = $1
         ORDER BY uploaded_at DESC`,
        [id]
      ),
      pool.query('SELECT * FROM surgical_procedures WHERE local_patient_id = $1 ORDER BY performed_date DESC', [id]),
    ]);
    res.json({
      success: true,
      data: {
        patient,
        visits: visits.rows,
        diagnoses: diagnoses.rows,
        labs: labs.rows,
        imaging: imaging.rows,
        prescriptions: prescriptions.rows,
        documents: documents.rows,
        surgeries: surgeries.rows,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Link an existing local patient to a Swasthya ID (creates PENDING request; never auto-verifies!)
hmsRouter.post('/patients/:id/link-swasthya', requireStaff, async (req, res, next) => {
  try {
    const parsed = linkSwasthyaSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_SWASTHYA_ID', message: parsed.error.issues[0]?.message || 'Enter a valid Swasthya ID.' },
      });
    }
    const found = await pool.query('SELECT * FROM patient_master WHERE local_patient_id = $1', [req.params.id]);
    if (found.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PATIENT_NOT_FOUND', message: 'Hospital A patient not found.' } });
    }
    const patient = found.rows[0];
    if (patient.swasthya_link_status === 'VERIFIED') {
      return res.status(409).json({
        success: false,
        error: { code: 'ALREADY_LINKED', message: `Patient ${patient.local_patient_id} is already verified and linked to ${patient.linked_swasthya_id}.` },
      });
    }

    const linkResult = await initiateCentralLink({
      localPatientId: patient.local_patient_id,
      swasthyaId: parsed.data.swasthyaId,
      staffName: `${req.staff.full_name} (${req.staff.role})`,
    });
    const refreshed = await pool.query('SELECT * FROM patient_master WHERE local_patient_id = $1', [patient.local_patient_id]);
    res.status(linkResult.ok ? 200 : 502).json({
      success: linkResult.ok,
      data: linkResult.ok ? { patient: refreshed.rows[0], linkResult } : undefined,
      error: !linkResult.ok ? { code: linkResult.code || 'LINK_FAILED', message: linkResult.message } : undefined,
    });
  } catch (err) {
    next(err);
  }
});

hmsRouter.post('/patients/:id/sync-link', requireStaff, async (req, res, next) => {
  try {
    const found = await pool.query('SELECT * FROM patient_master WHERE local_patient_id = $1', [req.params.id]);
    if (found.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PATIENT_NOT_FOUND', message: 'Hospital A patient not found.' } });
    }
    const patient = await syncPendingLinkForPatient(found.rows[0]);
    res.json({ success: true, data: { patient } });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// CLINICAL RECORDS (ENCOUNTERS, DIAGNOSES, LABS, IMAGING, PRESCRIPTIONS)
// ============================================================================
hmsRouter.post('/visits', requireStaff, async (req, res, next) => {
  try {
    const parsed = visitSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid visit details.' } });
    }
    const { localPatientId, deptName, visitType, chiefComplaint, clinicalNotes, visitDate } = parsed.data;
    const exists = await pool.query('SELECT 1 FROM patient_master WHERE local_patient_id = $1', [localPatientId]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PATIENT_NOT_FOUND', message: 'Hospital A patient not found.' } });
    }
    const parsedDate = visitDate ? new Date(visitDate) : new Date();
    const effectiveDate = Number.isNaN(parsedDate.valueOf()) ? new Date() : parsedDate;
    const visitId = makeShortId('HA-V');
    const inserted = await pool.query(
      `INSERT INTO visit_history (visit_id, local_patient_id, visit_date, dept_name, attending_doctor, visit_type, chief_complaint, clinical_notes, discharge_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'COMPLETED')
       RETURNING *`,
      [visitId, localPatientId, effectiveDate.toISOString(), deptName, req.staff.full_name, visitType, chiefComplaint, clinicalNotes]
    );
    res.status(201).json({ success: true, data: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
});

hmsRouter.post('/diagnoses', requireStaff, async (req, res, next) => {
  try {
    const parsed = diagnosisSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid diagnosis details.' } });
    }
    const d = parsed.data;
    const exists = await pool.query('SELECT 1 FROM patient_master WHERE local_patient_id = $1', [d.localPatientId]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PATIENT_NOT_FOUND', message: 'Hospital A patient not found.' } });
    }
    const visitId = await assertValidVisitForPatient(d.visitId || null, d.localPatientId);
    const diagId = makeShortId('HA-D');
    const inserted = await pool.query(
      `INSERT INTO diagnosis_records (diag_id, local_patient_id, visit_id, diagnosis_code, diagnosis_title, severity, clinical_status, diagnosed_date, notes, recorded_by, is_critical, verification_status, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,COALESCE($8::date, CURRENT_DATE),$9,$10,$11,$12,NOW())
       RETURNING *`,
      [diagId, d.localPatientId, visitId, d.diagnosisCode, d.diagnosisTitle, d.severity, d.clinicalStatus, d.diagnosedDate || null, d.notes, req.staff.full_name, Boolean(d.isCritical), d.verificationStatus]
    );
    res.status(201).json({ success: true, data: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
});

hmsRouter.post('/labs', requireStaff, async (req, res, next) => {
  try {
    const parsed = labSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid lab report details.' } });
    }
    const d = parsed.data;
    const exists = await pool.query('SELECT 1 FROM patient_master WHERE local_patient_id = $1', [d.localPatientId]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PATIENT_NOT_FOUND', message: 'Hospital A patient not found.' } });
    }
    const visitId = await assertValidVisitForPatient(d.visitId || null, d.localPatientId);
    const labId = makeShortId('HA-L');
    const inserted = await pool.query(
      `INSERT INTO lab_reports (lab_id, local_patient_id, visit_id, test_code, test_name, result_numeric, result_text, result_unit, reference_range, abnormal_flag, collected_at, verified_by, report_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW(),$11,'final')
       RETURNING *`,
      [labId, d.localPatientId, visitId, d.testCode, d.testName, d.resultNumeric ?? null, d.resultText ?? null, d.resultUnit, d.referenceRange, d.abnormalFlag, req.staff.full_name]
    );
    res.status(201).json({ success: true, data: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
});

hmsRouter.post('/imaging', requireStaff, async (req, res, next) => {
  try {
    const parsed = imagingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid imaging report details.' } });
    }
    const d = parsed.data;
    const exists = await pool.query('SELECT 1 FROM patient_master WHERE local_patient_id = $1', [d.localPatientId]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PATIENT_NOT_FOUND', message: 'Hospital A patient not found.' } });
    }
    const visitId = await assertValidVisitForPatient(d.visitId || null, d.localPatientId);
    const reportId = makeShortId('HA-I');
    const inserted = await pool.query(
      `INSERT INTO imaging_diagnostics (report_id, local_patient_id, visit_id, modality, study_code, study_title, findings, impression, performed_at, radiologist_name, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW(),$9,'final')
       RETURNING *`,
      [reportId, d.localPatientId, visitId, d.modality, d.studyCode, d.studyTitle, d.findings, d.impression, req.staff.full_name]
    );
    res.status(201).json({ success: true, data: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
});

hmsRouter.post('/prescriptions', requireStaff, async (req, res, next) => {
  try {
    const parsed = prescriptionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid prescription details.' } });
    }
    const d = parsed.data;
    const exists = await pool.query('SELECT 1 FROM patient_master WHERE local_patient_id = $1', [d.localPatientId]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PATIENT_NOT_FOUND', message: 'Hospital A patient not found.' } });
    }
    const visitId = await assertValidVisitForPatient(d.visitId || null, d.localPatientId);
    const rxId = makeShortId('HA-RX');
    const inserted = await pool.query(
      `INSERT INTO prescriptions (rx_id, local_patient_id, visit_id, drug_code, drug_name, dosage, frequency, route, duration_days, instructions, prescribed_on, prescribed_by, rx_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW(),$11,$12)
       RETURNING *`,
      [rxId, d.localPatientId, visitId, d.drugCode, d.drugName, d.dosage, d.frequency, d.route, d.durationDays, d.instructions, req.staff.full_name, d.rxStatus]
    );
    res.status(201).json({ success: true, data: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// MEDICAL DOCUMENT UPLOADS & AUTHORIZED FILE ACCESS (LOCAL STORAGE ONLY)
// ============================================================================
hmsRouter.get('/patients/:id/documents', requireStaff, async (req, res, next) => {
  try {
    const exists = await pool.query('SELECT 1 FROM patient_master WHERE local_patient_id = $1', [req.params.id]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PATIENT_NOT_FOUND', message: 'Hospital A patient not found.' } });
    }
    const docs = await pool.query(
      `SELECT doc_id, local_patient_id, visit_id, doc_title, doc_category, description,
              original_filename, storage_backend, mime_type, file_size_bytes,
              sha256_checksum, uploaded_by, uploaded_at, status, is_synthetic
       FROM medical_documents
       WHERE local_patient_id = $1
       ORDER BY uploaded_at DESC`,
      [req.params.id]
    );
    res.json({ success: true, data: docs.rows });
  } catch (err) {
    next(err);
  }
});

hmsRouter.post('/patients/:id/documents', requireStaff, async (req, res, next) => {
  let storedKey = null;
  try {
    const localPatientId = req.params.id;
    const exists = await pool.query('SELECT 1 FROM patient_master WHERE local_patient_id = $1', [localPatientId]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PATIENT_NOT_FOUND', message: 'Hospital A patient not found.' } });
    }

    const { fields, file } = await parseSingleFileMultipart(req, config.storage.maxUploadBytes);
    if (!file) {
      return res.status(400).json({ success: false, error: { code: 'FILE_REQUIRED', message: 'Please select a PDF, JPG, or PNG file to upload.' } });
    }

    const metaParsed = docMetaSchema.safeParse({
      title: fields.title,
      category: fields.category,
      description: fields.description || '',
      visitId: fields.visitId || null,
    });
    if (!metaParsed.success) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: metaParsed.error.issues[0]?.message || 'Invalid document metadata.' },
      });
    }

    const visitId = await assertValidVisitForPatient(metaParsed.data.visitId || null, localPatientId);
    const validated = validateUploadedFile({
      buffer: file.buffer,
      originalFilename: file.originalFilename,
      declaredMime: file.declaredMime,
    });

    const saved = await saveFile(file.buffer, validated.ext);
    storedKey = saved.storageKey;

    const docId = makeShortId('HA-DOC');
    const inserted = await pool.query(
      `INSERT INTO medical_documents (
        doc_id, local_patient_id, visit_id, doc_title, doc_category, description,
        original_filename, storage_key, storage_backend, mime_type, file_size_bytes,
        sha256_checksum, uploaded_by, uploaded_at, status, is_synthetic
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,NOW(),'current',FALSE)
      RETURNING doc_id, local_patient_id, visit_id, doc_title, doc_category, description,
                original_filename, storage_backend, mime_type, file_size_bytes,
                sha256_checksum, uploaded_by, uploaded_at, status, is_synthetic`,
      [
        docId,
        localPatientId,
        visitId,
        metaParsed.data.title,
        metaParsed.data.category,
        metaParsed.data.description || null,
        validated.displayFilename,
        saved.storageKey,
        saved.storageBackend,
        validated.mimeType,
        validated.sizeBytes,
        validated.sha256,
        req.staff.full_name,
      ]
    );
    storedKey = null; // DB insert succeeded; keep file
    res.status(201).json({ success: true, data: inserted.rows[0] });
  } catch (err) {
    if (storedKey) {
      await deleteFile(storedKey);
    }
    next(err);
  }
});

hmsRouter.get('/documents/:docId/content', requireStaff, async (req, res, next) => {
  try {
    const docId = req.params.docId;
    const found = await pool.query(
      `SELECT doc_id, local_patient_id, doc_title, original_filename, storage_key, mime_type, file_size_bytes
       FROM medical_documents WHERE doc_id = $1`,
      [docId]
    );
    if (found.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Medical document not found.' } });
    }
    const doc = found.rows[0];
    if (!(await fileExists(doc.storage_key))) {
      return res.status(404).json({ success: false, error: { code: 'FILE_MISSING', message: 'Document metadata exists, but the stored file could not be found.' } });
    }
    const download = req.query.download === '1' || req.query.download === 'true';
    res.setHeader('Content-Type', doc.mime_type);
    res.setHeader('Content-Length', String(doc.file_size_bytes));
    res.setHeader('Content-Disposition', buildContentDisposition(doc.original_filename, download));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');

    const stream = openReadStream(doc.storage_key);
    stream.on('error', (err) => {
      if (!res.headersSent) {
        res.status(500).json({ success: false, error: { code: 'READ_ERROR', message: 'Failed to read stored document.' } });
      } else {
        res.destroy(err);
      }
    });
    stream.pipe(res);
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// HOSPITAL A EMERGENCY-RELEVANT CLINICAL DATA MANAGEMENT
// ============================================================================
hmsRouter.patch('/patients/:id/emergency-basics', requireStaff, async (req, res, next) => {
  try {
    if (!['DOCTOR', 'NURSE'].includes(req.staff.role)) {
      return res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Only doctors or nurses may update blood group or allergy records.' } });
    }
    const parsed = emergencyBasicsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid emergency basics update.' } });
    }
    const exists = await pool.query('SELECT * FROM patient_master WHERE local_patient_id = $1', [req.params.id]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PATIENT_NOT_FOUND', message: 'Hospital A patient not found.' } });
    }
    const d = parsed.data;
    const fields = [];
    const vals = [req.params.id];
    if (d.bloodType !== undefined) {
      vals.push(d.bloodType || null);
      fields.push(`blood_type = $${vals.length}`, `blood_type_updated_at = NOW()`, `blood_type_source_ref = 'patient_master:${req.params.id.replace(/[^A-Za-z0-9_-]/g, '')}#blood_type'`);
    }
    if (d.bloodTypeVerificationStatus !== undefined) {
      vals.push(d.bloodTypeVerificationStatus);
      fields.push(`blood_type_verification_status = $${vals.length}`);
    }
    if (d.allergiesText !== undefined) {
      vals.push(d.allergiesText || null);
      fields.push(`allergies_text = $${vals.length}`, `allergies_updated_at = NOW()`, `allergies_source_ref = 'patient_master:${req.params.id.replace(/[^A-Za-z0-9_-]/g, '')}#allergies_text'`);
    }
    if (d.allergiesVerificationStatus !== undefined) {
      vals.push(d.allergiesVerificationStatus);
      fields.push(`allergies_verification_status = $${vals.length}`);
    }
    if (fields.length === 0) {
      return res.json({ success: true, data: exists.rows[0] });
    }
    const updated = await pool.query(
      `UPDATE patient_master SET ${fields.join(', ')} WHERE local_patient_id = $1 RETURNING *`,
      vals
    );
    res.json({ success: true, data: updated.rows[0] });
  } catch (err) {
    next(err);
  }
});

hmsRouter.post('/surgeries', requireStaff, async (req, res, next) => {
  try {
    if (req.staff.role !== 'DOCTOR') {
      return res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Only doctors may record surgical procedures.' } });
    }
    const parsed = surgerySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid surgery details.' } });
    }
    const d = parsed.data;
    const exists = await pool.query('SELECT 1 FROM patient_master WHERE local_patient_id = $1', [d.localPatientId]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PATIENT_NOT_FOUND', message: 'Hospital A patient not found.' } });
    }
    const visitId = await assertValidVisitForPatient(d.visitId || null, d.localPatientId);
    const procedureId = makeShortId('HA-SURG');
    const inserted = await pool.query(
      `INSERT INTO surgical_procedures (
        procedure_id, local_patient_id, visit_id, procedure_code, procedure_name,
        performed_date, is_major, outcome_summary, surgeon_name, verification_status, recorded_at
      ) VALUES ($1,$2,$3,$4,$5,$6::date,$7,$8,$9,$10,NOW())
      RETURNING *`,
      [procedureId, d.localPatientId, visitId, d.procedureCode, d.procedureName, d.performedDate, Boolean(d.isMajor), d.outcomeSummary, req.staff.full_name, d.verificationStatus]
    );
    res.status(201).json({ success: true, data: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// HOSPITAL A EMERGENCY ACCESS WORKFLOW (AUTHORIZED DOCTORS ONLY)
// Doctor identity is taken strictly from verified server session req.staff.
// Central Swasthya ID enforces consent preference, role policy, 30-min session,
// multi-hospital FHIR retrieval, notifications, and immutable auditing.
// ============================================================================
function requireEmergencyDoctor(req, res, next) {
  if (!req.staff || req.staff.role !== 'DOCTOR') {
    return res.status(403).json({
      success: false,
      error: {
        code: 'ROLE_NOT_ALLOWED',
        message: 'Only authenticated doctors are permitted to access the Emergency Access workflow.',
      },
    });
  }
  next();
}

function actorFromStaff(staff) {
  return {
    doctorExternalId: String(staff.staff_id),
    doctorUsername: staff.username,
    doctorName: staff.full_name,
    doctorRole: staff.role,
    department: staff.department,
  };
}

hmsRouter.post('/emergency/lookup', requireStaff, requireEmergencyDoctor, async (req, res, next) => {
  try {
    const parsed = emgLookupSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_SWASTHYA_ID', message: parsed.error.issues[0]?.message || 'Enter a valid Swasthya ID.' } });
    }
    const remote = await centralEmergencyLookup({
      swasthyaId: parsed.data.swasthyaId,
      actor: actorFromStaff(req.staff),
    });
    res.status(remote.httpStatus || (remote.ok ? 200 : 502)).json({
      success: remote.ok,
      data: remote.ok ? remote.data : undefined,
      error: !remote.ok ? { code: remote.code, message: remote.message } : undefined,
    });
  } catch (err) {
    next(err);
  }
});

hmsRouter.post('/emergency/requests', requireStaff, requireEmergencyDoctor, async (req, res, next) => {
  try {
    const parsed = emgRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Select an emergency reason and provide a justification.' } });
    }
    const remote = await centralEmergencyCreateRequest({
      swasthyaId: parsed.data.swasthyaId,
      reasonCode: parsed.data.reasonCode,
      justification: parsed.data.justification,
      actor: actorFromStaff(req.staff),
    });
    res.status(remote.httpStatus || (remote.ok ? 201 : 502)).json({
      success: remote.ok,
      data: remote.ok ? remote.data : undefined,
      error: !remote.ok ? { code: remote.code, message: remote.message } : undefined,
    });
  } catch (err) {
    next(err);
  }
});

hmsRouter.get('/emergency/sessions', requireStaff, requireEmergencyDoctor, async (req, res, next) => {
  try {
    const remote = await centralEmergencyListSessions({
      actor: actorFromStaff(req.staff),
    });
    res.status(remote.httpStatus || (remote.ok ? 200 : 502)).json({
      success: remote.ok,
      data: remote.ok ? remote.data : undefined,
      error: !remote.ok ? { code: remote.code, message: remote.message } : undefined,
    });
  } catch (err) {
    next(err);
  }
});

hmsRouter.get('/emergency/sessions/:sessionId/profile', requireStaff, requireEmergencyDoctor, async (req, res, next) => {
  try {
    const remote = await centralEmergencyGetProfile(req.params.sessionId, {
      actor: actorFromStaff(req.staff),
    });
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(remote.httpStatus || (remote.ok ? 200 : 502)).json({
      success: remote.ok,
      data: remote.ok ? remote.data : undefined,
      error: !remote.ok ? { code: remote.code, message: remote.message } : undefined,
    });
  } catch (err) {
    next(err);
  }
});
