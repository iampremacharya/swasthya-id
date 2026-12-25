import crypto from 'node:crypto';
import express from 'express';
import { z } from 'zod';
import { config } from '../../config/index.js';
import { pool } from '../../db/pool.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { otpLimiter } from '../../middleware/rateLimiters.js';
import { recordAudit } from '../../services/auditService.js';
import { createNotification, renderStoredNotificationRow } from '../../services/notificationService.js';
import { getMessages } from '../../i18n/messages.js';
import { resolveRequestLocale } from '../../utils/i18n.js';
import { checkHospitalHealth, fetchAndStreamHospitalBinary } from '../../services/hospitalFhirClient.js';
import {
  clearScopedDemoOtp,
  getDemoOtpForPatientSession,
  getScopedDemoOtp,
  setScopedDemoOtp,
} from '../../services/otpService.js';
import { aggregatePatientRecords } from '../../services/recordAggregator.js';
import { VALID_CATEGORIES, VALID_SOURCES, SOURCE_LABELS } from '../../utils/constants.js';
import { generateNumericOtp, hashOtp, maskPhone, verifyOtpHash } from '../../utils/crypto.js';
import { AppError, sendSuccess } from '../../utils/errors.js';

export const patientRouter = express.Router();

patientRouter.use(requireAuth, requireRole('PATIENT'));

const selfRecordSchema = z.object({
  category: z.enum(['ENCOUNTER', 'DIAGNOSIS', 'LAB_REPORT', 'DIAGNOSTIC_REPORT', 'PRESCRIPTION']),
  display: z.string().min(2).max(160),
  value: z.string().max(120).optional().default(''),
  unit: z.string().max(32).optional().default(''),
  summary: z.string().max(600).optional().default(''),
  effectiveDate: z.string().optional(),
});

const verifyLinkSchema = z.object({
  otp: z.string().regex(/^\d{6}$/, 'Verification code must be 6 digits.'),
});

const CATEGORY_TO_RESOURCE_TYPE = {
  ENCOUNTER: 'Encounter',
  DIAGNOSIS: 'Condition',
  LAB_REPORT: 'Observation',
  DIAGNOSTIC_REPORT: 'DiagnosticReport',
  PRESCRIPTION: 'MedicationRequest',
};

patientRouter.get('/me', async (req, res, next) => {
  try {
    const p = await pool.query(
      `SELECT id, swasthya_id, full_name, date_of_birth, gender, phone, address, blood_group, emergency_contact, created_at
       FROM patients WHERE id = $1`,
      [req.auth.patientId]
    );
    const r = p.rows[0];
    sendSuccess(res, {
      id: r.id,
      swasthyaId: r.swasthya_id,
      fullName: r.full_name,
      dateOfBirth: r.date_of_birth,
      gender: r.gender,
      phone: r.phone,
      address: r.address,
      bloodGroup: r.blood_group,
      emergencyContact: r.emergency_contact,
      email: req.auth.email,
      createdAt: r.created_at,
    });
  } catch (err) {
    next(err);
  }
});

