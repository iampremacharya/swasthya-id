import express from 'express';
import QRCode from 'qrcode';
import { z } from 'zod';
import { config } from '../../config/index.js';
import { pool } from '../../db/pool.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { lookupLimiter, otpLimiter } from '../../middleware/rateLimiters.js';
import { recordAudit } from '../../services/auditService.js';
import { assertProviderAuthorizedForRecords } from '../../services/authorizationService.js';
import { createNotification } from '../../services/notificationService.js';
import {
  clearDemoOtp,
  getDemoOtpForPatientSession,
  issueOtpForSession,
  verifyOtpForSession,
} from '../../services/otpService.js';
import { aggregatePatientRecords } from '../../services/recordAggregator.js';
import { fetchAndStreamHospitalBinary } from '../../services/hospitalFhirClient.js';
import {
  INITIATION_TYPE,
  SESSION_STATUS,
  VALID_CATEGORIES,
  VALID_SOURCES,
} from '../../utils/constants.js';
import { generateOpaqueToken, sha256Hex } from '../../utils/crypto.js';
import { getMessages } from '../../i18n/messages.js';
import { AppError, sendSuccess } from '../../utils/errors.js';
import { resolveRequestLocale } from '../../utils/i18n.js';

export const sharingRouter = express.Router();

const isoDateOpt = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format.')
  .optional()
  .nullable()
  .or(z.literal(''));

const patientQrSchema = z.object({
  sources: z.array(z.enum(VALID_SOURCES)).min(1, 'Select at least one record source.'),
  categories: z.array(z.enum(VALID_CATEGORIES)).min(1, 'Select at least one record category.'),
  dateFrom: isoDateOpt,
  dateTo: isoDateOpt,
  durationMinutes: z.number().int().min(5).max(10080).default(60),
  purpose: z.string().max(300).optional().default('Patient-initiated record sharing during clinical consultation'),
});

const claimQrSchema = z.object({
  token: z.string().min(10).max(512),
});

const providerRequestSchema = z.object({
  swasthyaId: z.string().regex(/^SW-\d{4,8}$/i, 'Enter a valid Swasthya ID (e.g., SW-10001).'),
  sources: z.array(z.enum(VALID_SOURCES)).min(1, 'Select at least one record source.'),
  categories: z.array(z.enum(VALID_CATEGORIES)).min(1, 'Select at least one record category.'),
  dateFrom: isoDateOpt,
  dateTo: isoDateOpt,
  durationMinutes: z.number().int().min(5).max(10080).default(60),
  purpose: z.string().min(5, 'Provide a clear purpose for requesting access.').max(400),
});

const verifyOtpSchema = z.object({
  otp: z.string().regex(/^\d{6}$/, 'OTP must be a 6-digit code.'),
});

const approveSchema = z
  .object({
    approvedSources: z.array(z.enum(VALID_SOURCES)).min(1).optional(),
    approvedCategories: z.array(z.enum(VALID_CATEGORIES)).min(1).optional(),
    note: z.string().max(300).optional(),
  })
  .optional();

const reasonSchema = z
  .object({
    reason: z.string().max(300).optional().default(''),
  })
  .optional();

function cleanDate(val) {
  return val && String(val).trim() ? String(val).trim() : null;
}

function validateDateRange(dateFrom, dateTo) {
  if (dateFrom && dateTo && dateFrom > dateTo) {
    throw new AppError(400, 'INVALID_DATE_RANGE', 'Start date must be on or before end date.');
  }
}

function extractRawToken(input) {
  const trimmed = String(input || '').trim();
  if (trimmed.includes('://') || trimmed.includes('token=')) {
    try {
      const parsed = new URL(trimmed, config.publicFrontendBaseUrl);
      const t = parsed.searchParams.get('token');
      if (t) return t.trim();
    } catch {
      const match = trimmed.match(/token=([A-Za-z0-9_-]+)/);
      if (match) return match[1];
    }
  }
  return trimmed;
}

