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
  email: z.string().email().max(120),
  password: z.string().min(1).max(200),
});

const personRegisterSchema = z.object({
  givenName: z.string().trim().min(1, 'Given name is required.').max(80),
  familyName: z.string().trim().min(1, 'Family name is required.').max(80),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.').optional().or(z.literal('')),
  ageYears: z.coerce.number().int().min(0).max(125).optional().nullable(),
  genderCode: z.enum(['female', 'male', 'other', 'unknown']),
  contactMobile: z.string().trim().max(32).optional().default(''),
  cityArea: z.string().trim().max(128).optional().default(''),
  postalAddress: z.string().trim().max(240).optional().default(''),
  aboGroup: z.string().trim().max(8).optional().default(''),
  riskFlags: z.union([z.array(z.string().trim().max(80)), z.string().max(400)]).optional(),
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

const encounterSchema = z.object({
  personCode: z.string().min(2).max(32),
  careClass: z.enum(['ambulatory', 'emergency', 'inpatient', 'telehealth']),
  serviceUnit: z.string().min(2).max(64),
  reasonSummary: z.string().min(3).max(2000),
  facilityBranch: z.string().max(64).optional().default('Kathmandu Central'),
  occurredStart: z.string().optional(),
});

const conditionSchema = z.object({
  personCode: z.string().min(2).max(32),
  encounterRef: z.string().max(32).optional().nullable(),
  icdSyntheticCode: z.string().trim().min(2).max(40),
  label: z.string().trim().min(2).max(180),
  verificationState: z.enum(['confirmed', 'provisional', 'differential']).default('confirmed'),
  lifecycleState: z.enum(['active', 'recurrence', 'resolved']).default('active'),
  onsetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  clinicianNote: z.string().max(1000).optional().default(''),
  criticalityLevel: z.enum(['CRITICAL', 'NON_CRITICAL']).optional().default('NON_CRITICAL'),
});

const emergencyBasicsSchema = z.object({
  aboGroup: z.string().trim().max(8).optional(),
  aboVerificationState: z.enum(['LAB_VERIFIED', 'CLINICIAN_RECORDED', 'SELF_REPORTED', 'UNVERIFIED']).optional(),
  allergiesText: z.string().trim().max(400).optional(),
  allergiesVerificationState: z.enum(['LAB_VERIFIED', 'CLINICIAN_RECORDED', 'SELF_REPORTED', 'UNVERIFIED']).optional(),
});

const surgeryEventSchema = z.object({
  personCode: z.string().min(2).max(32),
  encounterRef: z.string().max(32).optional().nullable(),
  procedureCode: z.string().trim().min(2).max(40),
  procedureTitle: z.string().trim().min(2).max(180),
  performedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.'),
  majorFlag: z.boolean().optional().default(true),
  outcomeNote: z.string().max(500).optional().default(''),
  verificationState: z.enum(['LAB_VERIFIED', 'CLINICIAN_RECORDED', 'SELF_REPORTED', 'UNVERIFIED']).optional().default('CLINICIAN_RECORDED'),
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

const studySchema = z.object({
  personCode: z.string().min(2).max(32),
  encounterRef: z.string().max(32).optional().nullable(),
  categoryCode: z.string().trim().min(2).max(40),
  studyName: z.string().trim().min(2).max(180),
  conclusion: z.string().trim().min(2).max(1000),
  narrative: z.string().trim().min(2).max(2000),
});

const medOrderSchema = z.object({
  personCode: z.string().min(2).max(32),
  encounterRef: z.string().max(32).optional().nullable(),
  medCode: z.string().trim().min(2).max(40),
  medicationLabel: z.string().trim().min(2).max(180),
  sigText: z.string().trim().min(2).max(400),
  doseValue: z.string().trim().min(1).max(32),
  doseUnit: z.string().trim().min(1).max(32),
  scheduleCode: z.string().trim().min(1).max(32),
  courseDays: z.coerce.number().int().min(1).max(365),
  orderState: z.enum(['active', 'completed', 'stopped']).default('active'),
});

const docMetaSchema = z.object({
  title: z.string().trim().min(2, 'Document title is required.').max(180),
  category: z.enum(DOC_CATEGORIES),
  description: z.string().trim().max(1000).optional().default(''),
  encounterRef: z.string().trim().max(32).optional().nullable(),
});

function normalizeDigits(phone) {
  return String(phone || '').replace(/\D+/g, '');
}

function makeShortRef(prefix) {
  return `${prefix}-${Date.now().toString().slice(-5)}${crypto.randomBytes(1).toString('hex').toUpperCase()}`;
}

async function nextPersonCode() {
  const maxRes = await pool.query(
    `SELECT COALESCE(MAX(CAST(SUBSTRING(person_code FROM 4) AS INTEGER)), 918) AS max_num
     FROM person_registry
     WHERE person_code ~ '^HB-[0-9]+$'`
  );
  return `HB-${Number(maxRes.rows[0].max_num) + 1}`;
}

async function assertValidEncounterForPerson(encounterRef, personCode) {
  if (!encounterRef) return null;
  const r = await pool.query(
    'SELECT encounter_ref FROM encounters WHERE encounter_ref = $1 AND person_code = $2',
    [encounterRef, personCode]
  );
  if (r.rowCount === 0) {
    const err = new Error('Selected encounter does not belong to this person.');
    err.code = 'INVALID_ENCOUNTER';
    err.status = 400;
    throw err;
  }
  return r.rows[0].encounter_ref;
}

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

async function syncPendingLinkForPerson(personRow) {
  if (!personRow || personRow.identity_link_state !== 'PENDING' || !personRow.pending_link_uuid) {
    return personRow;
  }
  const remote = await fetchCentralLinkStatus(personRow.pending_link_uuid);
  if (!remote.ok || !remote.data) {
    return personRow;
  }
  const remoteStatus = remote.data.status;
  let newState = personRow.identity_link_state;
  let linkedTs = personRow.identity_linked_ts;
  if (remoteStatus === 'VERIFIED') {
    newState = 'VERIFIED';
    linkedTs = remote.data.verifiedAt || new Date().toISOString();
  } else if (remoteStatus === 'REJECTED') {
    newState = 'REJECTED';
  } else if (remoteStatus === 'EXPIRED' || remoteStatus === 'CANCELLED') {
    newState = 'FAILED';
  }
  if (newState !== personRow.identity_link_state) {
    const updated = await pool.query(
      `UPDATE person_registry
       SET identity_link_state = $2,
           swasthya_link_ref = COALESCE($3, swasthya_link_ref),
           identity_linked_ts = COALESCE($4::timestamptz, identity_linked_ts)
       WHERE person_code = $1
       RETURNING *`,
      [personRow.person_code, newState, remote.data.swasthyaId || null, linkedTs]
    );
    return updated.rows[0];
  }
  return personRow;
}

async function initiateCentralLink({ personCode, swasthyaId, staffName }) {
  const remote = await createCentralLinkRequest({
    swasthyaId,
    externalPatientId: personCode,
    externalPatientLabel: `${personCode} at ${config.hospital.name}`,
    staffName,
  });

  if (!remote.ok) {
    await pool.query(
      `UPDATE person_registry
       SET swasthya_link_ref = $2, identity_link_state = 'FAILED', pending_link_uuid = NULL
       WHERE person_code = $1 AND identity_link_state <> 'VERIFIED'`,
      [personCode, swasthyaId]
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
      `UPDATE person_registry
       SET swasthya_link_ref = $2, identity_link_state = 'VERIFIED', identity_linked_ts = COALESCE(identity_linked_ts, NOW())
       WHERE person_code = $1`,
      [personCode, swasthyaId]
    );
    return {
      ok: true,
      linkStatus: 'VERIFIED',
      requestId: d.requestId || null,
      message: 'This Hospital B person is already verified and linked to that Swasthya ID.',
    };
  }

  await pool.query(
    `UPDATE person_registry
     SET swasthya_link_ref = $2, identity_link_state = 'PENDING', pending_link_uuid = $3::uuid
     WHERE person_code = $1`,
    [personCode, swasthyaId, d.requestId]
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
// CLINICIAN AUTH
// ============================================================================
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

// ============================================================================
// DASHBOARD & PERSON REGISTRY
// ============================================================================
hmsRouter.get('/dashboard', requireClinician, async (_req, res, next) => {
  try {
    const [p, e, r, s, m, docs] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS c FROM person_registry'),
      pool.query('SELECT COUNT(*)::int AS c FROM encounters'),
      pool.query('SELECT COUNT(*)::int AS c FROM test_results'),
      pool.query('SELECT COUNT(*)::int AS c FROM diagnostic_studies'),
      pool.query('SELECT COUNT(*)::int AS c FROM medication_orders'),
      pool.query('SELECT COUNT(*)::int AS c FROM clinical_attachments'),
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
          documents: docs.rows[0].c,
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

hmsRouter.get('/persons', requireClinician, async (req, res, next) => {
  try {
    const search = String(req.query.search || '').trim();
    const pattern = search ? `%${search}%` : null;
    const result = await pool.query(
      `SELECT pr.person_code, pr.given_name, pr.family_name, pr.birth_date, pr.gender_code,
              pr.contact_mobile, pr.city_area, pr.postal_address, pr.abo_group, pr.risk_flags,
              pr.emergency_contact, pr.enrolled_at,
              pr.swasthya_link_ref, pr.identity_link_state, pr.pending_link_uuid, pr.identity_linked_ts,
              (SELECT COUNT(*)::int FROM encounters e WHERE e.person_code = pr.person_code) AS encounter_count,
              (SELECT COUNT(*)::int FROM test_results t WHERE t.person_code = pr.person_code) AS result_count,
              (SELECT COUNT(*)::int FROM clinical_attachments a WHERE a.person_code = pr.person_code) AS doc_count
       FROM person_registry pr
       WHERE ($1::text IS NULL
          OR pr.person_code ILIKE $1
          OR (pr.given_name || ' ' || pr.family_name) ILIKE $1
          OR COALESCE(pr.contact_mobile, '') ILIKE $1
          OR COALESCE(pr.swasthya_link_ref, '') ILIKE $1)
       ORDER BY pr.person_code ASC`,
      [pattern]
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    next(err);
  }
});

hmsRouter.post('/persons', requireClinician, async (req, res, next) => {
  try {
    const parsed = personRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid person registration payload.' },
      });
    }
    const d = parsed.data;
    let birthDate = d.birthDate ? d.birthDate.trim() : '';
    let dobEstimated = false;
    if (!birthDate) {
      if (d.ageYears === null || d.ageYears === undefined) {
        return res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', message: 'Provide either Birth Date or Age in years.' },
        });
      }
      birthDate = `${new Date().getUTCFullYear() - d.ageYears}-01-01`;
      dobEstimated = true;
    }

    const swasthyaId = d.swasthyaId ? d.swasthyaId.trim().toUpperCase() : '';
    if (swasthyaId && !/^SW-\d{4,8}$/.test(swasthyaId)) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_SWASTHYA_ID', message: 'Optional Swasthya ID must look like SW-10001.' },
      });
    }

    const riskFlags = Array.isArray(d.riskFlags)
      ? d.riskFlags.filter(Boolean)
      : typeof d.riskFlags === 'string' && d.riskFlags.trim()
        ? d.riskFlags.split(',').map((x) => x.trim()).filter(Boolean)
        : [];

    const normalizedFull = `${d.givenName} ${d.familyName}`.toLowerCase().replace(/\s+/g, ' ').trim();
    const phoneDigits = normalizeDigits(d.contactMobile);
    const dupCheck = await pool.query(
      `SELECT person_code, given_name, family_name, birth_date, contact_mobile
       FROM person_registry
       WHERE (LOWER(REGEXP_REPLACE(TRIM(given_name || ' ' || family_name), '\\s+', ' ', 'g')) = $1 AND birth_date = $2::date)
          OR ($3 <> '' AND REGEXP_REPLACE(COALESCE(contact_mobile, ''), '\\D', '', 'g') = $3 AND birth_date = $2::date)
          OR ($3 <> '' AND REGEXP_REPLACE(COALESCE(contact_mobile, ''), '\\D', '', 'g') = $3
              AND LOWER(REGEXP_REPLACE(TRIM(given_name || ' ' || family_name), '\\s+', ' ', 'g')) = $1)`,
      [normalizedFull, birthDate, phoneDigits]
    );
    if (dupCheck.rowCount > 0) {
      return res.status(409).json({
        success: false,
        error: {
          code: 'DUPLICATE_PERSON',
          message: `Possible duplicate registration found: ${dupCheck.rows.map((r) => `${r.person_code} (${r.given_name} ${r.family_name})`).join(', ')}. Open the existing person record instead.`,
          existingPersons: dupCheck.rows,
        },
      });
    }

    let personCode = await nextPersonCode();
    let inserted = null;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const resIns = await pool.query(
          `INSERT INTO person_registry (
            person_code, given_name, family_name, birth_date, gender_code, contact_mobile,
            city_area, postal_address, abo_group, risk_flags, emergency_contact, identity_link_state
          ) VALUES ($1,$2,$3,$4::date,$5,$6,$7,$8,$9,$10::jsonb,$11,'UNLINKED')
          RETURNING *`,
          [
            personCode,
            d.givenName.trim(),
            d.familyName.trim(),
            birthDate,
            d.genderCode,
            d.contactMobile || null,
            d.cityArea || null,
            d.postalAddress || null,
            d.aboGroup || null,
            JSON.stringify(riskFlags),
            d.emergencyContact || null,
          ]
        );
        inserted = resIns.rows[0];
        break;
      } catch (err) {
        if (err.code === '23505') {
          personCode = await nextPersonCode();
          continue;
        }
        throw err;
      }
    }

    let linkResult = null;
    if (swasthyaId) {
      linkResult = await initiateCentralLink({
        personCode: inserted.person_code,
        swasthyaId,
        staffName: `${req.clinician.display_name} (${req.clinician.clinician_role})`,
      });
      const refreshed = await pool.query('SELECT * FROM person_registry WHERE person_code = $1', [inserted.person_code]);
      inserted = refreshed.rows[0];
    }

    res.status(201).json({
      success: true,
      data: {
        person: inserted,
        dobEstimated,
        linkResult,
      },
    });
  } catch (err) {
    next(err);
  }
});

