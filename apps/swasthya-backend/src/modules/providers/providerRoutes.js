import express from 'express';
import { pool } from '../../db/pool.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { lookupLimiter } from '../../middleware/rateLimiters.js';
import { recordAudit } from '../../services/auditService.js';
import { getMessages } from '../../i18n/messages.js';
import { SOURCE_LABELS } from '../../utils/constants.js';
import { AppError, sendSuccess } from '../../utils/errors.js';
import { resolveRequestLocale } from '../../utils/i18n.js';

export const providerRouter = express.Router();

providerRouter.use(requireAuth, requireRole('PROVIDER'));

providerRouter.get('/me', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT pr.id, pr.provider_code, pr.full_name, pr.specialty, pr.license_number,
              h.id AS hospital_id, h.code AS hospital_code, h.name AS hospital_name, h.city AS hospital_city
       FROM providers pr
       JOIN hospitals h ON h.id = pr.hospital_id
       WHERE pr.id = $1`,
      [req.auth.providerId]
    );
    const r = result.rows[0];
    sendSuccess(res, {
      id: r.id,
      providerCode: r.provider_code,
      fullName: r.full_name,
      specialty: r.specialty,
      licenseNumber: r.license_number,
      email: req.auth.email,
      hospital: {
        id: r.hospital_id,
        code: r.hospital_code,
        name: r.hospital_name,
        city: r.hospital_city,
      },
    });
  } catch (err) {
    next(err);
  }
});

providerRouter.get('/hospitals', async (req, res, next) => {
  try {
    const locale = req.locale || resolveRequestLocale(req);
    const msg = getMessages(locale);
    const result = await pool.query(
      `SELECT id, code, name, city, district, integration_mode, status
       FROM hospitals WHERE status = 'ACTIVE' ORDER BY code ASC`
    );
    sendSuccess(res, [
      { code: 'swasthya_id', name: msg.sourceLabels.swasthya_id || SOURCE_LABELS.swasthya_id, city: msg.platformVaultCity, integrationMode: 'PLATFORM_DB', status: 'ACTIVE' },
      ...result.rows,
    ]);
  } catch (err) {
    next(err);
  }
});

// Patient lookup by Swasthya ID ONLY (never by name alone, never returns clinical records!)
providerRouter.get('/patients/:swasthyaId', lookupLimiter, async (req, res, next) => {
  try {
    const swasthyaId = String(req.params.swasthyaId || '').trim().toUpperCase();
    if (!/^SW-\d{4,8}$/.test(swasthyaId)) {
      throw new AppError(400, 'INVALID_SWASTHYA_ID', 'Enter a valid Swasthya ID (for example: SW-10001).');
    }

    const patientRes = await pool.query(
      `SELECT id, swasthya_id, full_name, date_of_birth, gender
       FROM patients WHERE swasthya_id = $1`,
      [swasthyaId]
    );

    if (patientRes.rowCount === 0) {
      await recordAudit({
        actorUserId: req.auth.userId,
        actorRole: req.auth.role,
        providerId: req.auth.providerId,
        hospitalId: req.auth.hospitalId,
        action: 'PATIENT_LOOKUP',
        decision: 'DENIED',
        reasonCode: 'PATIENT_NOT_FOUND',
        metadata: { searchedId: swasthyaId },
      });
      throw new AppError(404, 'PATIENT_NOT_FOUND', `No patient found for Swasthya ID ${swasthyaId}.`);
    }

    const patient = patientRes.rows[0];
    const mappingsRes = await pool.query(
      `SELECT h.code, h.name, h.city, m.mapping_status
       FROM hospitals h
       LEFT JOIN patient_hospital_mappings m
         ON m.hospital_id = h.id AND m.patient_id = $1 AND m.mapping_status = 'VERIFIED'
       WHERE h.status = 'ACTIVE'
       ORDER BY h.code ASC`,
      [patient.id]
    );

    await recordAudit({
      actorUserId: req.auth.userId,
      actorRole: req.auth.role,
      patientId: patient.id,
      providerId: req.auth.providerId,
      hospitalId: req.auth.hospitalId,
      action: 'PATIENT_LOOKUP',
      decision: 'ALLOWED',
      metadata: { swasthyaId: patient.swasthya_id },
    });

    const dobYear = patient.date_of_birth
      ? new Date(patient.date_of_birth).getUTCFullYear()
      : null;

    const locale = req.locale || resolveRequestLocale(req);
    const msg = getMessages(locale);
    sendSuccess(res, {
      swasthyaId: patient.swasthya_id,
      displayName: patient.full_name,
      birthYear: dobYear,
      gender: patient.gender,
      availableSources: [
        {
          code: 'swasthya_id',
          name: msg.sourceLabels.swasthya_id || SOURCE_LABELS.swasthya_id,
          mapped: true,
        },
        ...mappingsRes.rows.map((h) => ({
          code: h.code,
          name: h.name,
          city: h.city,
          mapped: Boolean(h.mapping_status === 'VERIFIED'),
        })),
      ],
      notice: msg.providerLookupNotice,
    });
  } catch (err) {
    next(err);
  }
});

providerRouter.get('/sessions', async (req, res, next) => {
  try {
    const locale = req.locale || resolveRequestLocale(req);
    const msg = getMessages(locale);
    await pool.query(
      `UPDATE share_sessions SET status = 'EXPIRED', updated_at = NOW()
       WHERE provider_id = $1 AND status = 'AUTHORIZED' AND access_expires_at <= NOW()`,
      [req.auth.providerId]
    );

    const rows = await pool.query(
      `SELECT s.id, s.initiation_type, s.status, s.requested_sources, s.requested_categories,
              s.date_from, s.date_to, s.requested_duration_minutes, s.purpose,
              s.access_starts_at, s.access_expires_at, s.created_at, s.updated_at,
              p.swasthya_id, p.full_name AS patient_name,
              c.decision AS consent_decision, c.approved_sources, c.approved_categories,
              c.decided_at, c.revoked_at
       FROM share_sessions s
       JOIN patients p ON p.id = s.patient_id
       LEFT JOIN consents c ON c.session_id = s.id
       WHERE s.provider_id = $1 AND s.hospital_id = $2
       ORDER BY s.created_at DESC
       LIMIT 100`,
      [req.auth.providerId, req.auth.hospitalId]
    );

    sendSuccess(
      res,
      rows.rows.map((r) => ({
        id: r.id,
        initiationType: r.initiation_type,
        status: r.status,
        patient: {
          swasthyaId: r.swasthya_id,
          displayName: r.status === 'AUTHORIZED' ? r.patient_name : msg.maskedPatientName(r.swasthya_id),
        },
        requestedSources: r.requested_sources,
        requestedCategories: r.requested_categories,
        dateFrom: r.date_from,
        dateTo: r.date_to,
        requestedDurationMinutes: r.requested_duration_minutes,
        purpose: r.purpose,
        accessStartsAt: r.access_starts_at,
        accessExpiresAt: r.access_expires_at,
        createdAt: r.created_at,
        consent: r.consent_decision
          ? {
              decision: r.consent_decision,
              approvedSources: r.approved_sources,
              approvedCategories: r.approved_categories,
              decidedAt: r.decided_at,
              revokedAt: r.revoked_at,
            }
          : null,
      }))
    );
  } catch (err) {
    next(err);
  }
});

providerRouter.get('/access-history', async (req, res, next) => {
  try {
    const rows = await pool.query(
      `SELECT a.id, a.session_id, a.action, a.source_code, a.resource_categories,
              a.decision, a.reason_code, a.metadata, a.created_at,
              p.swasthya_id
       FROM audit_logs a
       LEFT JOIN patients p ON p.id = a.patient_id
       WHERE a.provider_id = $1
       ORDER BY a.created_at DESC
       LIMIT 120`,
      [req.auth.providerId]
    );
    sendSuccess(res, rows.rows);
  } catch (err) {
    next(err);
  }
});
