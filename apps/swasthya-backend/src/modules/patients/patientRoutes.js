import express from 'express';
import { z } from 'zod';
import { pool } from '../../db/pool.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { aggregatePatientRecords } from '../../services/recordAggregator.js';
import { getDemoOtpForPatientSession } from '../../services/otpService.js';
import { VALID_CATEGORIES, VALID_SOURCES, SOURCE_LABELS } from '../../utils/constants.js';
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
    const mapped = await pool.query(
      `SELECT h.id, h.code, h.name, h.city, h.district, h.integration_mode, h.status,
              m.external_patient_id, m.mapping_status, m.verified_at
       FROM hospitals h
       LEFT JOIN patient_hospital_mappings m
         ON m.hospital_id = h.id AND m.patient_id = $1 AND m.mapping_status = 'VERIFIED'
       ORDER BY h.code ASC`,
      [req.auth.patientId]
    );

    const sources = [
      {
        code: 'swasthya_id',
        name: SOURCE_LABELS.swasthya_id,
        city: 'Platform Vault',
        connected: true,
        localPatientId: req.auth.swasthyaId,
        integrationMode: 'PLATFORM_DB',
      },
      ...mapped.rows.map((h) => ({
        id: h.id,
        code: h.code,
        name: h.name,
        city: h.city,
        district: h.district,
        connected: Boolean(h.external_patient_id),
        localPatientId: h.external_patient_id || null,
        verifiedAt: h.verified_at || null,
        integrationMode: h.integration_mode,
        status: h.status,
      })),
    ];

    sendSuccess(res, sources);
  } catch (err) {
    next(err);
  }
});

patientRouter.get('/me/records', async (req, res, next) => {
  try {
    const rawSources = typeof req.query.source === 'string' ? req.query.source.split(',').filter(Boolean) : [];
    const rawCats = typeof req.query.category === 'string' ? req.query.category.split(',').filter(Boolean) : [];
    const sources = rawSources.length ? rawSources.filter((s) => VALID_SOURCES.includes(s)) : VALID_SOURCES;
    const categories = rawCats.length ? rawCats.filter((c) => VALID_CATEGORIES.includes(c)) : VALID_CATEGORIES;

    const aggregated = await aggregatePatientRecords({
      patientId: req.auth.patientId,
      swasthyaId: req.auth.swasthyaId,
      sources,
      categories,
      dateFrom: typeof req.query.dateFrom === 'string' ? req.query.dateFrom : null,
      dateTo: typeof req.query.dateTo === 'string' ? req.query.dateTo : null,
    });

    sendSuccess(res, aggregated);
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
    // Auto-expire QR tokens or access windows when listing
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
    const rows = await pool.query(
      `SELECT id, session_id, type, title, message, is_read, created_at
       FROM notifications
       WHERE user_id = $1
       ORDER BY created_at DESC LIMIT 50`,
      [req.auth.userId]
    );
    sendSuccess(res, rows.rows);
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
