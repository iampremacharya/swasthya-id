import crypto from 'node:crypto';
import express from 'express';
import { z } from 'zod';
import { config } from '../../config/index.js';
import { pool } from '../../db/pool.js';
import { lookupLimiter } from '../../middleware/rateLimiters.js';
import { recordAudit } from '../../services/auditService.js';
import { createNotification } from '../../services/notificationService.js';
import { setScopedDemoOtp } from '../../services/otpService.js';
import { generateNumericOtp, hashOtp, maskPhone } from '../../utils/crypto.js';
import { AppError, sendSuccess } from '../../utils/errors.js';

export const hospitalLinkRouter = express.Router();

const LINK_EXPIRY_MINUTES = 30;

const createLinkSchema = z.object({
  swasthyaId: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^SW-\d{4,8}$/, 'Invalid Swasthya ID format (expected e.g. SW-10001).'),
  externalPatientId: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{2,40}$/, 'Invalid hospital local patient ID.'),
  externalPatientLabel: z.string().trim().max(160).optional().default(''),
  staffName: z.string().trim().max(120).optional().default('Hospital Staff'),
});

function timingSafeMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

// Authenticates Hospital A or Hospital B using distinct per-hospital linking API keys
// (separate from FHIR read keys). Never trusts hospital identity from request body!
async function requireHospitalIntegrationAuth(req, _res, next) {
  try {
    const hospitalCode = String(req.get('X-Hospital-Code') || '').trim().toLowerCase();
    const apiKey = String(req.get('X-Hospital-Api-Key') || '');

    const hospitalCfg = config.fhir.hospitals[hospitalCode];
    if (!hospitalCfg) {
      return next(new AppError(401, 'INVALID_HOSPITAL', 'Unrecognized hospital integration client.'));
    }
    if (!hospitalCfg.linkApiKey) {
      return next(new AppError(503, 'LINK_KEY_NOT_CONFIGURED', 'Hospital linking API key is not configured on central platform.'));
    }
    if (!timingSafeMatch(apiKey, hospitalCfg.linkApiKey)) {
      await recordAudit({
        actorRole: 'HOSPITAL_SYSTEM',
        sourceCode: hospitalCode,
        action: 'HOSPITAL_LINK_AUTH_FAILED',
        decision: 'DENIED',
        reasonCode: 'INVALID_API_KEY',
      });
      return next(new AppError(401, 'UNAUTHORIZED', 'Invalid hospital integration credentials.'));
    }

    const hRes = await pool.query('SELECT id, code, name FROM hospitals WHERE code = $1 AND status = $2', [
      hospitalCode,
      'ACTIVE',
    ]);
    if (hRes.rowCount === 0) {
      return next(new AppError(403, 'HOSPITAL_INACTIVE', 'Participating hospital is not active.'));
    }
    req.hospital = hRes.rows[0];
    next();
  } catch (err) {
    next(err);
  }
}

hospitalLinkRouter.use(requireHospitalIntegrationAuth);