patientRouter.get('/me/hospitals', async (req, res, next) => {
  try {
    const checkHealth = req.query.checkHealth === 'true' || req.query.checkHealth === '1';

    await pool.query(
      `UPDATE hospital_link_requests
       SET status = 'EXPIRED', updated_at = NOW()
       WHERE patient_id = $1 AND status = 'PENDING_VERIFICATION' AND expires_at <= NOW()`,
      [req.auth.patientId]
    );

    const mapped = await pool.query(
      `SELECT h.id, h.code, h.name, h.city, h.district, h.integration_mode, h.status,
              m.external_patient_id, m.mapping_status, m.verified_at,
              (SELECT lr.id FROM hospital_link_requests lr
               WHERE lr.hospital_id = h.id AND lr.patient_id = $1 AND lr.status = 'PENDING_VERIFICATION'
               ORDER BY lr.created_at DESC LIMIT 1) AS pending_link_id,
              (SELECT lr.external_patient_id FROM hospital_link_requests lr
               WHERE lr.hospital_id = h.id AND lr.patient_id = $1 AND lr.status = 'PENDING_VERIFICATION'
               ORDER BY lr.created_at DESC LIMIT 1) AS pending_external_id
       FROM hospitals h
       LEFT JOIN patient_hospital_mappings m
         ON m.hospital_id = h.id AND m.patient_id = $1 AND m.mapping_status = 'VERIFIED'
       ORDER BY h.code ASC`,
      [req.auth.patientId]
    );

    const locale = req.locale || resolveRequestLocale(req);
    const healthMap = {};
    if (checkHealth) {
      await Promise.all(
        mapped.rows.map(async (h) => {
          healthMap[h.code] = await checkHospitalHealth(h.code, locale);
        })
      );
    }

    const msg = getMessages(locale);
    const sources = [
      {
        code: 'swasthya_id',
        name: msg.sourceLabels.swasthya_id || SOURCE_LABELS.swasthya_id,
        city: msg.platformVaultCity,
        connected: true,
        linkStatus: 'VERIFIED',
        localPatientId: req.auth.swasthyaId,
        integrationMode: 'PLATFORM_DB',
        availability: 'ONLINE',
        availabilityMessage: null,
      },
      ...mapped.rows.map((h) => ({
        id: h.id,
        code: h.code,
        name: h.name,
        city: h.city,
        district: h.district,
        connected: Boolean(h.external_patient_id),
        linkStatus: h.external_patient_id
          ? 'VERIFIED'
          : h.pending_link_id
            ? 'PENDING_VERIFICATION'
            : 'UNLINKED',
        localPatientId: h.external_patient_id || null,
        pendingLinkId: h.pending_link_id || null,
        pendingExternalPatientId: h.pending_external_id || null,
        verifiedAt: h.verified_at || null,
        integrationMode: h.integration_mode,
        status: h.status,
        availability: healthMap[h.code]?.status || 'UNKNOWN',
        availabilityMessage: healthMap[h.code]?.message || null,
      })),
    ];

    sendSuccess(res, sources);
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// PATIENT HOSPITAL-LINKING VERIFICATION REQUESTS
// Separate from clinical record-sharing consent!
// ============================================================================
patientRouter.get('/me/link-requests', async (req, res, next) => {
  try {
    await pool.query(
      `UPDATE hospital_link_requests
       SET status = 'EXPIRED', updated_at = NOW()
       WHERE patient_id = $1 AND status = 'PENDING_VERIFICATION' AND expires_at <= NOW()`,
      [req.auth.patientId]
    );

    const rows = await pool.query(
      `SELECT lr.id, lr.external_patient_id, lr.external_patient_label, lr.initiated_by_staff,
              lr.status, lr.destination_masked, lr.otp_expires_at, lr.expires_at,
              lr.verified_at, lr.decided_at, lr.decision_reason, lr.created_at,
              h.code AS hospital_code, h.name AS hospital_name, h.city AS hospital_city
       FROM hospital_link_requests lr
       JOIN hospitals h ON h.id = lr.hospital_id
       WHERE lr.patient_id = $1
       ORDER BY lr.created_at DESC
       LIMIT 50`,
      [req.auth.patientId]
    );

    sendSuccess(
      res,
      rows.rows.map((r) => ({
        id: r.id,
        hospitalCode: r.hospital_code,
        hospitalName: r.hospital_name,
        hospitalCity: r.hospital_city,
        externalPatientId: r.external_patient_id,
        externalPatientLabel: r.external_patient_label,
        initiatedByStaff: r.initiated_by_staff,
        status: r.status,
        destinationMasked: r.destination_masked,
        otpExpiresAt: r.otp_expires_at,
        expiresAt: r.expires_at,
        verifiedAt: r.verified_at,
        decidedAt: r.decided_at,
        decisionReason: r.decision_reason,
        createdAt: r.created_at,
        verificationMode: 'SIMULATED_DEMO_OTP',
        demoOtp: r.status === 'PENDING_VERIFICATION' ? getScopedDemoOtp(`link:${r.id}`) : null,
      }))
    );
  } catch (err) {
    next(err);
  }
});

patientRouter.post('/me/link-requests/:id/resend-otp', otpLimiter, async (req, res, next) => {
  try {
    const found = await pool.query(
      `SELECT id, patient_id, hospital_id, status, expires_at FROM hospital_link_requests WHERE id = $1`,
      [req.params.id]
    );
    if (found.rowCount === 0) throw new AppError(404, 'LINK_REQUEST_NOT_FOUND', 'Linking request not found.');
    const lr = found.rows[0];
    if (lr.patient_id !== req.auth.patientId) throw new AppError(403, 'FORBIDDEN', 'Not your linking request.');
    if (lr.status !== 'PENDING_VERIFICATION' || new Date(lr.expires_at).getTime() <= Date.now()) {
      throw new AppError(409, 'INVALID_STATE', 'This linking request is no longer pending verification.');
    }

    const otpCode = generateNumericOtp(6);
    const salt = crypto.randomBytes(16).toString('hex');
    const otpHash = hashOtp(otpCode, salt, config.otp.secret);
    const otpExpiresAt = new Date(Date.now() + config.otp.ttlSeconds * 1000);
    const destinationMasked = maskPhone(req.auth.patientPhone);

    await pool.query(
      `UPDATE hospital_link_requests
       SET otp_hash = $2, otp_salt = $3, otp_expires_at = $4, attempt_count = 0, destination_masked = $5, updated_at = NOW()
       WHERE id = $1`,
      [lr.id, otpHash, salt, otpExpiresAt, destinationMasked]
    );

    setScopedDemoOtp(`link:${lr.id}`, otpCode, otpExpiresAt.getTime());

    sendSuccess(res, {
      requestId: lr.id,
      destinationMasked,
      otpExpiresAt,
      verificationMode: 'SIMULATED_DEMO_OTP',
      demoOtp: getScopedDemoOtp(`link:${lr.id}`),
    });
  } catch (err) {
    next(err);
  }
});

patientRouter.post('/me/link-requests/:id/verify', otpLimiter, async (req, res, next) => {
  const client = await pool.connect();
  try {
    const parsed = verifyLinkSchema.parse(req.body);
    await client.query('BEGIN');

    const found = await client.query(
      `SELECT lr.*, h.code AS hospital_code, h.name AS hospital_name
       FROM hospital_link_requests lr
       JOIN hospitals h ON h.id = lr.hospital_id
       WHERE lr.id = $1 FOR UPDATE OF lr`,
      [req.params.id]
    );
    if (found.rowCount === 0) throw new AppError(404, 'LINK_REQUEST_NOT_FOUND', 'Linking request not found.');
    const lr = found.rows[0];
    if (lr.patient_id !== req.auth.patientId) throw new AppError(403, 'FORBIDDEN', 'Not your linking request.');
    if (lr.status !== 'PENDING_VERIFICATION') {
      throw new AppError(409, 'INVALID_STATE', `Linking request cannot be verified in status ${lr.status}.`);
    }
    if (new Date(lr.expires_at).getTime() <= Date.now() || new Date(lr.otp_expires_at).getTime() <= Date.now()) {
      await client.query(`UPDATE hospital_link_requests SET status = 'EXPIRED', updated_at = NOW() WHERE id = $1`, [lr.id]);
      clearScopedDemoOtp(`link:${lr.id}`);
      await client.query('COMMIT');
      throw new AppError(410, 'OTP_EXPIRED', 'Verification code or linking request has expired. Please request a new code.');
    }
    if (lr.attempt_count >= lr.max_attempts) {
      await client.query(`UPDATE hospital_link_requests SET status = 'REJECTED', decision_reason = 'Max verification attempts exceeded', decided_at = NOW(), updated_at = NOW() WHERE id = $1`, [lr.id]);
      clearScopedDemoOtp(`link:${lr.id}`);
      await client.query('COMMIT');
      throw new AppError(400, 'OTP_MAX_ATTEMPTS', 'Maximum verification attempts exceeded.');
    }

    const ok = verifyOtpHash(parsed.otp, lr.otp_salt, lr.otp_hash, config.otp.secret);
    if (!ok) {
      const upd = await client.query(
        `UPDATE hospital_link_requests SET attempt_count = attempt_count + 1, updated_at = NOW() WHERE id = $1 RETURNING attempt_count, max_attempts`,
        [lr.id]
      );
      await recordAudit(
        {
          actorUserId: req.auth.userId,
          actorRole: req.auth.role,
          patientId: req.auth.patientId,
          hospitalId: lr.hospital_id,
          sourceCode: lr.hospital_code,
          action: 'HOSPITAL_LINK_OTP_FAILED',
          decision: 'DENIED',
          reasonCode: 'OTP_INVALID',
          metadata: { linkRequestId: lr.id, externalPatientId: lr.external_patient_id },
        },
        client
      );
      await client.query('COMMIT');
      const remaining = Math.max(0, upd.rows[0].max_attempts - upd.rows[0].attempt_count);
      throw new AppError(
        400,
        'OTP_INVALID',
        `Incorrect verification code. ${remaining} attempt(s) remaining.`,
        undefined,
        { remaining }
      );
    }

    // Double-check uniqueness before creating mapping (prevents wrong-patient or duplicate mappings)
    const conflictExt = await client.query(
      `SELECT patient_id FROM patient_hospital_mappings
       WHERE hospital_id = $1 AND external_patient_id = $2 AND mapping_status = 'VERIFIED'`,
      [lr.hospital_id, lr.external_patient_id]
    );
    if (conflictExt.rowCount > 0 && conflictExt.rows[0].patient_id !== lr.patient_id) {
      throw new AppError(409, 'EXTERNAL_ID_ALREADY_LINKED', 'That local hospital record is already linked to another Swasthya ID.');
    }

    await client.query(
      `INSERT INTO patient_hospital_mappings (patient_id, hospital_id, external_patient_id, mapping_status, verified_at, link_request_id)
       VALUES ($1,$2,$3,'VERIFIED',NOW(),$4)
       ON CONFLICT (patient_id, hospital_id) DO UPDATE SET
         external_patient_id = EXCLUDED.external_patient_id,
         mapping_status = 'VERIFIED',
         verified_at = NOW(),
         link_request_id = EXCLUDED.link_request_id,
         updated_at = NOW()`,
      [lr.patient_id, lr.hospital_id, lr.external_patient_id, lr.id]
    );

    await client.query(
      `UPDATE hospital_link_requests
       SET status = 'VERIFIED', verified_at = NOW(), decided_at = NOW(), updated_at = NOW()
       WHERE id = $1`,
      [lr.id]
    );

    clearScopedDemoOtp(`link:${lr.id}`);

    await createNotification(
      {
        userId: req.auth.userId,
        patientId: req.auth.patientId,
        type: 'LINK_VERIFIED',
        i18nKey: 'notif.linkVerified',
        params: {
          hospitalName: lr.hospital_name,
          externalPatientId: lr.external_patient_id,
          swasthyaId: req.auth.swasthyaId,
        },
      },
      client
    );

    await recordAudit(
      {
        actorUserId: req.auth.userId,
        actorRole: req.auth.role,
        patientId: req.auth.patientId,
        hospitalId: lr.hospital_id,
        sourceCode: lr.hospital_code,
        action: 'HOSPITAL_LINK_VERIFIED',
        decision: 'ALLOWED',
        metadata: { linkRequestId: lr.id, externalPatientId: lr.external_patient_id },
      },
      client
    );

    const locale = req.locale || resolveRequestLocale(req);
    await client.query('COMMIT');
    sendSuccess(res, {
      requestId: lr.id,
      hospitalCode: lr.hospital_code,
      hospitalName: lr.hospital_name,
      externalPatientId: lr.external_patient_id,
      status: 'VERIFIED',
      notice: getMessages(locale).linkVerifiedNotice,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

patientRouter.post('/me/link-requests/:id/reject', async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const found = await client.query(
      `SELECT lr.*, h.code AS hospital_code, h.name AS hospital_name
       FROM hospital_link_requests lr
       JOIN hospitals h ON h.id = lr.hospital_id
       WHERE lr.id = $1 FOR UPDATE OF lr`,
      [req.params.id]
    );
    if (found.rowCount === 0) throw new AppError(404, 'LINK_REQUEST_NOT_FOUND', 'Linking request not found.');
    const lr = found.rows[0];
    if (lr.patient_id !== req.auth.patientId) throw new AppError(403, 'FORBIDDEN', 'Not your linking request.');
    if (lr.status !== 'PENDING_VERIFICATION') {
      throw new AppError(409, 'INVALID_STATE', `Cannot reject linking request in status ${lr.status}.`);
    }

    await client.query(
      `UPDATE hospital_link_requests
       SET status = 'REJECTED', decided_at = NOW(), decision_reason = 'Rejected by patient', updated_at = NOW()
       WHERE id = $1`,
      [lr.id]
    );
    clearScopedDemoOtp(`link:${lr.id}`);

    await createNotification(
      {
        userId: req.auth.userId,
        patientId: req.auth.patientId,
        type: 'LINK_REJECTED',
        i18nKey: 'notif.linkRejected',
        params: {
          hospitalName: lr.hospital_name,
          externalPatientId: lr.external_patient_id,
        },
      },
      client
    );

    await recordAudit(
      {
        actorUserId: req.auth.userId,
        actorRole: req.auth.role,
        patientId: req.auth.patientId,
        hospitalId: lr.hospital_id,
        sourceCode: lr.hospital_code,
        action: 'HOSPITAL_LINK_REJECTED',
        decision: 'DENIED',
        reasonCode: 'PATIENT_REJECTED',
        metadata: { linkRequestId: lr.id, externalPatientId: lr.external_patient_id },
      },
      client
    );

    await client.query('COMMIT');
    sendSuccess(res, { requestId: lr.id, status: 'REJECTED' });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

// ============================================================================
// UNIFIED RECORDS & SECURE DOCUMENT PROXY (ORIGINATING HOSPITAL RETAINS FILE)
// ============================================================================
patientRouter.get('/me/records', async (req, res, next) => {
  try {
    const rawSources = typeof req.query.source === 'string' ? req.query.source.split(',').filter(Boolean) : [];
    const rawCats = typeof req.query.category === 'string' ? req.query.category.split(',').filter(Boolean) : [];
    const sources = rawSources.length ? rawSources.filter((s) => VALID_SOURCES.includes(s)) : VALID_SOURCES;
    const categories = rawCats.length ? rawCats.filter((c) => VALID_CATEGORIES.includes(c)) : VALID_CATEGORIES;

    const locale = req.locale || resolveRequestLocale(req);
    const aggregated = await aggregatePatientRecords({
      patientId: req.auth.patientId,
      swasthyaId: req.auth.swasthyaId,
      sources,
      categories,
      dateFrom: typeof req.query.dateFrom === 'string' ? req.query.dateFrom : null,
      dateTo: typeof req.query.dateTo === 'string' ? req.query.dateTo : null,
      locale,
    });

    sendSuccess(res, aggregated);
  } catch (err) {
    next(err);
  }
});

// Secure streaming document proxy for the owning patient ONLY.
// Requires verified mapping to originating hospital; hospital independently enforces patient ownership!
patientRouter.get('/me/documents/:hospitalCode/:docId/content', async (req, res, next) => {
  try {
    const hospitalCode = String(req.params.hospitalCode || '').trim().toLowerCase();
    const docId = String(req.params.docId || '').trim();
    const download = req.query.download === '1' || req.query.download === 'true';

    if (!['hospital-a', 'hospital-b'].includes(hospitalCode)) {
      throw new AppError(400, 'INVALID_HOSPITAL', 'Unsupported originating hospital.');
    }

    const mappingRes = await pool.query(
      `SELECT h.id AS hospital_id, h.name AS hospital_name, m.external_patient_id
       FROM patient_hospital_mappings m
       JOIN hospitals h ON h.id = m.hospital_id
       WHERE m.patient_id = $1 AND h.code = $2 AND m.mapping_status = 'VERIFIED' AND h.status = 'ACTIVE'`,
      [req.auth.patientId, hospitalCode]
    );
    if (mappingRes.rowCount === 0) {
      await recordAudit({
        actorUserId: req.auth.userId,
        actorRole: req.auth.role,
        patientId: req.auth.patientId,
        sourceCode: hospitalCode,
        action: 'DOCUMENT_ACCESS_DENIED',
        decision: 'DENIED',
        reasonCode: 'NO_VERIFIED_MAPPING',
        metadata: { docId },
      });
      throw new AppError(403, 'NOT_LINKED', 'You do not have a verified link to this hospital.');
    }

    const mapping = mappingRes.rows[0];
    const locale = req.locale || resolveRequestLocale(req);
    const result = await fetchAndStreamHospitalBinary({
      hospitalCode,
      externalPatientId: mapping.external_patient_id,
      docId,
      download,
      correlationId: `patient-${req.auth.swasthyaId}-${docId}`,
      res,
      locale,
    });

    if (!result.ok) {
      await recordAudit({
        actorUserId: req.auth.userId,
        actorRole: req.auth.role,
        patientId: req.auth.patientId,
        hospitalId: mapping.hospital_id,
        sourceCode: hospitalCode,
        action: result.status === 503 ? 'DOCUMENT_SOURCE_UNAVAILABLE' : 'DOCUMENT_ACCESS_DENIED',
        decision: 'DENIED',
        reasonCode: result.code,
        metadata: { docId, externalPatientId: mapping.external_patient_id },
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
      patientId: req.auth.patientId,
      hospitalId: mapping.hospital_id,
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

patientRouter.post('/me/records', async (req, res, next) => {
  try {
    const parsed = selfRecordSchema.parse(req.body);
    const localRecordId = `SWREC-${Date.now().toString().slice(-7)}`;
    const resourceType = CATEGORY_TO_RESOURCE_TYPE[parsed.category];
    const effectiveDate = parsed.effectiveDate ? new Date(parsed.effectiveDate) : new Date();
    if (Number.isNaN(effectiveDate.valueOf())) {
      throw new AppError(400, 'INVALID_DATE', 'Invalid effective date.');
    }

    const inserted = await pool.query(
      `INSERT INTO platform_records (
        patient_id, local_record_id, resource_type, category, code, code_system,
        display, effective_date, status, value, unit, summary, performer, raw_payload
      ) VALUES ($1,$2,$3,$4,$5,'urn:swasthya:patient-entry',$6,$7,'final',$8,$9,$10,'Patient Self-Entry (Swasthya ID Wallet)',$11)
      RETURNING local_record_id, resource_type, category, display, effective_date, value, unit, summary, performer`,
      [
        req.auth.patientId,
        localRecordId,
        resourceType,
        parsed.category,
        `SYN-SELF-${parsed.category}`,
        parsed.display,
        effectiveDate.toISOString(),
        parsed.value || null,
        parsed.unit || null,
        parsed.summary || null,
        JSON.stringify({ synthetic: true, selfReported: true }),
      ]
    );
    sendSuccess(res, inserted.rows[0], 201);
  } catch (err) {
    next(err);
  }
});

patientRouter.get('/me/records/:recordId', async (req, res, next) => {
  try {
    const recordId = decodeURIComponent(req.params.recordId);
    const sourceCode = recordId.split(':')[0];
    if (!VALID_SOURCES.includes(sourceCode)) {
      throw new AppError(404, 'RECORD_NOT_FOUND', 'Record not found.');
    }
    const aggregated = await aggregatePatientRecords({
      patientId: req.auth.patientId,
      swasthyaId: req.auth.swasthyaId,
      sources: [sourceCode],
      categories: VALID_CATEGORIES,
    });
    const record = aggregated.records.find((r) => r.id === recordId);
    if (!record) {
      throw new AppError(404, 'RECORD_NOT_FOUND', 'Record not found in your permitted health records.');
    }
    sendSuccess(res, record);
  } catch (err) {
    next(err);
  }
});

patientRouter.get('/me/share-requests', async (req, res, next) => {
  try {
    await pool.query(
      `UPDATE share_sessions SET status = 'EXPIRED', updated_at = NOW()
       WHERE patient_id = $1
         AND (
           (status = 'PENDING_SCAN' AND qr_expires_at <= NOW())
           OR (status = 'AUTHORIZED' AND access_expires_at <= NOW())
         )`,
      [req.auth.patientId]
    );

    const rows = await pool.query(
      `SELECT s.id, s.initiation_type, s.status, s.requested_sources, s.requested_categories,
              s.date_from, s.date_to, s.requested_duration_minutes, s.purpose,
              s.qr_expires_at, s.access_starts_at, s.access_expires_at, s.created_at, s.updated_at,
              pr.full_name AS provider_name, pr.specialty AS provider_specialty, pr.provider_code,
              h.code AS hospital_code, h.name AS hospital_name,
              c.decision AS consent_decision, c.approved_sources, c.approved_categories,
              c.decided_at, c.revoked_at,
              (SELECT ov.destination_masked FROM otp_verifications ov WHERE ov.session_id = s.id ORDER BY ov.created_at DESC LIMIT 1) AS otp_destination_masked,
              (SELECT ov.expires_at FROM otp_verifications ov WHERE ov.session_id = s.id AND ov.invalidated_at IS NULL AND ov.consumed_at IS NULL ORDER BY ov.created_at DESC LIMIT 1) AS otp_expires_at
       FROM share_sessions s
       LEFT JOIN providers pr ON pr.id = s.provider_id
       LEFT JOIN hospitals h ON h.id = s.hospital_id
       LEFT JOIN consents c ON c.session_id = s.id
       WHERE s.patient_id = $1
       ORDER BY s.created_at DESC
       LIMIT 100`,
      [req.auth.patientId]
    );

    const enriched = rows.rows.map((r) => ({
      id: r.id,
      initiationType: r.initiation_type,
      status: r.status,
      requestedSources: r.requested_sources,
      requestedCategories: r.requested_categories,
      dateFrom: r.date_from,
      dateTo: r.date_to,
      requestedDurationMinutes: r.requested_duration_minutes,
      purpose: r.purpose,
      qrExpiresAt: r.qr_expires_at,
      accessStartsAt: r.access_starts_at,
      accessExpiresAt: r.access_expires_at,
      createdAt: r.created_at,
      provider: r.provider_name
        ? {
            name: r.provider_name,
            specialty: r.provider_specialty,
            code: r.provider_code,
            hospitalCode: r.hospital_code,
            hospitalName: r.hospital_name,
          }
        : null,
      consent: r.consent_decision
        ? {
            decision: r.consent_decision,
            approvedSources: r.approved_sources,
            approvedCategories: r.approved_categories,
            decidedAt: r.decided_at,
            revokedAt: r.revoked_at,
          }
        : null,
      otp: r.otp_destination_masked
        ? {
            destinationMasked: r.otp_destination_masked,
            expiresAt: r.otp_expires_at,
            demoOtp: r.status === 'PENDING_CONSENT' ? getDemoOtpForPatientSession(r.id) : null,
          }
        : null,
    }));

    sendSuccess(res, enriched);
  } catch (err) {
    next(err);
  }
});

patientRouter.get('/me/notifications', async (req, res, next) => {
  try {
    const locale = req.locale || resolveRequestLocale(req);
    const rows = await pool.query(
      `SELECT id, session_id, type, title, message, is_read, created_at
       FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC LIMIT 50`,
      [req.auth.userId]
    );
    sendSuccess(res, rows.rows.map((r) => renderStoredNotificationRow(r, locale)));
  } catch (err) {
    next(err);
  }
});

patientRouter.post('/me/notifications/:id/read', async (req, res, next) => {
  try {
    await pool.query('UPDATE notifications SET is_read = TRUE WHERE id = $1 AND user_id = $2', [
      req.params.id,
      req.auth.userId,
    ]);
    sendSuccess(res, { read: true });
  } catch (err) {
    next(err);
  }
});

patientRouter.get('/me/access-history', async (req, res, next) => {
  try {
    const rows = await pool.query(
      `SELECT a.id, a.actor_role, a.session_id, a.action, a.source_code, a.resource_categories,
              a.decision, a.reason_code, a.metadata, a.created_at,
              pr.full_name AS provider_name, h.name AS hospital_name
       FROM audit_logs a
       LEFT JOIN providers pr ON pr.id = a.provider_id
       LEFT JOIN hospitals h ON h.id = a.hospital_id
       WHERE a.patient_id = $1
       ORDER BY a.created_at DESC
       LIMIT 120`,
      [req.auth.patientId]
    );
    sendSuccess(res, rows.rows);
  } catch (err) {
    next(err);
  }
});
