import express from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { config } from '../../config/index.js';
import { pool } from '../../db/pool.js';
import { requireAuth } from '../../middleware/auth.js';
import { authLimiter } from '../../middleware/rateLimiters.js';
import { recordAudit } from '../../services/auditService.js';
import { generateOpaqueToken, hashPassword, sha256Hex, verifyPassword } from '../../utils/crypto.js';
import { AppError, sendSuccess } from '../../utils/errors.js';

export const authRouter = express.Router();

const registerSchema = z.object({
  email: z.string().email().max(160),
  password: z.string().min(8).max(128),
  fullName: z.string().min(2).max(120),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.'),
  gender: z.enum(['FEMALE', 'MALE', 'OTHER', 'PREFER_NOT_TO_SAY']),
  phone: z.string().min(7).max(24),
  address: z.string().max(240).optional().default(''),
  bloodGroup: z.string().max(8).optional().default(''),
  emergencyAccessEnabled: z.boolean().optional().default(false),
});

const loginSchema = z.object({
  email: z.string().email().max(160),
  password: z.string().min(1).max(128),
});

async function issueAuthSession(res, userId) {
  const rawToken = generateOpaqueToken(32);
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + config.sessionTtlHours * 3600 * 1000);
  await pool.query(
    `INSERT INTO auth_sessions (user_id, token_hash, expires_at) VALUES ($1,$2,$3)`,
    [userId, tokenHash, expiresAt]
  );
  res.cookie(config.sessionCookieName, rawToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd,
    expires: expiresAt,
    path: '/',
  });
  return expiresAt;
}

function generateSwasthyaId() {
  const num = crypto.randomInt(20000, 99999);
  return `SW-${num}`;
}