// Create a pending patient-to-hospital linking request.
// NEVER automatically creates a VERIFIED mapping!
// NEVER returns patient clinical records or PII (name/DOB/phone) to the hospital.
hospitalLinkRouter.post('/link-requests', lookupLimiter, async (req, res, next) => {
  const client = await pool.connect();
  try {
    const parsed = createLinkSchema.parse(req.body);
    await client.query('BEGIN');

    const patientRes = await client.query(
      `SELECT id, user_id, swasthya_id, phone FROM patients WHERE swasthya_id = $1`,
      [parsed.swasthyaId]
    );
    if (patientRes.rowCount === 0) {
      await recordAudit(
        {
          actorRole: 'HOSPITAL_SYSTEM',
          hospitalId: req.hospital.id,
          sourceCode: req.hospital.code,
          action: 'HOSPITAL_LINK_REQUEST_FAILED',
          decision: 'DENIED',
          reasonCode: 'SWASTHYA_ID_NOT_FOUND',
          metadata: { externalPatientId: parsed.externalPatientId, attemptedSwasthyaId: parsed.swasthyaId },
        },
        client
      );
      await client.query('COMMIT');
      throw new AppError(
        404,
        'SWASTHYA_ID_NOT_FOUND',
        `Swasthya ID ${parsed.swasthyaId} was not found. Local patient registration remains intact and unlinked.`
      );
    }

    const patient = patientRes.rows[0];

    // Check existing verified mappings to avoid duplicates or wrong-patient linking
    const existingPatientMap = await client.query(
      `SELECT id, external_patient_id, mapping_status FROM patient_hospital_mappings
       WHERE patient_id = $1 AND hospital_id = $2`,
      [patient.id, req.hospital.id]
    );
    if (existingPatientMap.rowCount > 0 && existingPatientMap.rows[0].mapping_status === 'VERIFIED') {
      const m = existingPatientMap.rows[0];
      if (m.external_patient_id === parsed.externalPatientId) {
        await client.query('COMMIT');
        return sendSuccess(res, {
          status: 'ALREADY_VERIFIED',
          mappingExists: true,
          externalPatientId: m.external_patient_id,
          message: 'This local patient record is already verified and linked to this Swasthya ID.',
        });
      }
      await recordAudit(
        {
          actorRole: 'HOSPITAL_SYSTEM',
          patientId: patient.id,
          hospitalId: req.hospital.id,
          sourceCode: req.hospital.code,
          action: 'HOSPITAL_LINK_CONFLICT',
          decision: 'DENIED',
          reasonCode: 'SWASTHYA_ALREADY_MAPPED_DIFFERENT_PATIENT',
          metadata: { attemptedExternalId: parsed.externalPatientId },
        },
        client
      );
      await client.query('COMMIT');
      throw new AppError(
        409,
        'MAPPING_CONFLICT',
        `This Swasthya ID is already linked to a different local patient at ${req.hospital.name}. No mapping was changed.`
      );
    }

    const existingExternalMap = await client.query(
      `SELECT id, patient_id, mapping_status FROM patient_hospital_mappings
       WHERE hospital_id = $1 AND external_patient_id = $2 AND mapping_status = 'VERIFIED'`,
      [req.hospital.id, parsed.externalPatientId]
    );
    if (existingExternalMap.rowCount > 0 && existingExternalMap.rows[0].patient_id !== patient.id) {
      await recordAudit(
        {
          actorRole: 'HOSPITAL_SYSTEM',
          patientId: patient.id,
          hospitalId: req.hospital.id,
          sourceCode: req.hospital.code,
          action: 'HOSPITAL_LINK_CONFLICT',
          decision: 'DENIED',
          reasonCode: 'EXTERNAL_ID_ALREADY_MAPPED',
          metadata: { externalPatientId: parsed.externalPatientId },
        },
        client
      );
      await client.query('COMMIT');
      throw new AppError(
        409,
        'EXTERNAL_ID_ALREADY_LINKED',
        `Local patient ${parsed.externalPatientId} is already linked to a different Swasthya ID.`
      );
    }

    // Expire any stale pending requests
    await client.query(
      `UPDATE hospital_link_requests
       SET status = 'EXPIRED', updated_at = NOW()
       WHERE status = 'PENDING_VERIFICATION' AND expires_at <= NOW()`
    );

    // Cancel prior pending requests for the same (hospital, external_patient_id) targeting a different Swasthya ID
    await client.query(
      `UPDATE hospital_link_requests
       SET status = 'CANCELLED', updated_at = NOW()
       WHERE hospital_id = $1 AND external_patient_id = $2 AND status = 'PENDING_VERIFICATION' AND patient_id <> $3`,
      [req.hospital.id, parsed.externalPatientId, patient.id]
    );

    // Reuse active pending request for identical tuple instead of generating duplicates
    const existingPending = await client.query(
      `SELECT id, status, destination_masked, expires_at, otp_expires_at
       FROM hospital_link_requests
       WHERE patient_id = $1 AND hospital_id = $2 AND external_patient_id = $3 AND status = 'PENDING_VERIFICATION'
       ORDER BY created_at DESC LIMIT 1`,
      [patient.id, req.hospital.id, parsed.externalPatientId]
    );
    if (existingPending.rowCount > 0) {
      const pReq = existingPending.rows[0];
      await client.query('COMMIT');
      return sendSuccess(res, {
        requestId: pReq.id,
        status: pReq.status,
        externalPatientId: parsed.externalPatientId,
        destinationMasked: pReq.destination_masked,
        expiresAt: pReq.expires_at,
        verificationMode: 'SIMULATED_DEMO_OTP',
        reused: true,
        message: 'A verification request is already pending patient confirmation in Swasthya ID.',
      });
    }

    // Create new simulated verification OTP (HMAC-hashed; NEVER stored in plaintext in DB or returned to hospital!)
    const otpCode = generateNumericOtp(6);
    const salt = crypto.randomBytes(16).toString('hex');
    const otpHash = hashOtp(otpCode, salt, config.otp.secret);
    const expiresAt = new Date(Date.now() + LINK_EXPIRY_MINUTES * 60 * 1000);
    const otpExpiresAt = new Date(Date.now() + config.otp.ttlSeconds * 1000);
    const destinationMasked = maskPhone(patient.phone);

    const inserted = await client.query(
      `INSERT INTO hospital_link_requests (
        patient_id, hospital_id, external_patient_id, external_patient_label, initiated_by_staff,
        status, otp_hash, otp_salt, destination_masked, otp_expires_at, max_attempts, expires_at
      ) VALUES ($1,$2,$3,$4,$5,'PENDING_VERIFICATION',$6,$7,$8,$9,$10,$11)
      RETURNING id, status, expires_at, destination_masked`,
      [
        patient.id,
        req.hospital.id,
        parsed.externalPatientId,
        parsed.externalPatientLabel || `${parsed.externalPatientId} at ${req.hospital.name}`,
        parsed.staffName,
        otpHash,
        salt,
        destinationMasked,
        otpExpiresAt,
        config.otp.maxAttempts,
        expiresAt,
      ]
    );

    const linkReq = inserted.rows[0];
    setScopedDemoOtp(`link:${linkReq.id}`, otpCode, otpExpiresAt.getTime());

    await createNotification(
      {
        userId: patient.user_id,
        patientId: patient.id,
        type: 'LINK_REQUEST',
        title: `Confirm hospital linking: ${req.hospital.name}`,
        message: `${parsed.staffName} requested to link local record ${parsed.externalPatientId} to your Swasthya ID (${patient.swasthya_id}). Open Connected Hospitals to verify (simulated OTP) or reject. Linking does NOT grant record-sharing consent.`,
      },
      client
    );

    await recordAudit(
      {
        actorRole: 'HOSPITAL_SYSTEM',
        patientId: patient.id,
        hospitalId: req.hospital.id,
        sourceCode: req.hospital.code,
        action: 'HOSPITAL_LINK_REQUESTED',
        decision: 'INFO',
        metadata: {
          linkRequestId: linkReq.id,
          externalPatientId: parsed.externalPatientId,
          initiatedByStaff: parsed.staffName,
          verificationMode: 'SIMULATED_DEMO_OTP',
        },
      },
      client
    );

    await client.query('COMMIT');

    sendSuccess(
      res,
      {
        requestId: linkReq.id,
        status: linkReq.status,
        externalPatientId: parsed.externalPatientId,
        destinationMasked: linkReq.destination_masked,
        expiresAt: linkReq.expires_at,
        verificationMode: 'SIMULATED_DEMO_OTP',
        notice: 'DEMO ONLY: Simulated OTP confirmation is displayed inside the patient portal. No real SMS is sent.',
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

// Hospital polls verification status for a link request it created.
// Reveals swasthyaId ONLY after patient verification succeeds.
hospitalLinkRouter.get('/link-requests/:requestId', async (req, res, next) => {
  try {
    const found = await pool.query(
      `SELECT lr.id, lr.hospital_id, lr.external_patient_id, lr.status, lr.verified_at,
              lr.decided_at, lr.expires_at, p.swasthya_id
       FROM hospital_link_requests lr
       JOIN patients p ON p.id = lr.patient_id
       WHERE lr.id = $1 AND lr.hospital_id = $2`,
      [req.params.requestId, req.hospital.id]
    );
    if (found.rowCount === 0) {
      throw new AppError(404, 'LINK_REQUEST_NOT_FOUND', 'Linking request not found for this hospital.');
    }
    const row = found.rows[0];
    let status = row.status;
    if (status === 'PENDING_VERIFICATION' && new Date(row.expires_at).getTime() <= Date.now()) {
      await pool.query(
        `UPDATE hospital_link_requests SET status = 'EXPIRED', updated_at = NOW() WHERE id = $1 AND status = 'PENDING_VERIFICATION'`,
        [row.id]
      );
      status = 'EXPIRED';
    }

    sendSuccess(res, {
      requestId: row.id,
      externalPatientId: row.external_patient_id,
      status,
      swasthyaId: status === 'VERIFIED' ? row.swasthya_id : null,
      verifiedAt: row.verified_at,
      decidedAt: row.decided_at,
      expiresAt: row.expires_at,
    });
  } catch (err) {
    next(err);
  }
});