hmsRouter.get('/persons/:code', requireClinician, async (req, res, next) => {
  try {
    const code = req.params.code;
    const personRes = await pool.query('SELECT * FROM person_registry WHERE person_code = $1', [code]);
    if (personRes.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Person record not found in Hospital B.' } });
    }
    const person = await syncPendingLinkForPerson(personRes.rows[0]);
    const [encounters, conditions, testResults, studies, medicationOrders, documents, surgeries] = await Promise.all([
      pool.query('SELECT * FROM encounters WHERE person_code = $1 ORDER BY occurred_start DESC', [code]),
      pool.query('SELECT * FROM conditions WHERE person_code = $1 ORDER BY onset_date DESC', [code]),
      pool.query('SELECT * FROM test_results WHERE person_code = $1 ORDER BY sampled_ts DESC', [code]),
      pool.query('SELECT * FROM diagnostic_studies WHERE person_code = $1 ORDER BY issued_ts DESC', [code]),
      pool.query('SELECT * FROM medication_orders WHERE person_code = $1 ORDER BY ordered_ts DESC', [code]),
      pool.query(
        `SELECT attachment_ref, person_code, encounter_ref, title, category_code, summary_note,
                display_filename, storage_driver, content_type, byte_length, digest_sha256,
                authored_by, created_ts, doc_status, synthetic_flag
         FROM clinical_attachments
         WHERE person_code = $1
         ORDER BY created_ts DESC`,
        [code]
      ),
      pool.query('SELECT * FROM surgical_events WHERE person_code = $1 ORDER BY performed_ts DESC', [code]),
    ]);
    res.json({
      success: true,
      data: {
        person,
        encounters: encounters.rows,
        conditions: conditions.rows,
        testResults: testResults.rows,
        studies: studies.rows,
        medicationOrders: medicationOrders.rows,
        documents: documents.rows,
        surgeries: surgeries.rows,
      },
    });
  } catch (err) {
    next(err);
  }
});

