import crypto from 'node:crypto';
import { config } from '../config/index.js';
import { pool } from '../db/pool.js';
import { generateNumericOtp, hashOtp, maskPhone, verifyOtpHash } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';

// Replaceable OTP delivery provider abstraction.
// Real deployments can swap MockDemoOtpProvider for an SMS/Email gateway adapter.
class MockDemoOtpProvider {
  get channel() {
    return 'MOCK_SMS';
  }

  async sendOtp({ destinationMasked, expiresAt }) {
    // Deliberately does NOT send real SMS and does NOT log the OTP value.
    return {
      delivered: true,
      mode: 'MOCK_DEMO',
      channel: this.channel,
      destinationMasked,
      expiresAt,
      notice: 'DEMO ONLY: No real SMS was sent. Configure an SMS provider for production.',
    };
  }
}

const activeProvider = new MockDemoOtpProvider();

// In-memory dev-only lookup so the PATIENT portal (never provider!) can display
// the simulated OTP in demo mode without storing plaintext OTP in PostgreSQL.
// Automatically cleared on verification, expiry, or invalidation, and completely
// disabled when config.otp.exposeDemoOtp is false (e.g. NODE_ENV=production).
const demoOtpCache = new Map();

function purgeExpiredDemoOtps() {
  const now = Date.now();
  for (const [key, entry] of demoOtpCache.entries()) {
    if (entry.expiresAtMs <= now) demoOtpCache.delete(key);
  }
}

export function getDemoOtpForPatientSession(sessionId) {
  if (!config.otp.exposeDemoOtp) return null;
  purgeExpiredDemoOtps();
  const entry = demoOtpCache.get(sessionId);
  if (!entry || entry.expiresAtMs <= Date.now()) return null;
  return {
    code: entry.code,
    expiresAt: new Date(entry.expiresAtMs).toISOString(),
    demoNotice: 'DEVELOPMENT / DEMO OTP ONLY — never exposed in production mode.',
  };
}

export function clearDemoOtp(sessionId) {
  demoOtpCache.delete(sessionId);
}

// Generic non-production cache helpers for simulated hospital-linking OTPs
export function setScopedDemoOtp(cacheKey, otpCode, expiresAtMs) {
  if (!config.otp.exposeDemoOtp) return;
  purgeExpiredDemoOtps();
  demoOtpCache.set(cacheKey, { code: otpCode, expiresAtMs });
}

export function getScopedDemoOtp(cacheKey) {
  if (!config.otp.exposeDemoOtp) return null;
  purgeExpiredDemoOtps();
  const entry = demoOtpCache.get(cacheKey);
  if (!entry || entry.expiresAtMs <= Date.now()) return null;
  return {
    code: entry.code,
    expiresAt: new Date(entry.expiresAtMs).toISOString(),
    demoNotice: 'SIMULATED DEMO VERIFICATION OTP — no real SMS sent; hidden in production mode.',
  };
}

export function clearScopedDemoOtp(cacheKey) {
  demoOtpCache.delete(cacheKey);
}

