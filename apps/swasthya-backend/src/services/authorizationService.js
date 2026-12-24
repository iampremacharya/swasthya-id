import { pool } from '../db/pool.js';
import { SESSION_STATUS } from '../utils/constants.js';
import { AppError } from '../utils/errors.js';
import { recordAudit } from './auditService.js';

function normalizeDateOnly(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

// Single authoritative backend authorization gatekeeper for BOTH Flow A & Flow B.
export async function assertProviderAuthorizedForRecords({
  sessionId,
  auth,
  requestedSourceFilter = null,
  requestedCategoryFilter = null,
  requestedDateFrom = null,
  requestedDateTo = null,
}) {
  const res = await pool.query(
    `SELECT s.*,
            p.swasthya_id,
            p.full_name AS patient_name,
            c.id AS consent_id,
            c.decision AS consent_decision,
            c.approved_sources,
            c.approved_categories,
            c.date_from AS consent_date_from,
            c.date_to AS consent_date_to,
            c.access_starts_at AS consent_starts_at,
            c.access_expires_at AS consent_expires_at,
            c.revoked_at AS consent_revoked_at,
            EXISTS (
              SELECT 1 FROM otp_verifications ov
              WHERE ov.session_id = s.id AND ov.verified_at IS NOT NULL
            ) AS otp_verified
     FROM share_sessions s
     JOIN patients p ON p.id = s.patient_id
     LEFT JOIN consents c ON c.session_id = s.id
     WHERE s.id = $1`,
    [sessionId]
  );

  if (res.rowCount === 0) {
    await recordAudit({
      actorUserId: auth.userId,
      actorRole: auth.role,
      providerId: auth.providerId,
      hospitalId: auth.hospitalId,
      action: 'RECORDS_ACCESS_DENIED',
      decision: 'DENIED',
      reasonCode: 'SESSION_NOT_FOUND',
      metadata: { requestedSessionId: sessionId },
    });
    throw new AppError(404, 'SESSION_NOT_FOUND', 'Sharing session not found.');
  }

  const row = res.rows[0];

  // 1. Provider identity & organization must match the session
  if (!row.provider_id || row.provider_id !== auth.providerId || row.hospital_id !== auth.hospitalId) {
    await recordAudit({
      actorUserId: auth.userId,
      actorRole: auth.role,
      patientId: row.patient_id,
      providerId: auth.providerId,
      hospitalId: auth.hospitalId,
      sessionId: row.id,
      action: 'RECORDS_ACCESS_DENIED',
      decision: 'DENIED',
      reasonCode: 'PROVIDER_MISMATCH',
    });
    throw new AppError(403, 'FORBIDDEN', 'This sharing session is not authorized for your provider account or organization.');
  }

  // 2. Revocation check
  if (row.status === SESSION_STATUS.REVOKED || row.consent_decision === 'REVOKED' || row.consent_revoked_at) {
    await recordAudit({
      actorUserId: auth.userId,
      actorRole: auth.role,
      patientId: row.patient_id,
      providerId: auth.providerId,
      hospitalId: auth.hospitalId,
      sessionId: row.id,
      action: 'RECORDS_ACCESS_DENIED',
      decision: 'DENIED',
      reasonCode: 'CONSENT_REVOKED',
    });
    throw new AppError(403, 'CONSENT_REVOKED', 'Patient has revoked access for this sharing session.');
  }

  // 3. Explicit rejection check
  if (row.status === SESSION_STATUS.REJECTED || row.consent_decision === 'REJECTED') {
    await recordAudit({
      actorUserId: auth.userId,
      actorRole: auth.role,
      patientId: row.patient_id,
      providerId: auth.providerId,
      hospitalId: auth.hospitalId,
      sessionId: row.id,
      action: 'RECORDS_ACCESS_DENIED',
      decision: 'DENIED',
      reasonCode: 'CONSENT_REJECTED',
    });
    throw new AppError(403, 'CONSENT_REJECTED', 'Patient rejected this sharing request.');
  }

  // 4. Must be explicitly APPROVED (OTP verified alone is NEVER enough!)
  if (row.status !== SESSION_STATUS.AUTHORIZED || row.consent_decision !== 'APPROVED' || !row.consent_id) {
    await recordAudit({
      actorUserId: auth.userId,
      actorRole: auth.role,
      patientId: row.patient_id,
      providerId: auth.providerId,
      hospitalId: auth.hospitalId,
      sessionId: row.id,
      action: 'RECORDS_ACCESS_DENIED',
      decision: 'DENIED',
      reasonCode: 'CONSENT_NOT_APPROVED',
      metadata: { sessionStatus: row.status },
    });
    throw new AppError(
      403,
      'CONSENT_REQUIRED',
      'Explicit patient OTP verification and consent approval are required before accessing records.'
    );
  }

  // 5. OTP verification check (defense in depth)
  if (!row.otp_verified) {
    await recordAudit({
      actorUserId: auth.userId,
      actorRole: auth.role,
      patientId: row.patient_id,
      providerId: auth.providerId,
      hospitalId: auth.hospitalId,
      sessionId: row.id,
      action: 'RECORDS_ACCESS_DENIED',
      decision: 'DENIED',
      reasonCode: 'OTP_NOT_VERIFIED',
    });
    throw new AppError(403, 'OTP_REQUIRED', 'OTP verification has not been completed for this session.');
  }

  // 6. Access expiry check
  const expiresAt = row.consent_expires_at || row.access_expires_at;
  if (!expiresAt || new Date(expiresAt).getTime() <= Date.now()) {
    await pool.query(
      `UPDATE share_sessions SET status = $2, updated_at = NOW() WHERE id = $1 AND status = $3`,
      [row.id, SESSION_STATUS.EXPIRED, SESSION_STATUS.AUTHORIZED]
    );
    await recordAudit({
      actorUserId: auth.userId,
      actorRole: auth.role,
      patientId: row.patient_id,
      providerId: auth.providerId,
      hospitalId: auth.hospitalId,
      sessionId: row.id,
      action: 'RECORDS_ACCESS_DENIED',
      decision: 'DENIED',
      reasonCode: 'ACCESS_EXPIRED',
    });
    throw new AppError(410, 'ACCESS_EXPIRED', 'The approved access window for this sharing session has expired.');
  }

  const approvedSources = Array.isArray(row.approved_sources) ? row.approved_sources : [];
  const approvedCategories = Array.isArray(row.approved_categories) ? row.approved_categories : [];
  const approvedDateFrom = normalizeDateOnly(row.consent_date_from);
  const approvedDateTo = normalizeDateOnly(row.consent_date_to);

  // 7. Validate optional client filters strictly lie within approved scope (never broaden!)
  let effectiveSources = approvedSources;
  if (requestedSourceFilter) {
    const requestedList = Array.isArray(requestedSourceFilter) ? requestedSourceFilter : [requestedSourceFilter];
    const unauthorized = requestedList.filter((s) => !approvedSources.includes(s));
    if (unauthorized.length > 0) {
      await recordAudit({
        actorUserId: auth.userId,
        actorRole: auth.role,
        patientId: row.patient_id,
        providerId: auth.providerId,
        hospitalId: auth.hospitalId,
        sessionId: row.id,
        action: 'RECORDS_ACCESS_DENIED',
        sourceCode: unauthorized[0],
        decision: 'DENIED',
        reasonCode: 'SOURCE_OUT_OF_SCOPE',
        metadata: { requestedSources: requestedList },
      });
      throw new AppError(403, 'SOURCE_OUT_OF_SCOPE', `Access to source '${unauthorized.join(', ')}' is not included in patient consent.`);
    }
    effectiveSources = requestedList;
  }

  let effectiveCategories = approvedCategories;
  if (requestedCategoryFilter) {
    const requestedList = Array.isArray(requestedCategoryFilter) ? requestedCategoryFilter : [requestedCategoryFilter];
    const unauthorized = requestedList.filter((c) => !approvedCategories.includes(c));
    if (unauthorized.length > 0) {
      await recordAudit({
        actorUserId: auth.userId,
        actorRole: auth.role,
        patientId: row.patient_id,
        providerId: auth.providerId,
        hospitalId: auth.hospitalId,
        sessionId: row.id,
        action: 'RECORDS_ACCESS_DENIED',
        resourceCategories: unauthorized,
        decision: 'DENIED',
        reasonCode: 'CATEGORY_OUT_OF_SCOPE',
      });
      throw new AppError(403, 'CATEGORY_OUT_OF_SCOPE', `Access to category '${unauthorized.join(', ')}' is not included in patient consent.`);
    }
    effectiveCategories = requestedList;
  }

  // Intersect optional date filters strictly inside approved range
  let effectiveDateFrom = approvedDateFrom;
  if (requestedDateFrom) {
    effectiveDateFrom = approvedDateFrom && approvedDateFrom > requestedDateFrom ? approvedDateFrom : requestedDateFrom;
  }
  let effectiveDateTo = approvedDateTo;
  if (requestedDateTo) {
    effectiveDateTo = approvedDateTo && approvedDateTo < requestedDateTo ? approvedDateTo : requestedDateTo;
  }

  return {
    session: row,
    effectiveSources,
    effectiveCategories,
    effectiveDateFrom,
    effectiveDateTo,
    approvedScope: {
      sources: approvedSources,
      categories: approvedCategories,
      dateFrom: approvedDateFrom,
      dateTo: approvedDateTo,
      accessStartsAt: row.consent_starts_at,
      accessExpiresAt: expiresAt,
    },
  };
}