// ============================================================================
// FLOW A — PATIENT-INITIATED QR GENERATION
// ============================================================================
sharingRouter.post('/patient-qr', requireAuth, requireRole('PATIENT'), async (req, res, next) => {
  try {
    const parsed = patientQrSchema.parse(req.body);
    const dateFrom = cleanDate(parsed.dateFrom);
    const dateTo = cleanDate(parsed.dateTo);
    validateDateRange(dateFrom, dateTo);

    const sources = Array.from(new Set(parsed.sources));
    const categories = Array.from(new Set(parsed.categories));

    // Opaque cryptographically secure QR token (ONLY hash stored in DB!)
    const rawToken = generateOpaqueToken(32);
    const tokenHash = sha256Hex(rawToken);
    const qrExpiresAt = new Date(Date.now() + config.qr.expiryMinutes * 60 * 1000);

    const inserted = await pool.query(
      `INSERT INTO share_sessions (
        initiation_type, patient_id, qr_token_hash, qr_expires_at, status,
        requested_sources, requested_categories, date_from, date_to,
        requested_duration_minutes, purpose
      ) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,$10,$11)
      RETURNING id, status, initiation_type, qr_expires_at, requested_sources, requested_categories, date_from, date_to, requested_duration_minutes, purpose, created_at`,
      [
        INITIATION_TYPE.PATIENT_QR,
        req.auth.patientId,
        tokenHash,
        qrExpiresAt,
        SESSION_STATUS.PENDING_SCAN,
        JSON.stringify(sources),
        JSON.stringify(categories),
        dateFrom,
        dateTo,
        parsed.durationMinutes,
        parsed.purpose,
      ]
    );

    const session = inserted.rows[0];
    // QR contains ONLY an opaque URL/token — never patient ID, name, or clinical data!
    const shareUrl = `${config.publicFrontendBaseUrl}/provider/scan?token=${encodeURIComponent(rawToken)}`;
    const qrDataUrl = await QRCode.toDataURL(shareUrl, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 300,
      color: { dark: '#24132F', light: '#FFFFFF' },
    });

    await recordAudit({
      actorUserId: req.auth.userId,
      actorRole: req.auth.role,
      patientId: req.auth.patientId,
      sessionId: session.id,
      action: 'SESSION_CREATED_QR',
      resourceCategories: categories,
      decision: 'INFO',
      metadata: {
        sources,
        durationMinutes: parsed.durationMinutes,
        qrExpiresAt: qrExpiresAt.toISOString(),
      },
    });

    sendSuccess(
      res,
      {
        sessionId: session.id,
        initiationType: session.initiation_type,
        status: session.status,
        shareUrl,
        qrToken: rawToken, // Returned once to the patient UI; DB stores SHA-256 hash only
        qrDataUrl,
        qrExpiresAt: session.qr_expires_at,
        durationMinutes: session.requested_duration_minutes,
        requestedSources: session.requested_sources,
        requestedCategories: session.requested_categories,
        dateFrom: session.date_from,
        dateTo: session.date_to,
        purpose: session.purpose,
      },
      201
    );
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// FLOW A — PROVIDER SCANS / CLAIMS PATIENT QR TOKEN
// Scanning alone NEVER grants access! It binds provider + sends OTP + notifies patient.
// ============================================================================
sharingRouter.post('/claim-qr', requireAuth, requireRole('PROVIDER'), lookupLimiter, async (req, res, next) => {
  const client = await pool.connect();
  try {
    const parsed = claimQrSchema.parse(req.body);
    const rawToken = extractRawToken(parsed.token);
    if (!rawToken || rawToken.length < 16) {
      throw new AppError(400, 'INVALID_QR_TOKEN', 'The scanned QR token is invalid.');
    }

    const tokenHash = sha256Hex(rawToken);
    await client.query('BEGIN');

    const found = await client.query(
      `SELECT s.*, p.user_id AS patient_user_id, p.swasthya_id, p.phone AS patient_phone
       FROM share_sessions s
       JOIN patients p ON p.id = s.patient_id
       WHERE s.qr_token_hash = $1 AND s.initiation_type = 'PATIENT_QR'
       FOR UPDATE OF s`,
      [tokenHash]
    );

    if (found.rowCount === 0) {
      await recordAudit(
        {
          actorUserId: req.auth.userId,
          actorRole: req.auth.role,
          providerId: req.auth.providerId,
          hospitalId: req.auth.hospitalId,
          action: 'QR_CLAIM_DENIED',
          decision: 'DENIED',
          reasonCode: 'QR_TOKEN_NOT_FOUND',
        },
        client
      );
      await client.query('COMMIT');
      throw new AppError(404, 'QR_NOT_FOUND', 'This QR code is invalid or no longer exists.');
    }

    const session = found.rows[0];

    if (new Date(session.qr_expires_at).getTime() <= Date.now()) {
      await client.query(`UPDATE share_sessions SET status = 'EXPIRED', updated_at = NOW() WHERE id = $1 AND status = 'PENDING_SCAN'`, [session.id]);
      await recordAudit(
        {
          actorUserId: req.auth.userId,
          actorRole: req.auth.role,
          patientId: session.patient_id,
          providerId: req.auth.providerId,
          hospitalId: req.auth.hospitalId,
          sessionId: session.id,
          action: 'QR_CLAIM_DENIED',
          decision: 'DENIED',
          reasonCode: 'QR_EXPIRED',
        },
        client
      );
      await client.query('COMMIT');
      throw new AppError(410, 'QR_EXPIRED', 'This QR code has expired. Ask the patient to generate a new QR code.');
    }

    if (session.status !== SESSION_STATUS.PENDING_SCAN) {
      await recordAudit(
        {
          actorUserId: req.auth.userId,
          actorRole: req.auth.role,
          patientId: session.patient_id,
          providerId: req.auth.providerId,
          hospitalId: req.auth.hospitalId,
          sessionId: session.id,
          action: 'QR_CLAIM_DENIED',
          decision: 'DENIED',
          reasonCode: 'QR_ALREADY_CLAIMED',
          metadata: { currentStatus: session.status },
        },
        client
      );
      await client.query('COMMIT');
      throw new AppError(409, 'QR_ALREADY_USED', 'This QR code has already been scanned or cancelled.');
    }

    await client.query(
      `UPDATE share_sessions
       SET provider_id = $2, hospital_id = $3, status = 'PENDING_CONSENT', updated_at = NOW()
       WHERE id = $1`,
      [session.id, req.auth.providerId, req.auth.hospitalId]
    );

    const otpMeta = await issueOtpForSession(
      { sessionId: session.id, patientPhone: session.patient_phone },
      client
    );

    await createNotification(
      {
        userId: session.patient_user_id,
        patientId: session.patient_id,
        sessionId: session.id,
        type: 'QR_CLAIMED',
        i18nKey: 'notif.qrClaimed',
        params: {
          providerName: req.auth.providerName,
          hospitalName: req.auth.hospitalName,
        },
      },
      client
    );

    await recordAudit(
      {
        actorUserId: req.auth.userId,
        actorRole: req.auth.role,
        patientId: session.patient_id,
        providerId: req.auth.providerId,
        hospitalId: req.auth.hospitalId,
        sessionId: session.id,
        action: 'QR_CLAIMED',
        resourceCategories: session.requested_categories,
        decision: 'INFO',
        metadata: { sources: session.requested_sources },
      },
      client
    );

    await recordAudit(
      {
        actorRole: 'SYSTEM',
        patientId: session.patient_id,
        providerId: req.auth.providerId,
        hospitalId: req.auth.hospitalId,
        sessionId: session.id,
        action: 'OTP_ISSUED',
        decision: 'INFO',
        metadata: { channel: otpMeta.channel, destinationMasked: otpMeta.destinationMasked },
      },
      client
    );

    await client.query('COMMIT');

    // NEVER return OTP or medical records to the provider!
    const locale = req.locale || resolveRequestLocale(req);
    sendSuccess(res, {
      sessionId: session.id,
      initiationType: session.initiation_type,
      status: SESSION_STATUS.PENDING_CONSENT,
      patient: { swasthyaId: session.swasthya_id },
      requestedSources: session.requested_sources,
      requestedCategories: session.requested_categories,
      dateFrom: session.date_from,
      dateTo: session.date_to,
      durationMinutes: session.requested_duration_minutes,
      purpose: session.purpose,
      message: getMessages(locale).sharing.qrClaimedMessage,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

// ============================================================================
// FLOW B — PROVIDER-INITIATED RECORD ACCESS REQUEST
// Submitting a request NEVER grants access! Creates pending session + OTP + notification.
// ============================================================================
sharingRouter.post('/provider-request', requireAuth, requireRole('PROVIDER'), async (req, res, next) => {
  const client = await pool.connect();
  try {
    const parsed = providerRequestSchema.parse(req.body);
    const swasthyaId = parsed.swasthyaId.toUpperCase();
    const dateFrom = cleanDate(parsed.dateFrom);
    const dateTo = cleanDate(parsed.dateTo);
    validateDateRange(dateFrom, dateTo);

    const sources = Array.from(new Set(parsed.sources));
    const categories = Array.from(new Set(parsed.categories));

    await client.query('BEGIN');

    const patientRes = await client.query(
      `SELECT id, user_id, swasthya_id, phone FROM patients WHERE swasthya_id = $1`,
      [swasthyaId]
    );
    if (patientRes.rowCount === 0) {
      throw new AppError(404, 'PATIENT_NOT_FOUND', `No patient found for Swasthya ID ${swasthyaId}.`);
    }
    const patient = patientRes.rows[0];

    const inserted = await client.query(
      `INSERT INTO share_sessions (
        initiation_type, patient_id, provider_id, hospital_id, status,
        requested_sources, requested_categories, date_from, date_to,
        requested_duration_minutes, purpose
      ) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,$10,$11)
      RETURNING id, initiation_type, status, requested_sources, requested_categories, date_from, date_to, requested_duration_minutes, purpose, created_at`,
      [
        INITIATION_TYPE.PROVIDER_REQUEST,
        patient.id,
        req.auth.providerId,
        req.auth.hospitalId,
        SESSION_STATUS.PENDING_CONSENT,
        JSON.stringify(sources),
        JSON.stringify(categories),
        dateFrom,
        dateTo,
        parsed.durationMinutes,
        parsed.purpose.trim(),
      ]
    );
    const session = inserted.rows[0];

    const otpMeta = await issueOtpForSession(
      { sessionId: session.id, patientPhone: patient.phone },
      client
    );

    await createNotification(
      {
        userId: patient.user_id,
        patientId: patient.id,
        sessionId: session.id,
        type: 'ACCESS_REQUEST',
        i18nKey: 'notif.accessRequest',
        params: {
          providerName: req.auth.providerName,
          hospitalName: req.auth.hospitalName,
          count: categories.length,
          purpose: parsed.purpose.trim(),
        },
      },
      client
    );

    await recordAudit(
      {
        actorUserId: req.auth.userId,
        actorRole: req.auth.role,
        patientId: patient.id,
        providerId: req.auth.providerId,
        hospitalId: req.auth.hospitalId,
        sessionId: session.id,
        action: 'SESSION_CREATED_REQUEST',
        resourceCategories: categories,
        decision: 'INFO',
        metadata: { sources, durationMinutes: parsed.durationMinutes },
      },
      client
    );

    await recordAudit(
      {
        actorRole: 'SYSTEM',
        patientId: patient.id,
        providerId: req.auth.providerId,
        hospitalId: req.auth.hospitalId,
        sessionId: session.id,
        action: 'OTP_ISSUED',
        decision: 'INFO',
        metadata: { channel: otpMeta.channel, destinationMasked: otpMeta.destinationMasked },
      },
      client
    );

    await client.query('COMMIT');

    // NEVER return OTP or records to provider!
    const locale = req.locale || resolveRequestLocale(req);
    sendSuccess(
      res,
      {
        sessionId: session.id,
        initiationType: session.initiation_type,
        status: session.status,
        patient: { swasthyaId: patient.swasthya_id },
        requestedSources: session.requested_sources,
        requestedCategories: session.requested_categories,
        dateFrom: session.date_from,
        dateTo: session.date_to,
        durationMinutes: session.requested_duration_minutes,
        purpose: session.purpose,
        message: getMessages(locale).sharing.providerRequestMessage,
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

// ============================================================================
// SHARED SESSION INSPECTION (STRICT OWNERSHIP CHECK)
// ============================================================================
sharingRouter.get('/:id', requireAuth, async (req, res, next) => {
  try {
    const resDb = await pool.query(
      `SELECT s.*,
              p.swasthya_id, p.full_name AS patient_name,
              pr.full_name AS provider_name, pr.specialty AS provider_specialty, pr.provider_code,
              h.code AS hospital_code, h.name AS hospital_name,
              c.decision AS consent_decision, c.approved_sources, c.approved_categories,
              c.date_from AS consent_date_from, c.date_to AS consent_date_to,
              c.decided_at, c.revoked_at, c.revoked_reason,
              (SELECT ov.destination_masked FROM otp_verifications ov WHERE ov.session_id = s.id ORDER BY ov.created_at DESC LIMIT 1) AS otp_destination_masked,
              (SELECT ov.expires_at FROM otp_verifications ov WHERE ov.session_id = s.id AND ov.invalidated_at IS NULL AND ov.consumed_at IS NULL ORDER BY ov.created_at DESC LIMIT 1) AS otp_expires_at,
              (SELECT ov.verified_at FROM otp_verifications ov WHERE ov.session_id = s.id AND ov.verified_at IS NOT NULL ORDER BY ov.verified_at DESC LIMIT 1) AS otp_verified_at
       FROM share_sessions s
       JOIN patients p ON p.id = s.patient_id
       LEFT JOIN providers pr ON pr.id = s.provider_id
       LEFT JOIN hospitals h ON h.id = s.hospital_id
       LEFT JOIN consents c ON c.session_id = s.id
       WHERE s.id = $1`,
      [req.params.id]
    );

    if (resDb.rowCount === 0) {
      throw new AppError(404, 'SESSION_NOT_FOUND', 'Sharing session not found.');
    }

    const row = resDb.rows[0];
    const isOwningPatient = req.auth.role === 'PATIENT' && row.patient_id === req.auth.patientId;
    const isBoundProvider =
      req.auth.role === 'PROVIDER' &&
      row.provider_id === req.auth.providerId &&
      row.hospital_id === req.auth.hospitalId;

    if (!isOwningPatient && !isBoundProvider) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have access to this sharing session.');
    }

    // Lazily update expired state
    let status = row.status;
    if (status === SESSION_STATUS.AUTHORIZED && row.access_expires_at && new Date(row.access_expires_at).getTime() <= Date.now()) {
      status = SESSION_STATUS.EXPIRED;
      await pool.query(`UPDATE share_sessions SET status = 'EXPIRED', updated_at = NOW() WHERE id = $1`, [row.id]);
    } else if (status === SESSION_STATUS.PENDING_SCAN && row.qr_expires_at && new Date(row.qr_expires_at).getTime() <= Date.now()) {
      status = SESSION_STATUS.EXPIRED;
      await pool.query(`UPDATE share_sessions SET status = 'EXPIRED', updated_at = NOW() WHERE id = $1`, [row.id]);
    }

    const locale = req.locale || resolveRequestLocale(req);
    const msg = getMessages(locale);
    sendSuccess(res, {
      id: row.id,
      initiationType: row.initiation_type,
      status,
      patient: {
        swasthyaId: row.swasthya_id,
        fullName: isOwningPatient || status === SESSION_STATUS.AUTHORIZED ? row.patient_name : msg.maskedPatientName(row.swasthya_id),
      },
      provider: row.provider_name
        ? {
            name: row.provider_name,
            specialty: row.provider_specialty,
            code: row.provider_code,
            hospitalCode: row.hospital_code,
            hospitalName: row.hospital_name,
          }
        : null,
      requestedSources: row.requested_sources,
      requestedCategories: row.requested_categories,
      dateFrom: row.date_from,
      dateTo: row.date_to,
      requestedDurationMinutes: row.requested_duration_minutes,
      purpose: row.purpose,
      qrExpiresAt: row.qr_expires_at,
      accessStartsAt: row.access_starts_at,
      accessExpiresAt: row.access_expires_at,
      createdAt: row.created_at,
      consent: row.consent_decision
        ? {
            decision: row.consent_decision,
            approvedSources: row.approved_sources,
            approvedCategories: row.approved_categories,
            dateFrom: row.consent_date_from,
            dateTo: row.consent_date_to,
            decidedAt: row.decided_at,
            revokedAt: row.revoked_at,
            revokedReason: row.revoked_reason,
          }
        : null,
      otp: {
        destinationMasked: row.otp_destination_masked,
        expiresAt: row.otp_expires_at,
        verifiedAt: row.otp_verified_at,
        // Demo OTP is STRICTLY limited to the owning PATIENT in non-production demo mode.
        demoOtp: isOwningPatient && status === SESSION_STATUS.PENDING_CONSENT ? getDemoOtpForPatientSession(row.id) : null,
      },
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// SHARED OTP RESEND & VERIFY (PATIENT ONLY)
// ============================================================================
sharingRouter.post('/:id/resend-otp', requireAuth, requireRole('PATIENT'), otpLimiter, async (req, res, next) => {
  try {
    const found = await pool.query(
      `SELECT id, patient_id, provider_id, hospital_id, status FROM share_sessions WHERE id = $1`,
      [req.params.id]
    );
    if (found.rowCount === 0) throw new AppError(404, 'SESSION_NOT_FOUND', 'Sharing session not found.');
    const session = found.rows[0];
    if (session.patient_id !== req.auth.patientId) throw new AppError(403, 'FORBIDDEN', 'Not your sharing session.');
    if (session.status !== SESSION_STATUS.PENDING_CONSENT) {
      throw new AppError(409, 'INVALID_STATE', 'OTP can only be resent while the request is awaiting OTP verification.');
    }

    const otpMeta = await issueOtpForSession({
      sessionId: session.id,
      patientPhone: req.auth.patientPhone,
      enforceCooldown: true,
    });

    await recordAudit({
      actorUserId: req.auth.userId,
      actorRole: req.auth.role,
      patientId: session.patient_id,
      providerId: session.provider_id,
      hospitalId: session.hospital_id,
      sessionId: session.id,
      action: 'OTP_ISSUED',
      decision: 'INFO',
      metadata: { resent: true, destinationMasked: otpMeta.destinationMasked },
    });

    sendSuccess(res, {
      ...otpMeta,
      demoOtp: getDemoOtpForPatientSession(session.id),
    });
  } catch (err) {
    next(err);
  }
});

sharingRouter.post('/:id/verify-otp', requireAuth, requireRole('PATIENT'), otpLimiter, async (req, res, next) => {
  try {
    const parsed = verifyOtpSchema.parse(req.body);
    const found = await pool.query(
      `SELECT id, patient_id, provider_id, hospital_id, status FROM share_sessions WHERE id = $1`,
      [req.params.id]
    );
    if (found.rowCount === 0) throw new AppError(404, 'SESSION_NOT_FOUND', 'Sharing session not found.');
    const session = found.rows[0];
    if (session.patient_id !== req.auth.patientId) throw new AppError(403, 'FORBIDDEN', 'Not your sharing session.');
    if (session.status !== SESSION_STATUS.PENDING_CONSENT) {
      throw new AppError(409, 'INVALID_STATE', `OTP verification is not valid in status ${session.status}.`);
    }

    const result = await verifyOtpForSession({ sessionId: session.id, otp: parsed.otp });
    if (!result.ok) {
      await recordAudit({
        actorUserId: req.auth.userId,
        actorRole: req.auth.role,
        patientId: session.patient_id,
        providerId: session.provider_id,
        hospitalId: session.hospital_id,
        sessionId: session.id,
        action: 'OTP_FAILED',
        decision: 'DENIED',
        reasonCode: result.reason,
      });
      throw new AppError(
        result.reason === 'OTP_EXPIRED' ? 410 : 400,
        result.reason,
        result.message,
        undefined,
        result.params
      );
    }

    await pool.query(
      `UPDATE share_sessions SET status = 'OTP_VERIFIED', updated_at = NOW() WHERE id = $1`,
      [session.id]
    );

    await recordAudit({
      actorUserId: req.auth.userId,
      actorRole: req.auth.role,
      patientId: session.patient_id,
      providerId: session.provider_id,
      hospitalId: session.hospital_id,
      sessionId: session.id,
      action: 'OTP_VERIFIED',
      decision: 'ALLOWED',
    });

    const locale = req.locale || resolveRequestLocale(req);
    sendSuccess(res, {
      sessionId: session.id,
      status: SESSION_STATUS.OTP_VERIFIED,
      message: getMessages(locale).sharing.otpVerifiedMessage,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// SHARED EXPLICIT CONSENT APPROVAL / REJECTION / REVOCATION (PATIENT ONLY)
// ============================================================================
sharingRouter.post('/:id/approve', requireAuth, requireRole('PATIENT'), async (req, res, next) => {
  const client = await pool.connect();
  try {
    const parsed = approveSchema.parse(req.body) || {};
    await client.query('BEGIN');

    const found = await client.query(
      `SELECT s.*, pr.user_id AS provider_user_id
       FROM share_sessions s
       LEFT JOIN providers pr ON pr.id = s.provider_id
       WHERE s.id = $1 FOR UPDATE OF s`,
      [req.params.id]
    );
    if (found.rowCount === 0) throw new AppError(404, 'SESSION_NOT_FOUND', 'Sharing session not found.');
    const session = found.rows[0];
    if (session.patient_id !== req.auth.patientId) throw new AppError(403, 'FORBIDDEN', 'Not your sharing session.');

    // Strict defense: OTP verification MUST precede approval!
    if (session.status !== SESSION_STATUS.OTP_VERIFIED) {
      throw new AppError(
        409,
        'OTP_VERIFICATION_REQUIRED',
        'Complete OTP verification before approving record access.'
      );
    }
    if (!session.provider_id || !session.hospital_id) {
      throw new AppError(409, 'PROVIDER_NOT_BOUND', 'No provider has claimed this sharing session yet.');
    }

    const requestedSources = Array.isArray(session.requested_sources) ? session.requested_sources : [];
    const requestedCategories = Array.isArray(session.requested_categories) ? session.requested_categories : [];

    // Patient may narrow approved scope, NEVER widen beyond requested scope
    const approvedSources = parsed.approvedSources
      ? Array.from(new Set(parsed.approvedSources))
      : requestedSources;
    const approvedCategories = parsed.approvedCategories
      ? Array.from(new Set(parsed.approvedCategories))
      : requestedCategories;

    if (approvedSources.some((s) => !requestedSources.includes(s))) {
      throw new AppError(400, 'INVALID_SCOPE', 'Approved sources cannot exceed the session scope.');
    }
    if (approvedCategories.some((c) => !requestedCategories.includes(c))) {
      throw new AppError(400, 'INVALID_SCOPE', 'Approved categories cannot exceed the session scope.');
    }

    const accessStartsAt = new Date();
    const accessExpiresAt = new Date(accessStartsAt.getTime() + session.requested_duration_minutes * 60 * 1000);

    await client.query(
      `INSERT INTO consents (
        session_id, patient_id, provider_id, hospital_id,
        approved_sources, approved_categories, date_from, date_to,
        decision, decision_reason, decided_at, access_starts_at, access_expires_at
      ) VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8,'APPROVED',$9,$10,$10,$11)`,
      [
        session.id,
        session.patient_id,
        session.provider_id,
        session.hospital_id,
        JSON.stringify(approvedSources),
        JSON.stringify(approvedCategories),
        session.date_from,
        session.date_to,
        parsed.note || null,
        accessStartsAt,
        accessExpiresAt,
      ]
    );

    await client.query(
      `UPDATE share_sessions
       SET status = 'AUTHORIZED', access_starts_at = $2, access_expires_at = $3, updated_at = NOW()
       WHERE id = $1`,
      [session.id, accessStartsAt, accessExpiresAt]
    );

    await createNotification(
      {
        userId: session.provider_user_id,
        patientId: session.patient_id,
        sessionId: session.id,
        type: 'CONSENT_APPROVED',
        i18nKey: 'notif.consentApproved',
        params: {
          swasthyaId: req.auth.swasthyaId,
          expiresAt: accessExpiresAt.toISOString(),
        },
      },
      client
    );

    await recordAudit(
      {
        actorUserId: req.auth.userId,
        actorRole: req.auth.role,
        patientId: session.patient_id,
        providerId: session.provider_id,
        hospitalId: session.hospital_id,
        sessionId: session.id,
        action: 'CONSENT_APPROVED',
        resourceCategories: approvedCategories,
        decision: 'ALLOWED',
        metadata: {
          approvedSources,
          accessExpiresAt: accessExpiresAt.toISOString(),
        },
      },
      client
    );

    await client.query('COMMIT');

    sendSuccess(res, {
      sessionId: session.id,
      status: SESSION_STATUS.AUTHORIZED,
      approvedSources,
      approvedCategories,
      accessStartsAt,
      accessExpiresAt,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

sharingRouter.post('/:id/reject', requireAuth, requireRole('PATIENT'), async (req, res, next) => {
  const client = await pool.connect();
  try {
    const parsed = reasonSchema.parse(req.body) || {};
    await client.query('BEGIN');

    const found = await client.query(
      `SELECT s.*, pr.user_id AS provider_user_id
       FROM share_sessions s
       LEFT JOIN providers pr ON pr.id = s.provider_id
       WHERE s.id = $1 FOR UPDATE OF s`,
      [req.params.id]
    );
    if (found.rowCount === 0) throw new AppError(404, 'SESSION_NOT_FOUND', 'Sharing session not found.');
    const session = found.rows[0];
    if (session.patient_id !== req.auth.patientId) throw new AppError(403, 'FORBIDDEN', 'Not your sharing session.');

    if (![SESSION_STATUS.PENDING_CONSENT, SESSION_STATUS.OTP_VERIFIED].includes(session.status)) {
      throw new AppError(409, 'INVALID_STATE', `Cannot reject session in status ${session.status}.`);
    }

    await client.query(`UPDATE share_sessions SET status = 'REJECTED', updated_at = NOW() WHERE id = $1`, [session.id]);
    await client.query(
      `UPDATE otp_verifications SET invalidated_at = NOW() WHERE session_id = $1 AND invalidated_at IS NULL`,
      [session.id]
    );
    clearDemoOtp(session.id);

    if (session.provider_id && session.hospital_id) {
      await client.query(
        `INSERT INTO consents (session_id, patient_id, provider_id, hospital_id, decision, decision_reason, decided_at)
         VALUES ($1,$2,$3,$4,'REJECTED',$5,NOW())`,
        [session.id, session.patient_id, session.provider_id, session.hospital_id, parsed.reason || 'Patient declined request']
      );
      await createNotification(
        {
          userId: session.provider_user_id,
          patientId: session.patient_id,
          sessionId: session.id,
          type: 'CONSENT_REJECTED',
          i18nKey: 'notif.consentRejected',
          params: { swasthyaId: req.auth.swasthyaId },
        },
        client
      );
    }

    await recordAudit(
      {
        actorUserId: req.auth.userId,
        actorRole: req.auth.role,
        patientId: session.patient_id,
        providerId: session.provider_id,
        hospitalId: session.hospital_id,
        sessionId: session.id,
        action: 'CONSENT_REJECTED',
        decision: 'DENIED',
        reasonCode: 'PATIENT_REJECTED',
      },
      client
    );

    await client.query('COMMIT');
    sendSuccess(res, { sessionId: session.id, status: SESSION_STATUS.REJECTED });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

sharingRouter.post('/:id/revoke', requireAuth, requireRole('PATIENT'), async (req, res, next) => {
  const client = await pool.connect();
  try {
    const parsed = reasonSchema.parse(req.body) || {};
    await client.query('BEGIN');

    const found = await client.query(
      `SELECT s.*, pr.user_id AS provider_user_id
       FROM share_sessions s
       LEFT JOIN providers pr ON pr.id = s.provider_id
       WHERE s.id = $1 FOR UPDATE OF s`,
      [req.params.id]
    );
    if (found.rowCount === 0) throw new AppError(404, 'SESSION_NOT_FOUND', 'Sharing session not found.');
    const session = found.rows[0];
    if (session.patient_id !== req.auth.patientId) throw new AppError(403, 'FORBIDDEN', 'Not your sharing session.');

    if ([SESSION_STATUS.REVOKED, SESSION_STATUS.REJECTED].includes(session.status)) {
      throw new AppError(409, 'ALREADY_CLOSED', 'This sharing session is already closed.');
    }

    await client.query(`UPDATE share_sessions SET status = 'REVOKED', updated_at = NOW() WHERE id = $1`, [session.id]);
    await client.query(
      `UPDATE consents SET decision = 'REVOKED', revoked_at = NOW(), revoked_reason = $2 WHERE session_id = $1`,
      [session.id, parsed.reason || 'Revoked by patient']
    );
    await client.query(
      `UPDATE otp_verifications SET invalidated_at = NOW() WHERE session_id = $1 AND invalidated_at IS NULL`,
      [session.id]
    );
    clearDemoOtp(session.id);

    if (session.provider_user_id) {
      await createNotification(
        {
          userId: session.provider_user_id,
          patientId: session.patient_id,
          sessionId: session.id,
          type: 'CONSENT_REVOKED',
          i18nKey: 'notif.consentRevoked',
          params: { swasthyaId: req.auth.swasthyaId },
        },
        client
      );
    }

    await recordAudit(
      {
        actorUserId: req.auth.userId,
        actorRole: req.auth.role,
        patientId: session.patient_id,
        providerId: session.provider_id,
        hospitalId: session.hospital_id,
        sessionId: session.id,
        action: 'CONSENT_REVOKED',
        decision: 'INFO',
        reasonCode: 'PATIENT_REVOKED',
      },
      client
    );

    await client.query('COMMIT');
    sendSuccess(res, { sessionId: session.id, status: SESSION_STATUS.REVOKED });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

// ============================================================================
// SHARED AUTHORIZED RECORD RETRIEVAL (PROVIDER ONLY)
// Enforces every authorization invariant on EVERY single read!
// ============================================================================
sharingRouter.get('/:id/records', requireAuth, requireRole('PROVIDER'), async (req, res, next) => {
  try {
    const requestedSourceFilter =
      typeof req.query.source === 'string' && req.query.source.trim()
        ? req.query.source.split(',').map((s) => s.trim()).filter(Boolean)
        : null;
    const requestedCategoryFilter =
      typeof req.query.category === 'string' && req.query.category.trim()
        ? req.query.category.split(',').map((c) => c.trim().toUpperCase()).filter(Boolean)
        : null;
    const requestedDateFrom =
      typeof req.query.dateFrom === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.dateFrom)
        ? req.query.dateFrom
        : null;
    const requestedDateTo =
      typeof req.query.dateTo === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.dateTo)
        ? req.query.dateTo
        : null;

    const authz = await assertProviderAuthorizedForRecords({
      sessionId: req.params.id,
      auth: req.auth,
      requestedSourceFilter,
      requestedCategoryFilter,
      requestedDateFrom,
      requestedDateTo,
    });

    const aggregated = await aggregatePatientRecords({
      patientId: authz.session.patient_id,
      swasthyaId: authz.session.swasthya_id,
      sources: authz.effectiveSources,
      categories: authz.effectiveCategories,
      dateFrom: authz.effectiveDateFrom,
      dateTo: authz.effectiveDateTo,
      correlationId: req.params.id,
      locale: req.locale || resolveRequestLocale(req),
    });

    await recordAudit({
      actorUserId: req.auth.userId,
      actorRole: req.auth.role,
      patientId: authz.session.patient_id,
      providerId: req.auth.providerId,
      hospitalId: req.auth.hospitalId,
      sessionId: authz.session.id,
      action: aggregated.partialFailure ? 'SOURCE_PARTIAL_FAILURE' : 'RECORDS_ACCESSED',
      resourceCategories: authz.effectiveCategories,
      decision: aggregated.partialFailure ? 'PARTIAL' : 'ALLOWED',
      metadata: {
        sources: authz.effectiveSources,
        totalReturned: aggregated.total,
        sourcesStatus: aggregated.sourcesStatus.map((s) => ({ code: s.sourceCode, status: s.status, count: s.recordCount })),
      },
    });

    sendSuccess(res, {
      sessionId: authz.session.id,
      initiationType: authz.session.initiation_type,
      patient: {
        swasthyaId: authz.session.swasthya_id,
        fullName: authz.session.patient_name,
      },
      approvedScope: authz.approvedScope,
      ...aggregated,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// SHARED AUTHORIZED DOCUMENT BINARY PROXY (PROVIDER ONLY)
// Requires active session + approved source + approved DOCUMENT category!
// ============================================================================
sharingRouter.get('/:id/documents/:hospitalCode/:docId/content', requireAuth, requireRole('PROVIDER'), async (req, res, next) => {
  try {
    const hospitalCode = String(req.params.hospitalCode || '').trim().toLowerCase();
    const docId = String(req.params.docId || '').trim();
    const download = req.query.download === '1' || req.query.download === 'true';

    if (!['hospital-a', 'hospital-b'].includes(hospitalCode)) {
      throw new AppError(400, 'INVALID_HOSPITAL', 'Unsupported hospital source.');
    }

    const authz = await assertProviderAuthorizedForRecords({
      sessionId: req.params.id,
      auth: req.auth,
      requestedSourceFilter: [hospitalCode],
      requestedCategoryFilter: ['DOCUMENT'],
    });

    const mappingRes = await pool.query(
      `SELECT h.id AS hospital_id, m.external_patient_id
       FROM patient_hospital_mappings m
       JOIN hospitals h ON h.id = m.hospital_id
       WHERE m.patient_id = $1 AND h.code = $2 AND m.mapping_status = 'VERIFIED' AND h.status = 'ACTIVE'`,
      [authz.session.patient_id, hospitalCode]
    );
    if (mappingRes.rowCount === 0) {
      throw new AppError(404, 'NO_MAPPING', 'No verified hospital mapping for this patient.');
    }

    const mapping = mappingRes.rows[0];
    const locale = req.locale || resolveRequestLocale(req);
    const result = await fetchAndStreamHospitalBinary({
      hospitalCode,
      externalPatientId: mapping.external_patient_id,
      docId,
      download,
      correlationId: `session-${req.params.id}-${docId}`,
      res,
      locale,
    });

    if (!result.ok) {
      await recordAudit({
        actorUserId: req.auth.userId,
        actorRole: req.auth.role,
        patientId: authz.session.patient_id,
        providerId: req.auth.providerId,
        hospitalId: req.auth.hospitalId,
        sessionId: authz.session.id,
        sourceCode: hospitalCode,
        resourceCategories: ['DOCUMENT'],
        action: result.status === 503 ? 'DOCUMENT_SOURCE_UNAVAILABLE' : 'DOCUMENT_ACCESS_DENIED',
        decision: 'DENIED',
        reasonCode: result.code,
        metadata: { docId },
      });
      if (!result.aborted && !res.headersSent) {
        return res.status(result.status).json({
          success: false,
          error: { code: result.code, message: result.message },
        });
      }
      return;
    }

    await recordAudit({
      actorUserId: req.auth.userId,
      actorRole: req.auth.role,
      patientId: authz.session.patient_id,
      providerId: req.auth.providerId,
      hospitalId: req.auth.hospitalId,
      sessionId: authz.session.id,
      sourceCode: hospitalCode,
      resourceCategories: ['DOCUMENT'],
      action: download ? 'DOCUMENT_DOWNLOADED' : 'DOCUMENT_VIEWED',
      decision: 'ALLOWED',
      metadata: { docId, contentType: result.contentType, bytes: result.bytes },
    });
  } catch (err) {
    next(err);
  }
});
