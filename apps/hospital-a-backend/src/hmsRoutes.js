import express from 'express';
import { z } from 'zod';
import { config } from './config.js';
import { pool } from './db.js';
import { generateOpaqueToken, sha256Hex, verifyPassword } from './crypto.js';

export const hmsRouter = express.Router();

const loginSchema = z.object({
  username: z.string().min(2).max(80),
  password: z.string().min(1).max(200),
});

const visitSchema = z.object({
  localPatientId: z.string().min(2).max(32),
  deptName: z.string().min(2).max(64),
  visitType: z.enum(['OPD', 'EMERGENCY', 'IPD', 'FOLLOW_UP']),
  chiefComplaint: z.string().min(3).max(500),
  clinicalNotes: z.string().max(1000).optional().default(''),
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

hmsRouter.get('/overview', requireStaff, async (_req, res, next) => {
  try {
    const [pCount, vCount, lCount, rxCount, iCount] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS c FROM patient_master'),
      pool.query('SELECT COUNT(*)::int AS c FROM visit_history'),
      pool.query('SELECT COUNT(*)::int AS c FROM lab_reports'),
      pool.query('SELECT COUNT(*)::int AS c FROM prescriptions'),
      pool.query('SELECT COUNT(*)::int AS c FROM imaging_diagnostics'),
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
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

hmsRouter.get('/patients', requireStaff, async (_req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT pm.local_patient_id, pm.full_name, pm.dob, pm.sex, pm.phone_number, pm.district, pm.municipality, pm.blood_type, pm.allergies_text, pm.registered_on,
              (SELECT COUNT(*)::int FROM visit_history v WHERE v.local_patient_id = pm.local_patient_id) AS visit_count,
              (SELECT COUNT(*)::int FROM lab_reports l WHERE l.local_patient_id = pm.local_patient_id) AS lab_count
       FROM patient_master pm
       ORDER BY pm.local_patient_id ASC`
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

hmsRouter.get('/patients/:id', requireStaff, async (req, res, next) => {
  try {
    const id = req.params.id;
    const patient = await pool.query('SELECT * FROM patient_master WHERE local_patient_id = $1', [id]);
    if (patient.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Local patient not found in Hospital A.' } });
    }
    const [visits, diagnoses, labs, imaging, prescriptions] = await Promise.all([
      pool.query('SELECT * FROM visit_history WHERE local_patient_id = $1 ORDER BY visit_date DESC', [id]),
      pool.query('SELECT * FROM diagnosis_records WHERE local_patient_id = $1 ORDER BY diagnosed_date DESC', [id]),
      pool.query('SELECT * FROM lab_reports WHERE local_patient_id = $1 ORDER BY collected_at DESC', [id]),
      pool.query('SELECT * FROM imaging_diagnostics WHERE local_patient_id = $1 ORDER BY performed_at DESC', [id]),
      pool.query('SELECT * FROM prescriptions WHERE local_patient_id = $1 ORDER BY prescribed_on DESC', [id]),
    ]);
    res.json({
      success: true,
      data: {
        patient: patient.rows[0],
        visits: visits.rows,
        diagnoses: diagnoses.rows,
        labs: labs.rows,
        imaging: imaging.rows,
        prescriptions: prescriptions.rows,
      },
    });
  } catch (err) {
    next(err);
  }
});

hmsRouter.post('/visits', requireStaff, async (req, res, next) => {
  try {
    const parsed = visitSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid visit details.' } });
    }
    const { localPatientId, deptName, visitType, chiefComplaint, clinicalNotes } = parsed.data;
    const exists = await pool.query('SELECT 1 FROM patient_master WHERE local_patient_id = $1', [localPatientId]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PATIENT_NOT_FOUND', message: 'Hospital A patient not found.' } });
    }
    const visitId = `HA-V-${Date.now().toString().slice(-6)}`;
    const inserted = await pool.query(
      `INSERT INTO visit_history (visit_id, local_patient_id, visit_date, dept_name, attending_doctor, visit_type, chief_complaint, clinical_notes, discharge_status)
       VALUES ($1,$2,NOW(),$3,$4,$5,$6,$7,'COMPLETED')
       RETURNING *`,
      [visitId, localPatientId, deptName, req.staff.full_name, visitType, chiefComplaint, clinicalNotes]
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
    const labId = `HA-L-${Date.now().toString().slice(-6)}`;
    const inserted = await pool.query(
      `INSERT INTO lab_reports (lab_id, local_patient_id, visit_id, test_code, test_name, result_numeric, result_text, result_unit, reference_range, abnormal_flag, collected_at, verified_by, report_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW(),$11,'final')
       RETURNING *`,
      [labId, d.localPatientId, d.visitId || null, d.testCode, d.testName, d.resultNumeric ?? null, d.resultText ?? null, d.resultUnit, d.referenceRange, d.abnormalFlag, req.staff.full_name]
    );
    res.status(201).json({ success: true, data: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
});
