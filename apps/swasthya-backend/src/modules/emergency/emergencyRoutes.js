import crypto from 'node:crypto';
import express from 'express';
import { z } from 'zod';
import { config } from '../../config/index.js';
import { pool } from '../../db/pool.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { emergencyLimiter } from '../../middleware/rateLimiters.js';
import { recordAudit } from '../../services/auditService.js';
import {
  createEmergencyAccessRequest,
  formatPatientEmergencyContact,
  getEmergencyProfileForSession,
  listEmergencySessionsForActor,
  lookupPatientForEmergency,
  removePatientEmergencyContact,
  resolveHospitalDoctorActor,
  resolvePortalProviderActor,
  savePatientEmergencyContact,
} from '../../services/emergencyService.js';
import { EMERGENCY_CATEGORY_LABELS, EMERGENCY_REASON_CODES, EMERGENCY_REASONS, EMERGENCY_SESSION_MINUTES } from '../../utils/constants.js';
import { AppError, sendSuccess } from '../../utils/errors.js';
import { getMessages } from '../../i18n/messages.js';
import { renderEmergencyDeliveryRow } from '../../services/notificationService.js';
import { resolveRequestLocale } from '../../utils/i18n.js';

export const patientEmergencyRouter = express.Router();
export const emergencyRouter = express.Router();
export const hospitalEmergencyIntegrationRouter = express.Router();

const emergencySettingsSchema = z.object({
  emergencyAccessEnabled: z.boolean(),
  confirmChange: z.literal(true, {
    errorMap: () => ({ message: 'Please confirm that you understand this change before saving.' }),
  }),
});

const emergencyContactSchema = z.object({
  name: z.string().trim().min(1, 'Enter the emergency contact name.').max(120),
  relationship: z.string().trim().max(60).optional().default(''),
  phone: z.string().trim().min(1, 'Enter a phone number for the emergency contact.').max(32),
  notifyEnabled: z.boolean().optional().default(false),
});

const lookupBodySchema = z.object({
  swasthyaId: z.string().trim().toUpperCase().regex(/^SW-\d{4,8}$/, 'Enter a valid Swasthya ID (for example: SW-10001).'),
});

const requestBodySchema = z.object({
  swasthyaId: z.string().trim().toUpperCase().regex(/^SW-\d{4,8}$/, 'Enter a valid Swasthya ID (for example: SW-10001).'),
  reasonCode: z.enum(EMERGENCY_REASON_CODES),
  justification: z.string().trim().min(10, 'Provide a legitimate emergency justification (at least 10 characters).').max(500),
});

const hospitalActorSchema = z.object({
  doctorExternalId: z.string().trim().min(1).max(120),
  doctorUsername: z.string().trim().min(1).max(160),
  doctorName: z.string().trim().min(1).max(160),
  doctorRole: z.string().trim().min(1).max(40),
  department: z.string().trim().max(120).optional().default(''),
});

