import express from 'express';
import { pool } from '../../db/pool.js';
import { requireAuth } from '../../middleware/auth.js';
import { sendSuccess } from '../../utils/errors.js';

export const auditRouter = express.Router();

auditRouter.use(requireAuth);

auditRouter.get('/', async (req, res, next) => {
  try {
    if (req.auth.role === 'PATIENT') {
      const rows = await pool.query(
        `SELECT a.id, a.actor_role, a.session_id, a.action, a.source_code, a.resource_categories,
                a.decision, a.reason_code, a.metadata, a.created_at,
                pr.full_name AS provider_name, h.name AS hospital_name
         FROM audit_logs a
         LEFT JOIN providers pr ON pr.id = a.provider_id
         LEFT JOIN hospitals h ON h.id = a.hospital_id
         WHERE a.patient_id = $1
         ORDER BY a.created_at DESC LIMIT 120`,
        [req.auth.patientId]
      );
      return sendSuccess(res, rows.rows);
    }

    if (req.auth.role === 'PROVIDER') {
      const rows = await pool.query(
        `SELECT a.id, a.actor_role, a.session_id, a.action, a.source_code, a.resource_categories,
                a.decision, a.reason_code, a.metadata, a.created_at,
                p.swasthya_id
         FROM audit_logs a
         LEFT JOIN patients p ON p.id = a.patient_id
         WHERE a.provider_id = $1
         ORDER BY a.created_at DESC LIMIT 120`,
        [req.auth.providerId]
      );
      return sendSuccess(res, rows.rows);
    }

    const rows = await pool.query(
      `SELECT id, actor_role, session_id, action, source_code, resource_categories, decision, reason_code, metadata, created_at
       FROM audit_logs ORDER BY created_at DESC LIMIT 200`
    );
    sendSuccess(res, rows.rows);
  } catch (err) {
    next(err);
  }
});
