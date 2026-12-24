import express from 'express';
import { z } from 'zod';
import { config } from './config.js';
import { pool } from './db.js';
import { generateOpaqueToken, sha256Hex, verifyPassword } from './crypto.js';

export const hmsRouter = express.Router();

const loginSchema = z.object({
  email: z.string().email().max(120),
  password: z.string().min(1).max(200),
});

const encounterSchema = z.object({
  personCode: z.string().min(2).max(32),
  careClass: z.enum(['ambulatory', 'emergency', 'inpatient', 'telehealth']),
  serviceUnit: z.string().min(2).max(64),
  reasonSummary: z.string().min(3).max(500),
  facilityBranch: z.string().max(64).optional().default('Kathmandu Central'),
});

const resultSchema = z.object({
  personCode: z.string().min(2).max(32),
  encounterRef: z.string().max(32).optional().nullable(),
  panelCode: z.string().min(2).max(32),
  analyteName: z.string().min(2).max(120),
  value: z.number(),
  unit: z.string().min(1).max(32),
  refLow: z.number().optional(),
  refHigh: z.number().optional(),
  interpretation: z.enum(['normal', 'high', 'low', 'critical']).default('normal'),
});

async function requireClinician(req, res, next) {
  try {
    const rawToken = req.cookies?.[config.cookieName];
    if (!rawToken) {
      return res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Hospital B clinician sign-in required.' } });
    }
    const found = await pool.query(
      `SELECT c.account_uuid, c.email, c.display_name, c.clinician_role, c.unit_code
       FROM clinician_tokens t
       JOIN clinician_accounts c ON c.account_uuid = t.account_uuid
       WHERE t.token_digest = $1 AND t.valid_until > NOW() AND c.is_enabled = TRUE`,
      [sha256Hex(rawToken)]
    );
    if (found.rowCount === 0) {
      return res.status(401).json({ success: false, error: { code: 'SESSION_EXPIRED', message: 'Session expired. Please sign in again.' } });
    }
    req.clinician = found.rows[0];
    next();
  } catch (err) {
    next(err);
  }
}

hmsRouter.post('/auth/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_INPUT', message: 'Valid email and password are required.' } });
    }
    const found = await pool.query(
      `SELECT account_uuid, email, pass_hash, display_name, clinician_role, unit_code, is_enabled
       FROM clinician_accounts WHERE email = $1`,
      [parsed.data.email.trim().toLowerCase()]
    );
    if (found.rowCount === 0 || !found.rows[0].is_enabled || !verifyPassword(parsed.data.password, found.rows[0].pass_hash)) {
      return res.status(401).json({ success: false, error: { code: 'INVALID_CREDENTIALS', message: 'Invalid Hospital B clinician credentials.' } });
    }
    const user = found.rows[0];
    const token = generateOpaqueToken(32);
    const expiresAt = new Date(Date.now() + config.sessionTtlHours * 3600 * 1000);
    await pool.query(
      `INSERT INTO clinician_tokens (token_digest, account_uuid, valid_until) VALUES ($1, $2, $3)`,
      [sha256Hex(token), user.account_uuid, expiresAt]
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
        clinician: {
          accountUuid: user.account_uuid,
          email: user.email,
          displayName: user.display_name,
          role: user.clinician_role,
          unitCode: user.unit_code,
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
      await pool.query(`DELETE FROM clinician_tokens WHERE token_digest = $1`, [sha256Hex(rawToken)]);
    }
    res.clearCookie(config.cookieName, { path: '/' });
    res.json({ success: true, data: { loggedOut: true } });
  } catch (err) {
    next(err);
  }
});

hmsRouter.get('/auth/me', requireClinician, (req, res) => {
  res.json({
    success: true,
    data: {
      clinician: {
        accountUuid: req.clinician.account_uuid,
        email: req.clinician.email,
        displayName: req.clinician.display_name,
        role: req.clinician.clinician_role,
        unitCode: req.clinician.unit_code,
      },
      hospital: config.hospital,
    },
  });
});