hmsRouter.post('/persons/:code/link-swasthya', requireClinician, async (req, res, next) => {
  try {
    const parsed = linkSwasthyaSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_SWASTHYA_ID', message: parsed.error.issues[0]?.message || 'Enter a valid Swasthya ID.' },
      });
    }
    const found = await pool.query('SELECT * FROM person_registry WHERE person_code = $1', [req.params.code]);
    if (found.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PERSON_NOT_FOUND', message: 'Hospital B person not found.' } });
    }
    const person = found.rows[0];
    if (person.identity_link_state === 'VERIFIED') {
      return res.status(409).json({
        success: false,
        error: { code: 'ALREADY_LINKED', message: `Person ${person.person_code} is already verified and linked to ${person.swasthya_link_ref}.` },
      });
    }

    const linkResult = await initiateCentralLink({
      personCode: person.person_code,
      swasthyaId: parsed.data.swasthyaId,
      staffName: `${req.clinician.display_name} (${req.clinician.clinician_role})`,
    });
    const refreshed = await pool.query('SELECT * FROM person_registry WHERE person_code = $1', [person.person_code]);
    res.status(linkResult.ok ? 200 : 502).json({
      success: linkResult.ok,
      data: linkResult.ok ? { person: refreshed.rows[0], linkResult } : undefined,
      error: !linkResult.ok ? { code: linkResult.code || 'LINK_FAILED', message: linkResult.message } : undefined,
    });
  } catch (err) {
    next(err);
  }
});