authRouter.post('/register', authLimiter, async (req, res, next) => {
  const client = await pool.connect();
  try {
    const parsed = registerSchema.parse(req.body);
    const email = parsed.email.trim().toLowerCase();
    const passwordHash = hashPassword(parsed.password);

    await client.query('BEGIN');
    const existing = await client.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rowCount > 0) {
      throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.');
    }

    const userRes = await client.query(
      `INSERT INTO users (email, password_hash, role, is_active)
       VALUES ($1,$2,'PATIENT',TRUE)
       RETURNING id, email, role`,
      [email, passwordHash]
    );
    const user = userRes.rows[0];

    let swasthyaId = generateSwasthyaId();
    for (let i = 0; i < 5; i += 1) {
      const taken = await client.query('SELECT 1 FROM patients WHERE swasthya_id = $1', [swasthyaId]);
      if (taken.rowCount === 0) break;
      swasthyaId = generateSwasthyaId();
    }

    const patientRes = await client.query(
      `INSERT INTO patients (
         user_id, swasthya_id, full_name, date_of_birth, gender, phone, address, blood_group,
         emergency_access_enabled, emergency_access_updated_at
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NOW())
       RETURNING id, swasthya_id, full_name, date_of_birth, gender, phone, address, blood_group, emergency_access_enabled`,
      [
        user.id,
        swasthyaId,
        parsed.fullName.trim(),
        parsed.dateOfBirth,
        parsed.gender,
        parsed.phone.trim(),
        parsed.address || null,
        parsed.bloodGroup || null,
        Boolean(parsed.emergencyAccessEnabled),
      ]
    );

    await recordAudit(
      {
        actorUserId: user.id,
        actorRole: 'PATIENT',
        patientId: patientRes.rows[0].id,
        action: 'EMERGENCY_PREFERENCE_CHANGED',
        decision: 'INFO',
        metadata: {
          previousState: 'UNSET',
          newState: parsed.emergencyAccessEnabled ? 'ENABLED' : 'DISABLED',
          source: 'REGISTRATION',
        },
      },
      client
    );

    await recordAudit(
      {
        actorUserId: user.id,
        actorRole: 'PATIENT',
        patientId: patientRes.rows[0].id,
        action: 'PATIENT_REGISTERED',
        decision: 'INFO',
        metadata: { swasthyaId },
      },
      client
    );

    await client.query('COMMIT');
    await issueAuthSession(res, user.id);

    sendSuccess(
      res,
      {
        user: { id: user.id, email: user.email, role: user.role },
        profile: patientRes.rows[0],
      },
      201
    );
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

authRouter.post('/login', authLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.parse(req.body);
    const email = parsed.email.trim().toLowerCase();

    const found = await pool.query(
      `SELECT u.id, u.email, u.password_hash, u.role, u.is_active,
              p.id AS patient_id, p.swasthya_id, p.full_name AS patient_name, p.date_of_birth, p.gender, p.phone, p.address, p.blood_group, p.emergency_access_enabled,
              pr.id AS provider_id, pr.provider_code, pr.full_name AS provider_name, pr.specialty, pr.license_number, pr.is_active AS provider_active,
              h.id AS hospital_id, h.code AS hospital_code, h.name AS hospital_name, h.city AS hospital_city
       FROM users u
       LEFT JOIN patients p ON p.user_id = u.id
       LEFT JOIN providers pr ON pr.user_id = u.id
       LEFT JOIN hospitals h ON h.id = pr.hospital_id
       WHERE u.email = $1`,
      [email]
    );

    if (found.rowCount === 0 || !verifyPassword(parsed.password, found.rows[0].password_hash)) {
      await recordAudit({
        actorRole: 'ANONYMOUS',
        action: 'AUTH_LOGIN_FAILED',
        decision: 'DENIED',
        reasonCode: 'INVALID_CREDENTIALS',
      });
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    const row = found.rows[0];
    if (!row.is_active || (row.role === 'PROVIDER' && !row.provider_active)) {
      await recordAudit({
        actorUserId: row.id,
        actorRole: row.role,
        patientId: row.patient_id,
        providerId: row.provider_id,
        action: 'AUTH_LOGIN_FAILED',
        decision: 'DENIED',
        reasonCode: 'ACCOUNT_INACTIVE',
      });
      throw new AppError(403, 'ACCOUNT_INACTIVE', 'This account is inactive.');
    }

    await issueAuthSession(res, row.id);
    await recordAudit({
      actorUserId: row.id,
      actorRole: row.role,
      patientId: row.patient_id,
      providerId: row.provider_id,
      hospitalId: row.hospital_id,
      action: 'AUTH_LOGIN_SUCCESS',
      decision: 'ALLOWED',
    });

    const profile =
      row.role === 'PATIENT'
        ? {
            id: row.patient_id,
            swasthyaId: row.swasthya_id,
            fullName: row.patient_name,
            dateOfBirth: row.date_of_birth,
            gender: row.gender,
            phone: row.phone,
            address: row.address,
            bloodGroup: row.blood_group,
            emergencyAccessEnabled: Boolean(row.emergency_access_enabled),
          }
        : row.role === 'PROVIDER'
          ? {
              id: row.provider_id,
              providerCode: row.provider_code,
              fullName: row.provider_name,
              specialty: row.specialty,
              licenseNumber: row.license_number,
              hospital: {
                id: row.hospital_id,
                code: row.hospital_code,
                name: row.hospital_name,
                city: row.hospital_city,
              },
            }
          : null;

    sendSuccess(res, {
      user: { id: row.id, email: row.email, role: row.role },
      profile,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', async (req, res, next) => {
  try {
    const rawToken = req.cookies?.[config.sessionCookieName];
    if (rawToken) {
      await pool.query('UPDATE auth_sessions SET revoked_at = NOW() WHERE token_hash = $1', [sha256Hex(rawToken)]);
    }
    res.clearCookie(config.sessionCookieName, { path: '/' });
    sendSuccess(res, { loggedOut: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const a = req.auth;
    if (a.role === 'PATIENT') {
      const p = await pool.query(
        'SELECT id, swasthya_id, full_name, date_of_birth, gender, phone, address, blood_group, emergency_contact, emergency_access_enabled FROM patients WHERE id = $1',
        [a.patientId]
      );
      const r = p.rows[0];
      return sendSuccess(res, {
        user: { id: a.userId, email: a.email, role: a.role },
        profile: r
          ? {
              id: r.id,
              swasthyaId: r.swasthya_id,
              fullName: r.full_name,
              dateOfBirth: r.date_of_birth,
              gender: r.gender,
              phone: r.phone,
              address: r.address,
              bloodGroup: r.blood_group,
              emergencyContact: r.emergency_contact,
              emergencyAccessEnabled: Boolean(r.emergency_access_enabled),
            }
          : null,
      });
    }
    if (a.role === 'PROVIDER') {
      const pr = await pool.query(
        `SELECT pr.id, pr.provider_code, pr.full_name, pr.specialty, pr.license_number,
                h.id AS hospital_id, h.code AS hospital_code, h.name AS hospital_name, h.city AS hospital_city
         FROM providers pr JOIN hospitals h ON h.id = pr.hospital_id
         WHERE pr.id = $1`,
        [a.providerId]
      );
      const r = pr.rows[0];
      return sendSuccess(res, {
        user: { id: a.userId, email: a.email, role: a.role },
        profile: r
          ? {
              id: r.id,
              providerCode: r.provider_code,
              fullName: r.full_name,
              specialty: r.specialty,
              licenseNumber: r.license_number,
              hospital: {
                id: r.hospital_id,
                code: r.hospital_code,
                name: r.hospital_name,
                city: r.hospital_city,
              },
            }
          : null,
      });
    }
    sendSuccess(res, { user: { id: a.userId, email: a.email, role: a.role }, profile: null });
  } catch (err) {
    next(err);
  }
});