hmsRouter.get('/dashboard', requireClinician, async (_req, res, next) => {
  try {
    const [p, e, r, s, m] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS c FROM person_registry'),
      pool.query('SELECT COUNT(*)::int AS c FROM encounters'),
      pool.query('SELECT COUNT(*)::int AS c FROM test_results'),
      pool.query('SELECT COUNT(*)::int AS c FROM diagnostic_studies'),
      pool.query('SELECT COUNT(*)::int AS c FROM medication_orders'),
    ]);
    res.json({
      success: true,
      data: {
        hospital: config.hospital,
        databaseLabel: 'swasthya_hospital_b (Event/JSONB Registry Schema)',
        metrics: {
          persons: p.rows[0].c,
          encounters: e.rows[0].c,
          testResults: r.rows[0].c,
          studies: s.rows[0].c,
          medicationOrders: m.rows[0].c,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

hmsRouter.get('/persons', requireClinician, async (_req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT pr.person_code, pr.given_name, pr.family_name, pr.birth_date, pr.gender_code, pr.contact_mobile, pr.city_area, pr.abo_group, pr.risk_flags, pr.enrolled_at,
              (SELECT COUNT(*)::int FROM encounters e WHERE e.person_code = pr.person_code) AS encounter_count,
              (SELECT COUNT(*)::int FROM test_results t WHERE t.person_code = pr.person_code) AS result_count
       FROM person_registry pr
       ORDER BY pr.person_code ASC`
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

hmsRouter.get('/persons/:code', requireClinician, async (req, res, next) => {
  try {
    const code = req.params.code;
    const person = await pool.query('SELECT * FROM person_registry WHERE person_code = $1', [code]);
    if (person.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Person record not found in Hospital B.' } });
    }
    const [encounters, conditions, testResults, studies, medicationOrders] = await Promise.all([
      pool.query('SELECT * FROM encounters WHERE person_code = $1 ORDER BY occurred_start DESC', [code]),
      pool.query('SELECT * FROM conditions WHERE person_code = $1 ORDER BY onset_date DESC', [code]),
      pool.query('SELECT * FROM test_results WHERE person_code = $1 ORDER BY sampled_ts DESC', [code]),
      pool.query('SELECT * FROM diagnostic_studies WHERE person_code = $1 ORDER BY issued_ts DESC', [code]),
      pool.query('SELECT * FROM medication_orders WHERE person_code = $1 ORDER BY ordered_ts DESC', [code]),
    ]);
    res.json({
      success: true,
      data: {
        person: person.rows[0],
        encounters: encounters.rows,
        conditions: conditions.rows,
        testResults: testResults.rows,
        studies: studies.rows,
        medicationOrders: medicationOrders.rows,
      },
    });
  } catch (err) {
    next(err);
  }
});

hmsRouter.post('/encounters', requireClinician, async (req, res, next) => {
  try {
    const parsed = encounterSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid encounter payload.' } });
    }
    const d = parsed.data;
    const exists = await pool.query('SELECT 1 FROM person_registry WHERE person_code = $1', [d.personCode]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PERSON_NOT_FOUND', message: 'Hospital B person not found.' } });
    }
    const ref = `HB-E-${Date.now().toString().slice(-6)}`;
    const inserted = await pool.query(
      `INSERT INTO encounters (encounter_ref, person_code, occurred_start, occurred_end, care_class, service_unit, lead_clinician, reason_summary, outcome_status, facility_branch)
       VALUES ($1,$2,NOW(),NOW(),$3,$4,$5,$6,'finished',$7)
       RETURNING *`,
      [ref, d.personCode, d.careClass, d.serviceUnit, req.clinician.display_name, d.reasonSummary, d.facilityBranch]
    );
    res.status(201).json({ success: true, data: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
});

hmsRouter.post('/test-results', requireClinician, async (req, res, next) => {
  try {
    const parsed = resultSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Invalid test result payload.' } });
    }
    const d = parsed.data;
    const exists = await pool.query('SELECT 1 FROM person_registry WHERE person_code = $1', [d.personCode]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PERSON_NOT_FOUND', message: 'Hospital B person not found.' } });
    }
    const ref = `HB-T-${Date.now().toString().slice(-6)}`;
    const measurement = { value: d.value, unit: d.unit };
    if (d.refLow !== undefined) measurement.refLow = d.refLow;
    if (d.refHigh !== undefined) measurement.refHigh = d.refHigh;
    const inserted = await pool.query(
      `INSERT INTO test_results (result_ref, person_code, encounter_ref, panel_code, analyte_name, measurement, interpretation, sampled_ts, lab_unit, final_status)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,NOW(),$8,'final')
       RETURNING *`,
      [ref, d.personCode, d.encounterRef || null, d.panelCode, d.analyteName, JSON.stringify(measurement), d.interpretation, `KMCH ${req.clinician.unit_code}`]
    );
    res.status(201).json({ success: true, data: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
});