hmsRouter.post('/persons/:code/sync-link', requireClinician, async (req, res, next) => {
  try {
    const found = await pool.query('SELECT * FROM person_registry WHERE person_code = $1', [req.params.code]);
    if (found.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PERSON_NOT_FOUND', message: 'Hospital B person not found.' } });
    }
    const person = await syncPendingLinkForPerson(found.rows[0]);
    res.json({ success: true, data: { person } });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// CLINICAL RECORDS (ENCOUNTERS, CONDITIONS, RESULTS, STUDIES, MED ORDERS)
// ============================================================================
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
    const startDate = d.occurredStart ? new Date(d.occurredStart) : new Date();
    const effective = Number.isNaN(startDate.valueOf()) ? new Date() : startDate;
    const ref = makeShortRef('HB-E');
    const inserted = await pool.query(
      `INSERT INTO encounters (encounter_ref, person_code, occurred_start, occurred_end, care_class, service_unit, lead_clinician, reason_summary, outcome_status, facility_branch)
       VALUES ($1,$2,$3,$3,$4,$5,$6,$7,'finished',$8)
       RETURNING *`,
      [ref, d.personCode, effective.toISOString(), d.careClass, d.serviceUnit, req.clinician.display_name, d.reasonSummary, d.facilityBranch]
    );
    res.status(201).json({ success: true, data: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
});

hmsRouter.post('/conditions', requireClinician, async (req, res, next) => {
  try {
    const parsed = conditionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid condition payload.' } });
    }
    const d = parsed.data;
    const exists = await pool.query('SELECT 1 FROM person_registry WHERE person_code = $1', [d.personCode]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PERSON_NOT_FOUND', message: 'Hospital B person not found.' } });
    }
    const encounterRef = await assertValidEncounterForPerson(d.encounterRef || null, d.personCode);
    const ref = makeShortRef('HB-C');
    const inserted = await pool.query(
      `INSERT INTO conditions (condition_ref, person_code, encounter_ref, icd_synthetic_code, label, verification_state, lifecycle_state, onset_date, clinician_note, authored_by, criticality_level, updated_ts)
       VALUES ($1,$2,$3,$4,$5,$6,$7,COALESCE($8::date, CURRENT_DATE),$9,$10,$11,NOW())
       RETURNING *`,
      [ref, d.personCode, encounterRef, d.icdSyntheticCode, d.label, d.verificationState, d.lifecycleState, d.onsetDate || null, d.clinicianNote, req.clinician.display_name, d.criticalityLevel]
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
    const encounterRef = await assertValidEncounterForPerson(d.encounterRef || null, d.personCode);
    const ref = makeShortRef('HB-T');
    const measurement = { value: d.value, unit: d.unit };
    if (d.refLow !== undefined) measurement.refLow = d.refLow;
    if (d.refHigh !== undefined) measurement.refHigh = d.refHigh;
    const inserted = await pool.query(
      `INSERT INTO test_results (result_ref, person_code, encounter_ref, panel_code, analyte_name, measurement, interpretation, sampled_ts, lab_unit, final_status)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,NOW(),$8,'final')
       RETURNING *`,
      [ref, d.personCode, encounterRef, d.panelCode, d.analyteName, JSON.stringify(measurement), d.interpretation, `KMCH ${req.clinician.unit_code}`]
    );
    res.status(201).json({ success: true, data: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
});

hmsRouter.post('/studies', requireClinician, async (req, res, next) => {
  try {
    const parsed = studySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid diagnostic study payload.' } });
    }
    const d = parsed.data;
    const exists = await pool.query('SELECT 1 FROM person_registry WHERE person_code = $1', [d.personCode]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PERSON_NOT_FOUND', message: 'Hospital B person not found.' } });
    }
    const encounterRef = await assertValidEncounterForPerson(d.encounterRef || null, d.personCode);
    const ref = makeShortRef('HB-S');
    const inserted = await pool.query(
      `INSERT INTO diagnostic_studies (study_ref, person_code, encounter_ref, category_code, study_name, conclusion, narrative, issued_ts, reporting_doctor, study_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,NOW(),$8,'final')
       RETURNING *`,
      [ref, d.personCode, encounterRef, d.categoryCode, d.studyName, d.conclusion, d.narrative, req.clinician.display_name]
    );
    res.status(201).json({ success: true, data: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
});

hmsRouter.post('/medication-orders', requireClinician, async (req, res, next) => {
  try {
    const parsed = medOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid medication order payload.' } });
    }
    const d = parsed.data;
    const exists = await pool.query('SELECT 1 FROM person_registry WHERE person_code = $1', [d.personCode]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PERSON_NOT_FOUND', message: 'Hospital B person not found.' } });
    }
    const encounterRef = await assertValidEncounterForPerson(d.encounterRef || null, d.personCode);
    const ref = makeShortRef('HB-M');
    const inserted = await pool.query(
      `INSERT INTO medication_orders (order_ref, person_code, encounter_ref, med_code, medication_label, sig_text, dose_value, dose_unit, schedule_code, course_days, ordered_ts, ordering_physician, order_state)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW(),$11,$12)
       RETURNING *`,
      [ref, d.personCode, encounterRef, d.medCode, d.medicationLabel, d.sigText, d.doseValue, d.doseUnit, d.scheduleCode, d.courseDays, req.clinician.display_name, d.orderState]
    );
    res.status(201).json({ success: true, data: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// CLINICAL ATTACHMENT UPLOADS & AUTHORIZED FILE ACCESS (LOCAL STORAGE ONLY)
// ============================================================================
hmsRouter.get('/persons/:code/documents', requireClinician, async (req, res, next) => {
  try {
    const exists = await pool.query('SELECT 1 FROM person_registry WHERE person_code = $1', [req.params.code]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PERSON_NOT_FOUND', message: 'Hospital B person not found.' } });
    }
    const docs = await pool.query(
      `SELECT attachment_ref, person_code, encounter_ref, title, category_code, summary_note,
              display_filename, storage_driver, content_type, byte_length, digest_sha256,
              authored_by, created_ts, doc_status, synthetic_flag
       FROM clinical_attachments
       WHERE person_code = $1
       ORDER BY created_ts DESC`,
      [req.params.code]
    );
    res.json({ success: true, data: docs.rows });
  } catch (err) {
    next(err);
  }
});

hmsRouter.post('/persons/:code/documents', requireClinician, async (req, res, next) => {
  let storedKey = null;
  try {
    const personCode = req.params.code;
    const exists = await pool.query('SELECT 1 FROM person_registry WHERE person_code = $1', [personCode]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PERSON_NOT_FOUND', message: 'Hospital B person not found.' } });
    }

    const { fields, file } = await parseSingleFileMultipart(req, config.storage.maxUploadBytes);
    if (!file) {
      return res.status(400).json({ success: false, error: { code: 'FILE_REQUIRED', message: 'Please select a PDF, JPG, or PNG file to upload.' } });
    }

    const metaParsed = docMetaSchema.safeParse({
      title: fields.title,
      category: fields.category,
      description: fields.description || '',
      encounterRef: fields.encounterRef || null,
    });
    if (!metaParsed.success) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: metaParsed.error.issues[0]?.message || 'Invalid document metadata.' },
      });
    }

    const encounterRef = await assertValidEncounterForPerson(metaParsed.data.encounterRef || null, personCode);
    const validated = validateUploadedFile({
      buffer: file.buffer,
      originalFilename: file.originalFilename,
      declaredMime: file.declaredMime,
    });

    const saved = await saveFile(file.buffer, validated.ext);
    storedKey = saved.storageKey;

    const ref = makeShortRef('HB-DOC');
    const inserted = await pool.query(
      `INSERT INTO clinical_attachments (
        attachment_ref, person_code, encounter_ref, title, category_code, summary_note,
        display_filename, object_key, storage_driver, content_type, byte_length,
        digest_sha256, authored_by, created_ts, doc_status, synthetic_flag
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,NOW(),'current',FALSE)
      RETURNING attachment_ref, person_code, encounter_ref, title, category_code, summary_note,
                display_filename, storage_driver, content_type, byte_length, digest_sha256,
                authored_by, created_ts, doc_status, synthetic_flag`,
      [
        ref,
        personCode,
        encounterRef,
        metaParsed.data.title,
        metaParsed.data.category,
        metaParsed.data.description || null,
        validated.displayFilename,
        saved.storageKey,
        saved.storageBackend,
        validated.mimeType,
        validated.sizeBytes,
        validated.sha256,
        req.clinician.display_name,
      ]
    );
    storedKey = null;
    res.status(201).json({ success: true, data: inserted.rows[0] });
  } catch (err) {
    if (storedKey) {
      await deleteFile(storedKey);
    }
    next(err);
  }
});

hmsRouter.get('/documents/:docId/content', requireClinician, async (req, res, next) => {
  try {
    const docId = req.params.docId;
    const found = await pool.query(
      `SELECT attachment_ref, person_code, title, display_filename, object_key, content_type, byte_length
       FROM clinical_attachments WHERE attachment_ref = $1`,
      [docId]
    );
    if (found.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Clinical document not found.' } });
    }
    const doc = found.rows[0];
    if (!(await fileExists(doc.object_key))) {
      return res.status(404).json({ success: false, error: { code: 'FILE_MISSING', message: 'Document metadata exists, but the stored file could not be found.' } });
    }
    const download = req.query.download === '1' || req.query.download === 'true';
    res.setHeader('Content-Type', doc.content_type);
    res.setHeader('Content-Length', String(doc.byte_length));
    res.setHeader('Content-Disposition', buildContentDisposition(doc.display_filename, download));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');

    const stream = openReadStream(doc.object_key);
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
// HOSPITAL B EMERGENCY-RELEVANT CLINICAL DATA MANAGEMENT
// ============================================================================
hmsRouter.patch('/persons/:code/emergency-basics', requireClinician, async (req, res, next) => {
  try {
    if (!['PHYSICIAN', 'SPECIALIST'].includes(req.clinician.clinician_role)) {
      return res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Only physicians or specialists may update emergency clinical fields.' } });
    }
    const parsed = emergencyBasicsSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid emergency basics update.' } });
    }
    const exists = await pool.query('SELECT * FROM person_registry WHERE person_code = $1', [req.params.code]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PERSON_NOT_FOUND', message: 'Hospital B person not found.' } });
    }
    const d = parsed.data;
    const fields = [];
    const vals = [req.params.code];
    if (d.aboGroup !== undefined) {
      vals.push(d.aboGroup || null);
      fields.push(`abo_group = $${vals.length}`, `abo_updated_ts = NOW()`, `abo_source_ref = 'person_registry:${req.params.code.replace(/[^A-Za-z0-9_-]/g, '')}#abo_group'`);
    }
    if (d.aboVerificationState !== undefined) {
      vals.push(d.aboVerificationState);
      fields.push(`abo_verification_state = $${vals.length}`);
    }
    if (d.allergiesText !== undefined) {
      const entries = d.allergiesText
        ? [
            {
              ref: makeShortRef('HB-ALG'),
              substance: d.allergiesText,
              verificationState: d.allergiesVerificationState || 'CLINICIAN_RECORDED',
              updatedAt: new Date().toISOString(),
            },
          ]
        : [];
      vals.push(JSON.stringify(entries));
      fields.push(`allergy_entries = $${vals.length}::jsonb`, `allergies_updated_ts = NOW()`);
    }
    if (fields.length === 0) {
      return res.json({ success: true, data: exists.rows[0] });
    }
    const updated = await pool.query(
      `UPDATE person_registry SET ${fields.join(', ')} WHERE person_code = $1 RETURNING *`,
      vals
    );
    res.json({ success: true, data: updated.rows[0] });
  } catch (err) {
    next(err);
  }
});

hmsRouter.post('/surgeries', requireClinician, async (req, res, next) => {
  try {
    if (!['PHYSICIAN', 'SPECIALIST'].includes(req.clinician.clinician_role)) {
      return res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'Only physicians or specialists may record surgical events.' } });
    }
    const parsed = surgeryEventSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid surgery details.' } });
    }
    const d = parsed.data;
    const exists = await pool.query('SELECT 1 FROM person_registry WHERE person_code = $1', [d.personCode]);
    if (exists.rowCount === 0) {
      return res.status(404).json({ success: false, error: { code: 'PERSON_NOT_FOUND', message: 'Hospital B person not found.' } });
    }
    const encounterRef = await assertValidEncounterForPerson(d.encounterRef || null, d.personCode);
    const surgeryRef = makeShortRef('HB-SURG');
    const inserted = await pool.query(
      `INSERT INTO surgical_events (
        surgery_ref, person_code, encounter_ref, procedure_code, procedure_title,
        performed_ts, major_flag, outcome_note, lead_surgeon, verification_state, recorded_ts
      ) VALUES ($1,$2,$3,$4,$5,$6::date::timestamptz,$7,$8,$9,$10,NOW())
      RETURNING *`,
      [surgeryRef, d.personCode, encounterRef, d.procedureCode, d.procedureTitle, d.performedDate, Boolean(d.majorFlag), d.outcomeNote, req.clinician.display_name, d.verificationState]
    );
    res.status(201).json({ success: true, data: inserted.rows[0] });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// HOSPITAL B EMERGENCY ACCESS WORKFLOW (AUTHORIZED PHYSICIANS/SPECIALISTS ONLY)
// Clinician identity is taken strictly from verified server session req.clinician.
// Central Swasthya ID enforces consent preference, role policy, 30-min session,
// multi-hospital FHIR retrieval, notifications, and immutable auditing.
// ============================================================================
function requireEmergencyPhysician(req, res, next) {
  if (!req.clinician || !['PHYSICIAN', 'SPECIALIST'].includes(req.clinician.clinician_role)) {
    return res.status(403).json({
      success: false,
      error: {
        code: 'ROLE_NOT_ALLOWED',
        message: 'Only authenticated physicians or specialists are permitted to access the Emergency Access workflow.',
      },
    });
  }
  next();
}

function actorFromClinician(clinician) {
  return {
    doctorExternalId: String(clinician.account_uuid),
    doctorUsername: clinician.email,
    doctorName: clinician.display_name,
    doctorRole: clinician.clinician_role,
    department: clinician.unit_code,
  };
}

hmsRouter.post('/emergency/lookup', requireClinician, requireEmergencyPhysician, async (req, res, next) => {
  try {
    const parsed = emgLookupSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_SWASTHYA_ID', message: parsed.error.issues[0]?.message || 'Enter a valid Swasthya ID.' } });
    }
    const remote = await centralEmergencyLookup({
      swasthyaId: parsed.data.swasthyaId,
      actor: actorFromClinician(req.clinician),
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

hmsRouter.post('/emergency/requests', requireClinician, requireEmergencyPhysician, async (req, res, next) => {
  try {
    const parsed = emgRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Select an emergency reason and provide a justification.' } });
    }
    const remote = await centralEmergencyCreateRequest({
      swasthyaId: parsed.data.swasthyaId,
      reasonCode: parsed.data.reasonCode,
      justification: parsed.data.justification,
      actor: actorFromClinician(req.clinician),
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

hmsRouter.get('/emergency/sessions', requireClinician, requireEmergencyPhysician, async (req, res, next) => {
  try {
    const remote = await centralEmergencyListSessions({
      actor: actorFromClinician(req.clinician),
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

hmsRouter.get('/emergency/sessions/:sessionId/profile', requireClinician, requireEmergencyPhysician, async (req, res, next) => {
  try {
    const remote = await centralEmergencyGetProfile(req.params.sessionId, {
      actor: actorFromClinician(req.clinician),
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