function timingSafeMatch(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

// ============================================================================
// 1. PATIENT EMERGENCY SETTINGS & OPTIONAL EMERGENCY CONTACT
// ============================================================================
patientEmergencyRouter.use(requireAuth, requireRole('PATIENT'));

patientEmergencyRouter.get('/emergency-settings', async (req, res, next) => {
  try {
    const pRes = await pool.query(
      `SELECT id, swasthya_id, emergency_access_enabled, emergency_access_updated_at,
              emergency_contact, emergency_contact_name, emergency_contact_relationship,
              emergency_contact_phone, emergency_contact_notify_enabled, emergency_contact_updated_at
       FROM patients
       WHERE id = $1`,
      [req.auth.patientId]
    );
    const r = pRes.rows[0];
    const locale = req.locale || resolveRequestLocale(req);
    const msg = getMessages(locale);
    sendSuccess(res, {
      swasthyaId: r.swasthya_id,
      emergencyAccessEnabled: Boolean(r.emergency_access_enabled),
      emergencyAccessUpdatedAt: r.emergency_access_updated_at,
      sessionDurationMinutes: EMERGENCY_SESSION_MINUTES,
      includedCategories: Object.keys(EMERGENCY_CATEGORY_LABELS).map((code) => ({
        code,
        label: msg.emergencyCategories[code] || EMERGENCY_CATEGORY_LABELS[code],
      })),
      emergencyContact: formatPatientEmergencyContact(r, { includeLegacyNote: true }),
      policyNotice: msg.emergencyProfile.policyNotice,
    });
  } catch (err) {
    next(err);
  }
});

patientEmergencyRouter.put('/emergency-settings/preference', async (req, res, next) => {
  const client = await pool.connect();
  try {
    const parsed = emergencySettingsSchema.parse(req.body);
    await client.query('BEGIN');

    const prevRes = await client.query(
      `SELECT emergency_access_enabled FROM patients WHERE id = $1 FOR UPDATE`,
      [req.auth.patientId]
    );
    const previous = Boolean(prevRes.rows[0]?.emergency_access_enabled);

    const upd = await client.query(
      `UPDATE patients
       SET emergency_access_enabled = $2, emergency_access_updated_at = NOW(), updated_at = NOW()
       WHERE id = $1
       RETURNING emergency_access_enabled, emergency_access_updated_at`,
      [req.auth.patientId, parsed.emergencyAccessEnabled]
    );

    // If patient disables Emergency Access, immediately revoke any currently active emergency sessions!
    let revokedCount = 0;
    if (previous && !parsed.emergencyAccessEnabled) {
      const rev = await client.query(
        `UPDATE emergency_access_sessions
         SET status = 'REVOKED', revoked_at = NOW(), revoked_reason = 'PATIENT_DISABLED_PREFERENCE', updated_at = NOW()
         WHERE patient_id = $1 AND status = 'ACTIVE'
         RETURNING id, request_id, provider_id, hospital_id`,
        [req.auth.patientId]
      );
      revokedCount = rev.rowCount;
      for (const s of rev.rows) {
        await recordAudit(
          {
            actorUserId: req.auth.userId,
            actorRole: req.auth.role,
            patientId: req.auth.patientId,
            providerId: s.provider_id,
            hospitalId: s.hospital_id,
            emergencyRequestId: s.request_id,
            emergencySessionId: s.id,
            action: 'EMERGENCY_SESSION_REVOKED',
            decision: 'INFO',
            reasonCode: 'PATIENT_DISABLED_PREFERENCE',
          },
          client
        );
      }
    }

    await recordAudit(
      {
        actorUserId: req.auth.userId,
        actorRole: req.auth.role,
        patientId: req.auth.patientId,
        action: 'EMERGENCY_PREFERENCE_CHANGED',
        decision: 'INFO',
        metadata: {
          previousState: previous ? 'ENABLED' : 'DISABLED',
          newState: parsed.emergencyAccessEnabled ? 'ENABLED' : 'DISABLED',
          revokedActiveSessions: revokedCount,
        },
      },
      client
    );

    await client.query('COMMIT');
    sendSuccess(res, {
      emergencyAccessEnabled: Boolean(upd.rows[0].emergency_access_enabled),
      emergencyAccessUpdatedAt: upd.rows[0].emergency_access_updated_at,
      revokedActiveSessions: revokedCount,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

patientEmergencyRouter.put('/emergency-settings/contact', async (req, res, next) => {
  try {
    const parsed = emergencyContactSchema.parse(req.body);
    const saved = await savePatientEmergencyContact({
      userId: req.auth.userId,
      role: req.auth.role,
      patientId: req.auth.patientId,
      input: parsed,
    });
    sendSuccess(res, saved);
  } catch (err) {
    next(err);
  }
});

patientEmergencyRouter.delete('/emergency-settings/contact', async (req, res, next) => {
  try {
    const cleared = await removePatientEmergencyContact({
      userId: req.auth.userId,
      role: req.auth.role,
      patientId: req.auth.patientId,
    });
    sendSuccess(res, cleared);
  } catch (err) {
    next(err);
  }
});

patientEmergencyRouter.get('/emergency-history', async (req, res, next) => {
  try {
    const [reqRows, notifRows] = await Promise.all([
      pool.query(
        `SELECT r.id, r.emergency_reason_code, r.decision, r.denial_reason_code, r.actor_channel,
                r.created_at,
                h.name AS hospital_name,
                pr.full_name AS provider_name,
                s.id AS session_id, s.status AS session_status, s.started_at, s.expires_at, s.revoked_at
         FROM emergency_access_requests r
         LEFT JOIN hospitals h ON h.id = r.hospital_id
         LEFT JOIN providers pr ON pr.id = r.provider_id
         LEFT JOIN emergency_access_sessions s ON s.request_id = r.id
         WHERE r.patient_id = $1
         ORDER BY r.created_at DESC
         LIMIT 50`,
        [req.auth.patientId]
      ),
      pool.query(
        `SELECT nd.id, nd.emergency_session_id, nd.recipient_type, nd.channel, nd.destination_masked,
                nd.message_preview, nd.status, nd.failure_reason, nd.created_at,
                h.name AS hospital_name, s.started_at AS access_started_at
         FROM notification_deliveries nd
         LEFT JOIN emergency_access_sessions s ON s.id = nd.emergency_session_id
         LEFT JOIN hospitals h ON h.id = s.hospital_id
         WHERE nd.patient_id = $1
         ORDER BY nd.created_at DESC
         LIMIT 50`,
        [req.auth.patientId]
      ),
    ]);

    const locale = req.locale || resolveRequestLocale(req);
    sendSuccess(res, {
      requests: reqRows.rows,
      notifications: notifRows.rows.map((row) => renderEmergencyDeliveryRow(row, locale)),
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 2. SWASTHYA ID PROVIDER PORTAL EMERGENCY ROUTES (:5173 -> :4000/api/emergency/*)
// ============================================================================
emergencyRouter.get('/reasons', requireAuth, requireRole('PROVIDER'), (req, res) => {
  const locale = req.locale || resolveRequestLocale(req);
  const labels = getMessages(locale).emergencyReasons;
  sendSuccess(res, {
    sessionDurationMinutes: EMERGENCY_SESSION_MINUTES,
    reasons: EMERGENCY_REASONS.map((r) => ({
      code: r.code,
      label: labels[r.code] || r.label,
    })),
  });
});

emergencyRouter.post('/lookup', requireAuth, requireRole('PROVIDER'), emergencyLimiter, async (req, res, next) => {
  try {
    const parsed = lookupBodySchema.parse(req.body);
    const actor = await resolvePortalProviderActor(req.auth);
    const locale = req.locale || resolveRequestLocale(req);
    const data = await lookupPatientForEmergency({ actor, swasthyaId: parsed.swasthyaId, locale });
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

emergencyRouter.post('/requests', requireAuth, requireRole('PROVIDER'), emergencyLimiter, async (req, res, next) => {
  try {
    const parsed = requestBodySchema.parse(req.body);
    const actor = await resolvePortalProviderActor(req.auth);
    const data = await createEmergencyAccessRequest({
      actor,
      swasthyaId: parsed.swasthyaId,
      reasonCode: parsed.reasonCode,
      justification: parsed.justification,
    });
    sendSuccess(res, data, 201);
  } catch (err) {
    next(err);
  }
});

emergencyRouter.get('/sessions', requireAuth, requireRole('PROVIDER'), async (req, res, next) => {
  try {
    const actor = await resolvePortalProviderActor(req.auth);
    const locale = req.locale || resolveRequestLocale(req);
    const data = await listEmergencySessionsForActor(actor, undefined, locale);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

emergencyRouter.get('/sessions/:sessionId/profile', requireAuth, requireRole('PROVIDER'), async (req, res, next) => {
  try {
    const actor = await resolvePortalProviderActor(req.auth);
    const locale = req.locale || resolveRequestLocale(req);
    const data = await getEmergencyProfileForSession({
      sessionId: req.params.sessionId,
      actor,
      locale,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 3. HOSPITAL A / B SERVER-TO-SERVER EMERGENCY INTEGRATION ROUTES
// Authenticated via distinct per-hospital API key (reusing linkApiKey).
// ============================================================================
async function requireHospitalEmergencyAuth(req, _res, next) {
  try {
    const hospitalCode = String(req.get('X-Hospital-Code') || '').trim().toLowerCase();
    const apiKey = String(req.get('X-Hospital-Api-Key') || '');
    const hospitalCfg = config.fhir.hospitals[hospitalCode];
    if (!hospitalCfg) {
      await recordAudit({
        actorRole: 'HOSPITAL_SYSTEM',
        sourceCode: hospitalCode || 'unknown',
        action: 'EMERGENCY_ACCESS_DENIED',
        decision: 'DENIED',
        reasonCode: 'UNAUTHORIZED_HOSPITAL',
      });
      return next(new AppError(401, 'INVALID_HOSPITAL', 'Unrecognized hospital integration client.'));
    }
    if (!hospitalCfg.linkApiKey) {
      return next(new AppError(503, 'INTEGRATION_KEY_NOT_CONFIGURED', 'Hospital integration key is not configured on central platform.'));
    }
    if (!timingSafeMatch(apiKey, hospitalCfg.linkApiKey)) {
      await recordAudit({
        actorRole: 'HOSPITAL_SYSTEM',
        sourceCode: hospitalCode,
        action: 'EMERGENCY_ACCESS_DENIED',
        decision: 'DENIED',
        reasonCode: 'INVALID_HOSPITAL_CREDENTIALS',
      });
      return next(new AppError(401, 'UNAUTHORIZED', 'Invalid hospital integration credentials.'));
    }

    const hRes = await pool.query('SELECT id, code, name, status FROM hospitals WHERE code = $1', [hospitalCode]);
    if (hRes.rowCount === 0 || hRes.rows[0].status !== 'ACTIVE') {
      await recordAudit({
        actorRole: 'HOSPITAL_SYSTEM',
        sourceCode: hospitalCode,
        action: 'EMERGENCY_ACCESS_DENIED',
        decision: 'DENIED',
        reasonCode: 'HOSPITAL_INACTIVE',
      });
      return next(new AppError(403, 'HOSPITAL_INACTIVE', 'Participating hospital is not active.'));
    }
    req.hospital = hRes.rows[0];
    next();
  } catch (err) {
    next(err);
  }
}

hospitalEmergencyIntegrationRouter.use(requireHospitalEmergencyAuth);

hospitalEmergencyIntegrationRouter.post('/lookup', emergencyLimiter, async (req, res, next) => {
  try {
    const parsed = lookupBodySchema.parse(req.body);
    const actorRaw = hospitalActorSchema.parse(req.body?.actor);
    const actor = await resolveHospitalDoctorActor({ hospital: req.hospital, actor: actorRaw });
    const data = await lookupPatientForEmergency({ actor, swasthyaId: parsed.swasthyaId });
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

hospitalEmergencyIntegrationRouter.post('/requests', emergencyLimiter, async (req, res, next) => {
  try {
    const parsed = requestBodySchema.parse(req.body);
    const actorRaw = hospitalActorSchema.parse(req.body?.actor);
    const actor = await resolveHospitalDoctorActor({ hospital: req.hospital, actor: actorRaw });
    const data = await createEmergencyAccessRequest({
      actor,
      swasthyaId: parsed.swasthyaId,
      reasonCode: parsed.reasonCode,
      justification: parsed.justification,
    });
    sendSuccess(res, data, 201);
  } catch (err) {
    next(err);
  }
});

hospitalEmergencyIntegrationRouter.post('/sessions/list', async (req, res, next) => {
  try {
    const actorRaw = hospitalActorSchema.parse(req.body?.actor);
    const actor = await resolveHospitalDoctorActor({ hospital: req.hospital, actor: actorRaw });
    const data = await listEmergencySessionsForActor(actor);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

hospitalEmergencyIntegrationRouter.post('/sessions/:sessionId/profile', async (req, res, next) => {
  try {
    const actorRaw = hospitalActorSchema.parse(req.body?.actor);
    const actor = await resolveHospitalDoctorActor({ hospital: req.hospital, actor: actorRaw });
    const data = await getEmergencyProfileForSession({
      sessionId: req.params.sessionId,
      actor,
    });
    res.setHeader('Cache-Control', 'private, no-store');
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});
