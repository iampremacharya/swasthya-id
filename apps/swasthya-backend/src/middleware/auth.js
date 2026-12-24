import { config } from '../config/index.js';
import { pool } from '../db/pool.js';
import { sha256Hex } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';

export async function requireAuth(req, _res, next) {
  try {
    const rawToken = req.cookies?.[config.sessionCookieName];
    if (!rawToken) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
    }

    const tokenHash = sha256Hex(rawToken);
    const result = await pool.query(
      `SELECT u.id AS user_id, u.email, u.role, u.is_active,
              p.id AS patient_id, p.swasthya_id, p.full_name AS patient_name, p.phone AS patient_phone,
              pr.id AS provider_id, pr.provider_code, pr.full_name AS provider_name, pr.specialty, pr.hospital_id, pr.is_active AS provider_active,
              h.code AS hospital_code, h.name AS hospital_name
       FROM auth_sessions s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN patients p ON p.user_id = u.id
       LEFT JOIN providers pr ON pr.user_id = u.id
       LEFT JOIN hospitals h ON h.id = pr.hospital_id
       WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > NOW()`,
      [tokenHash]
    );

    if (result.rowCount === 0) {
      return next(new AppError(401, 'SESSION_INVALID', 'Your session has expired. Please sign in again.'));
    }

    const row = result.rows[0];
    if (!row.is_active || (row.role === 'PROVIDER' && !row.provider_active)) {
      return next(new AppError(403, 'ACCOUNT_INACTIVE', 'This account is inactive.'));
    }

    req.auth = {
      userId: row.user_id,
      email: row.email,
      role: row.role,
      patientId: row.patient_id,
      swasthyaId: row.swasthya_id,
      patientName: row.patient_name,
      patientPhone: row.patient_phone,
      providerId: row.provider_id,
      providerCode: row.provider_code,
      providerName: row.provider_name,
      specialty: row.specialty,
      hospitalId: row.hospital_id,
      hospitalCode: row.hospital_code,
      hospitalName: row.hospital_name,
      sessionTokenHash: tokenHash,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.auth) {
      return next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
    }
    if (!roles.includes(req.auth.role)) {
      return next(new AppError(403, 'FORBIDDEN', 'You do not have permission to access this resource.'));
    }
    next();
  };
}