export async function issueOtpForSession({ sessionId, patientPhone, enforceCooldown = false }, db = pool) {
  if (enforceCooldown) {
    const latest = await db.query(
      `SELECT created_at FROM otp_verifications
       WHERE session_id = $1
       ORDER BY created_at DESC LIMIT 1`,
      [sessionId]
    );
    if (latest.rowCount > 0) {
      const elapsedSec = (Date.now() - new Date(latest.rows[0].created_at).getTime()) / 1000;
      if (elapsedSec < config.otp.resendCooldownSeconds) {
        const wait = Math.ceil(config.otp.resendCooldownSeconds - elapsedSec);
        throw new AppError(
          429,
          'OTP_COOLDOWN',
          `Please wait ${wait} seconds before requesting a new OTP.`,
          undefined,
          { waitSeconds: wait }
        );
      }
    }
  }

  // Invalidate any prior unused OTPs for this session
  await db.query(
    `UPDATE otp_verifications
     SET invalidated_at = NOW()
     WHERE session_id = $1 AND consumed_at IS NULL AND invalidated_at IS NULL`,
    [sessionId]
  );

  const otpCode = generateNumericOtp(6);
  const salt = crypto.randomBytes(16).toString('hex');
  const otpHash = hashOtp(otpCode, salt, config.otp.secret);
  const expiresAt = new Date(Date.now() + config.otp.ttlSeconds * 1000);
  const destinationMasked = maskPhone(patientPhone);

  const inserted = await db.query(
    `INSERT INTO otp_verifications (session_id, otp_hash, otp_salt, channel, destination_masked, expires_at, max_attempts)
     VALUES ($1,$2,$3,$4,$5,$6,$7)
     RETURNING id, channel, destination_masked, expires_at, attempt_count, max_attempts`,
    [sessionId, otpHash, salt, activeProvider.channel, destinationMasked, expiresAt, config.otp.maxAttempts]
  );

  await activeProvider.sendOtp({ destinationMasked, expiresAt });

  if (config.otp.exposeDemoOtp) {
    demoOtpCache.set(sessionId, { code: otpCode, expiresAtMs: expiresAt.getTime() });
  }

  return {
    verificationId: inserted.rows[0].id,
    channel: inserted.rows[0].channel,
    destinationMasked: inserted.rows[0].destination_masked,
    expiresAt: inserted.rows[0].expires_at,
    maxAttempts: inserted.rows[0].max_attempts,
    demoMode: config.otp.exposeDemoOtp,
  };
}

export async function verifyOtpForSession({ sessionId, otp }, db = pool) {
  const res = await db.query(
    `SELECT * FROM otp_verifications
     WHERE session_id = $1 AND invalidated_at IS NULL AND consumed_at IS NULL
     ORDER BY created_at DESC LIMIT 1`,
    [sessionId]
  );

  if (res.rowCount === 0) {
    return { ok: false, reason: 'OTP_MISSING', message: 'No active OTP found for this session. Request a new OTP.' };
  }

  const record = res.rows[0];
  if (new Date(record.expires_at).getTime() <= Date.now()) {
    await db.query(`UPDATE otp_verifications SET invalidated_at = NOW() WHERE id = $1`, [record.id]);
    clearDemoOtp(sessionId);
    return { ok: false, reason: 'OTP_EXPIRED', message: 'This OTP has expired. Please request a new one.' };
  }

  if (record.attempt_count >= record.max_attempts) {
    await db.query(`UPDATE otp_verifications SET invalidated_at = NOW() WHERE id = $1`, [record.id]);
    clearDemoOtp(sessionId);
    return { ok: false, reason: 'OTP_MAX_ATTEMPTS', message: 'Maximum OTP attempts exceeded. Please request a new OTP.' };
  }

  const matches = verifyOtpHash(otp, record.otp_salt, record.otp_hash, config.otp.secret);
  if (!matches) {
    const updated = await db.query(
      `UPDATE otp_verifications
       SET attempt_count = attempt_count + 1,
           invalidated_at = CASE WHEN attempt_count + 1 >= max_attempts THEN NOW() ELSE invalidated_at END
       WHERE id = $1
       RETURNING attempt_count, max_attempts`,
      [record.id]
    );
    const remaining = Math.max(0, updated.rows[0].max_attempts - updated.rows[0].attempt_count);
    if (remaining === 0) clearDemoOtp(sessionId);
    return {
      ok: false,
      reason: remaining === 0 ? 'OTP_MAX_ATTEMPTS' : 'OTP_INVALID',
      params: remaining === 0 ? undefined : { remaining },
      message:
        remaining === 0
          ? 'Maximum OTP attempts exceeded. Please request a new OTP.'
          : `Incorrect OTP. ${remaining} attempt(s) remaining.`,
    };
  }

  await db.query(
    `UPDATE otp_verifications
     SET verified_at = NOW(), consumed_at = NOW()
     WHERE id = $1`,
    [record.id]
  );
  clearDemoOtp(sessionId);
  return { ok: true, verificationId: record.id };
}
