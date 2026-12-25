import { pool } from '../db/pool.js';
import {
  ALLOWED_EMERGENCY_ROLES,
  EMERGENCY_CATEGORIES,
  EMERGENCY_REASON_CODES,
  EMERGENCY_SESSION_MINUTES,
} from '../utils/constants.js';
import { generateOpaqueToken, sha256Hex } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';
import { getMessages } from '../i18n/messages.js';
import { recordAudit } from './auditService.js';
import { retrieveLiveEmergencyProfile } from './emergencyProfileService.js';
import { dispatchEmergencyNotifications } from './notificationService.js';

// Resolve and validate an authenticated hospital HMS doctor against the central provider registry.
// Never trusts role or authorization flags blindly from the request body.
export async function resolveHospitalDoctorActor({ hospital, actor }, db = pool) {
  const actorRole = String(actor?.doctorRole || '').trim().toUpperCase();
  const actorUsername = String(actor?.doctorUsername || '').trim();
  const actorExternalId = String(actor?.doctorExternalId || '').trim();
  const actorName = String(actor?.doctorName || actorUsername || 'Unknown').trim();

  const channel =
    hospital.code === 'hospital-a'
      ? 'HOSPITAL_A_HMS'
      : hospital.code === 'hospital-b'
        ? 'HOSPITAL_B_HMS'
        : 'PROVIDER_PORTAL';

  if (!actorExternalId || !actorUsername) {
    await recordAudit(
      {
        actorRole: actorRole || 'UNAUTHENTICATED',
        hospitalId: hospital.id,
        sourceCode: hospital.code,
        action: 'EMERGENCY_ACCESS_DENIED',
        decision: 'DENIED',
        reasonCode: 'UNAUTHENTICATED',
      },
      db
    );
    throw new AppError(401, 'UNAUTHENTICATED', 'Authenticated doctor identity is required for emergency access.');
  }

  if (!ALLOWED_EMERGENCY_ROLES.includes(actorRole)) {
    await recordAudit(
      {
        actorRole,
        hospitalId: hospital.id,
        sourceCode: hospital.code,
        action: 'EMERGENCY_ACCESS_DENIED',
        decision: 'DENIED',
        reasonCode: 'ROLE_NOT_ALLOWED',
        metadata: { actorChannel: channel, actorExternalId },
      },
      db
    );
    throw new AppError(403, 'ROLE_NOT_ALLOWED', `Role '${actorRole}' is not authorized to request emergency access.`);
  }

  const prRes = await db.query(
    `SELECT pr.id, pr.user_id, pr.hospital_id, pr.provider_code, pr.full_name,
            pr.clinical_role, pr.is_active, pr.emergency_access_enabled,
            h.code AS hospital_code, h.name AS hospital_name, h.status AS hospital_status
     FROM providers pr
     JOIN hospitals h ON h.id = pr.hospital_id
     WHERE pr.hospital_id = $1 AND LOWER(pr.hms_identifier) = LOWER($2)`,
    [hospital.id, actorUsername]
  );

  if (prRes.rowCount === 0) {
    await recordAudit(
      {
        actorRole,
        hospitalId: hospital.id,
        sourceCode: hospital.code,
        action: 'EMERGENCY_ACCESS_DENIED',
        decision: 'DENIED',
        reasonCode: 'DOCTOR_NOT_REGISTERED',
        metadata: { actorChannel: channel, actorExternalId },
      },
      db
    );
    throw new AppError(
      403,
      'DOCTOR_NOT_AUTHORIZED',
      'This doctor account is not authorized in the central Swasthya ID emergency-access registry for this hospital.'
    );
  }

  const pr = prRes.rows[0];
  if (pr.hospital_status !== 'ACTIVE') {
    await recordAudit(
      {
        actorUserId: pr.user_id,
        actorRole: pr.clinical_role,
        providerId: pr.id,
        hospitalId: pr.hospital_id,
        sourceCode: pr.hospital_code,
        action: 'EMERGENCY_ACCESS_DENIED',
        decision: 'DENIED',
        reasonCode: 'HOSPITAL_INACTIVE',
      },
      db
    );
    throw new AppError(403, 'HOSPITAL_INACTIVE', 'The requesting hospital is not active in the trusted registry.');
  }

  if (!pr.is_active || !pr.emergency_access_enabled || !ALLOWED_EMERGENCY_ROLES.includes(pr.clinical_role)) {
    await recordAudit(
      {
        actorUserId: pr.user_id,
        actorRole: pr.clinical_role,
        providerId: pr.id,
        hospitalId: pr.hospital_id,
        sourceCode: pr.hospital_code,
        action: 'EMERGENCY_ACCESS_DENIED',
        decision: 'DENIED',
        reasonCode: 'DOCTOR_NOT_AUTHORIZED',
      },
      db
    );
    throw new AppError(403, 'DOCTOR_NOT_AUTHORIZED', 'This doctor account is not authorized to use emergency access.');
  }

  return {
    userId: pr.user_id,
    providerId: pr.id,
    providerCode: pr.provider_code,
    providerName: pr.full_name || actorName,
    clinicalRole: pr.clinical_role,
    hospitalId: pr.hospital_id,
    hospitalCode: pr.hospital_code,
    hospitalName: pr.hospital_name,
    actorChannel: channel,
    actorExternalId: actorExternalId || pr.provider_code,
  };
}

// Resolve and validate an authenticated Swasthya ID Provider Portal doctor.
export async function resolvePortalProviderActor(auth, db = pool) {
  if (!auth || auth.role !== 'PROVIDER' || !auth.providerId) {
    throw new AppError(403, 'ROLE_NOT_ALLOWED', 'Only authenticated doctors may request emergency access.');
  }

  const prRes = await db.query(
    `SELECT pr.id, pr.user_id, pr.hospital_id, pr.provider_code, pr.full_name,
            pr.clinical_role, pr.is_active, pr.emergency_access_enabled,
            h.code AS hospital_code, h.name AS hospital_name, h.status AS hospital_status
     FROM providers pr
     JOIN hospitals h ON h.id = pr.hospital_id
     WHERE pr.id = $1`,
    [auth.providerId]
  );

  if (prRes.rowCount === 0) {
    throw new AppError(403, 'DOCTOR_NOT_AUTHORIZED', 'Provider record not found.');
  }
  const pr = prRes.rows[0];
  if (pr.hospital_status !== 'ACTIVE') {
    await recordAudit(
      {
        actorUserId: pr.user_id,
        actorRole: pr.clinical_role,
        providerId: pr.id,
        hospitalId: pr.hospital_id,
        sourceCode: pr.hospital_code,
        action: 'EMERGENCY_ACCESS_DENIED',
        decision: 'DENIED',
        reasonCode: 'HOSPITAL_INACTIVE',
      },
      db
    );
    throw new AppError(403, 'HOSPITAL_INACTIVE', 'The requesting hospital is not active in the trusted registry.');
  }
  if (!pr.is_active || !pr.emergency_access_enabled || !ALLOWED_EMERGENCY_ROLES.includes(pr.clinical_role)) {
    await recordAudit(
      {
        actorUserId: pr.user_id,
        actorRole: pr.clinical_role,
        providerId: pr.id,
        hospitalId: pr.hospital_id,
        sourceCode: pr.hospital_code,
        action: 'EMERGENCY_ACCESS_DENIED',
        decision: 'DENIED',
        reasonCode: 'DOCTOR_NOT_AUTHORIZED',
      },
      db
    );
    throw new AppError(403, 'DOCTOR_NOT_AUTHORIZED', 'Your provider account is not authorized to use emergency access.');
  }

  return {
    userId: pr.user_id,
    providerId: pr.id,
    providerCode: pr.provider_code,
    providerName: pr.full_name,
    clinicalRole: pr.clinical_role,
    hospitalId: pr.hospital_id,
    hospitalCode: pr.hospital_code,
    hospitalName: pr.hospital_name,
    actorChannel: 'PROVIDER_PORTAL',
    actorExternalId: String(pr.id),
  };
}

// Atomically marks any active emergency sessions past their server-side 30-min expiry as EXPIRED
// and records EMERGENCY_SESSION_EXPIRED in the immutable audit log ONCE per session.
export async function expireStaleEmergencySessions(db = pool) {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    const expiredRes = await client.query(
      `UPDATE emergency_access_sessions
       SET status = 'EXPIRED', expired_recorded_at = NOW(), updated_at = NOW()
       WHERE status = 'ACTIVE' AND expires_at <= NOW() AND expired_recorded_at IS NULL
       RETURNING id, request_id, patient_id, provider_id, hospital_id, actor_channel, started_at, expires_at`
    );

    for (const row of expiredRes.rows) {
      await recordAudit(
        {
          actorRole: 'SYSTEM',
          patientId: row.patient_id,
          providerId: row.provider_id,
          hospitalId: row.hospital_id,
          emergencyRequestId: row.request_id,
          emergencySessionId: row.id,
          action: 'EMERGENCY_SESSION_EXPIRED',
          decision: 'INFO',
          reasonCode: 'SESSION_TTL_ELAPSED',
          metadata: {
            accessStartedAt: new Date(row.started_at).toISOString(),
            accessExpiresAt: new Date(row.expires_at).toISOString(),
            durationMinutes: EMERGENCY_SESSION_MINUTES,
            actorChannel: row.actor_channel,
          },
        },
        client
      );
    }

    await client.query('COMMIT');
    return expiredRes.rowCount;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// Minimal patient identification step BEFORE emergency justification submission.
// NEVER reveals emergency-access preference or ANY clinical/medical data!
export async function lookupPatientForEmergency({ actor, swasthyaId, locale = 'en' }, db = pool) {
  const normalizedId = String(swasthyaId || '').trim().toUpperCase();
  if (!/^SW-\d{4,8}$/.test(normalizedId)) {
    throw new AppError(400, 'INVALID_SWASTHYA_ID', 'Enter a valid Swasthya ID (for example: SW-10001).');
  }

  const pRes = await db.query(
    `SELECT id, swasthya_id, full_name, date_of_birth, gender
     FROM patients WHERE swasthya_id = $1`,
    [normalizedId]
  );

  if (pRes.rowCount === 0) {
    await recordAudit(
      {
        actorUserId: actor.userId,
        actorRole: actor.clinicalRole,
        providerId: actor.providerId,
        hospitalId: actor.hospitalId,
        sourceCode: actor.hospitalCode,
        action: 'EMERGENCY_LOOKUP',
        decision: 'DENIED',
        reasonCode: 'PATIENT_NOT_FOUND',
        metadata: { actorChannel: actor.actorChannel },
      },
      db
    );
    throw new AppError(404, 'PATIENT_NOT_FOUND', 'No matching Swasthya ID record could be verified.');
  }

  const patient = pRes.rows[0];
  const mapRes = await db.query(
    `SELECT h.code, h.name, m.mapping_status
     FROM hospitals h
     LEFT JOIN patient_hospital_mappings m
       ON m.hospital_id = h.id AND m.patient_id = $1 AND m.mapping_status = 'VERIFIED'
     WHERE h.status = 'ACTIVE'
     ORDER BY h.code ASC`,
    [patient.id]
  );

  const mappedHospitals = mapRes.rows.filter((m) => m.mapping_status === 'VERIFIED');
  const mappedToRequestingHospital = mappedHospitals.some((m) => m.code === actor.hospitalCode);

  await recordAudit(
    {
      actorUserId: actor.userId,
      actorRole: actor.clinicalRole,
      patientId: patient.id,
      providerId: actor.providerId,
      hospitalId: actor.hospitalId,
      sourceCode: actor.hospitalCode,
      action: 'EMERGENCY_LOOKUP',
      decision: 'ALLOWED',
      metadata: {
        swasthyaId: patient.swasthya_id,
        actorChannel: actor.actorChannel,
        mappedToRequestingHospital,
      },
    },
    db
  );

  const birthYear = patient.date_of_birth ? new Date(patient.date_of_birth).getUTCFullYear() : null;

  return {
    swasthyaId: patient.swasthya_id,
    displayName: patient.full_name,
    birthYear,
    gender: patient.gender,
    mappedToRequestingHospital,
    mappedHospitalCount: mappedHospitals.length,
    notice: getMessages(locale).emergencyProfile.lookupNotice,
  };
}

// Core Emergency Access Request engine.
// Enforces ALL 7 agreed checks with ZERO doctor, contact, or admin override!
export async function createEmergencyAccessRequest(
  { actor, swasthyaId, reasonCode, justification, smsAdapter = undefined },
  db = pool
) {
  const normalizedId = String(swasthyaId || '').trim().toUpperCase();
  const cleanReason = String(reasonCode || '').trim().toUpperCase();
  const cleanJustification = String(justification || '').trim();

  if (!/^SW-\d{4,8}$/.test(normalizedId)) {
    throw new AppError(400, 'INVALID_SWASTHYA_ID', 'Enter a valid Swasthya ID (for example: SW-10001).');
  }
  if (!EMERGENCY_REASON_CODES.includes(cleanReason)) {
    throw new AppError(400, 'INVALID_REASON', 'Select a valid emergency reason.');
  }
  if (cleanJustification.length < 10 || cleanJustification.length > 500) {
    await recordAudit(
      {
        actorUserId: actor.userId,
        actorRole: actor.clinicalRole,
        providerId: actor.providerId,
        hospitalId: actor.hospitalId,
        sourceCode: actor.hospitalCode,
        action: 'EMERGENCY_ACCESS_DENIED',
        decision: 'DENIED',
        reasonCode: 'MISSING_JUSTIFICATION',
        metadata: { actorChannel: actor.actorChannel, emergencyReason: cleanReason },
      },
      db
    );
    throw new AppError(400, 'MISSING_JUSTIFICATION', 'Provide a legitimate emergency justification (10–500 characters).');
  }

  const client = await db.connect();
  let committed = null;
  try {
    await client.query('BEGIN');

    const pRes = await client.query(
      `SELECT id, user_id, swasthya_id, phone, full_name,
              emergency_access_enabled, emergency_contact_name,
              emergency_contact_phone, emergency_contact_notify_enabled
       FROM patients
       WHERE swasthya_id = $1`,
      [normalizedId]
    );

    if (pRes.rowCount === 0) {
      const reqIns = await client.query(
        `INSERT INTO emergency_access_requests (
          patient_id, requested_swasthya_id, provider_id, hospital_id,
          actor_channel, actor_external_id, actor_name, actor_role,
          emergency_reason_code, justification, decision, denial_reason_code
        ) VALUES (NULL,$1,$2,$3,$4,$5,$6,$7,$8,$9,'DENIED','PATIENT_NOT_FOUND')
        RETURNING id, created_at`,
        [
          normalizedId,
          actor.providerId,
          actor.hospitalId,
          actor.actorChannel,
          actor.actorExternalId,
          actor.providerName,
          actor.clinicalRole,
          cleanReason,
          cleanJustification,
        ]
      );
      await recordAudit(
        {
          actorUserId: actor.userId,
          actorRole: actor.clinicalRole,
          providerId: actor.providerId,
          hospitalId: actor.hospitalId,
          sourceCode: actor.hospitalCode,
          emergencyRequestId: reqIns.rows[0].id,
          action: 'EMERGENCY_ACCESS_DENIED',
          decision: 'DENIED',
          reasonCode: 'PATIENT_NOT_FOUND',
          metadata: {
            emergencyReason: cleanReason,
            actorChannel: actor.actorChannel,
            requestTimestamp: new Date(reqIns.rows[0].created_at).toISOString(),
          },
        },
        client
      );
      await client.query('COMMIT');
      throw new AppError(404, 'PATIENT_NOT_FOUND', 'Emergency access denied: matching Swasthya ID was not found.');
    }

    const patient = pRes.rows[0];

    // STRICT POLICY: If patient has DISABLED emergency access -> ALWAYS DENY.
    // NO doctor override, NO emergency-contact OTP override, NO admin bypass, NO break-glass.
    if (!patient.emergency_access_enabled) {
      const reqIns = await client.query(
        `INSERT INTO emergency_access_requests (
          patient_id, requested_swasthya_id, provider_id, hospital_id,
          actor_channel, actor_external_id, actor_name, actor_role,
          emergency_reason_code, justification, decision, denial_reason_code
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'DENIED','EMERGENCY_ACCESS_DISABLED')
        RETURNING id, created_at`,
        [
          patient.id,
          patient.swasthya_id,
          actor.providerId,
          actor.hospitalId,
          actor.actorChannel,
          actor.actorExternalId,
          actor.providerName,
          actor.clinicalRole,
          cleanReason,
          cleanJustification,
        ]
      );
      await recordAudit(
        {
          actorUserId: actor.userId,
          actorRole: actor.clinicalRole,
          patientId: patient.id,
          providerId: actor.providerId,
          hospitalId: actor.hospitalId,
          sourceCode: actor.hospitalCode,
          emergencyRequestId: reqIns.rows[0].id,
          action: 'EMERGENCY_ACCESS_DENIED',
          decision: 'DENIED',
          reasonCode: 'EMERGENCY_ACCESS_DISABLED',
          metadata: {
            swasthyaId: patient.swasthya_id,
            emergencyReason: cleanReason,
            actorChannel: actor.actorChannel,
            requestTimestamp: new Date(reqIns.rows[0].created_at).toISOString(),
          },
        },
        client
      );
      await client.query('COMMIT');
      throw new AppError(
        403,
        'EMERGENCY_ACCESS_DISABLED',
        'Emergency access denied. This patient has disabled Emergency Access in Swasthya ID. No doctor, contact, or administrative override is permitted.'
      );
    }

    // All 7 checks passed — create request + exact 30-minute server-side session!
    const reqIns = await client.query(
      `INSERT INTO emergency_access_requests (
        patient_id, requested_swasthya_id, provider_id, hospital_id,
        actor_channel, actor_external_id, actor_name, actor_role,
        emergency_reason_code, justification, decision
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'GRANTED')
      RETURNING id, created_at`,
      [
        patient.id,
        patient.swasthya_id,
        actor.providerId,
        actor.hospitalId,
        actor.actorChannel,
        actor.actorExternalId,
        actor.providerName,
        actor.clinicalRole,
        cleanReason,
        cleanJustification,
      ]
    );
    const requestRow = reqIns.rows[0];
    const tokenHash = sha256Hex(generateOpaqueToken(32));

    const sessIns = await client.query(
      `INSERT INTO emergency_access_sessions (
        request_id, patient_id, provider_id, hospital_id,
        actor_channel, actor_external_id, session_token_hash,
        status, started_at, expires_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,'ACTIVE',NOW(),NOW() + INTERVAL '30 minutes')
      RETURNING id, status, started_at, expires_at, NOW() AS server_time`,
      [
        requestRow.id,
        patient.id,
        actor.providerId,
        actor.hospitalId,
        actor.actorChannel,
        actor.actorExternalId,
        tokenHash,
      ]
    );
    const sessionRow = sessIns.rows[0];

    await recordAudit(
      {
        actorUserId: actor.userId,
        actorRole: actor.clinicalRole,
        patientId: patient.id,
        providerId: actor.providerId,
        hospitalId: actor.hospitalId,
        sourceCode: actor.hospitalCode,
        emergencyRequestId: requestRow.id,
        emergencySessionId: sessionRow.id,
        resourceCategories: EMERGENCY_CATEGORIES,
        action: 'EMERGENCY_ACCESS_GRANTED',
        decision: 'ALLOWED',
        metadata: {
          swasthyaId: patient.swasthya_id,
          emergencyReason: cleanReason,
          actorChannel: actor.actorChannel,
          requestTimestamp: new Date(requestRow.created_at).toISOString(),
          accessStartedAt: new Date(sessionRow.started_at).toISOString(),
          accessExpiresAt: new Date(sessionRow.expires_at).toISOString(),
          durationMinutes: EMERGENCY_SESSION_MINUTES,
        },
      },
      client
    );

    await client.query('COMMIT');
    committed = { patient, requestRow, sessionRow };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  // Dispatch non-blocking notifications AFTER commit.
  // Any notification provider outage NEVER undoes valid emergency authorization.
  let notificationSummary = [];
  try {
    notificationSummary = await dispatchEmergencyNotifications(
      {
        patient: committed.patient,
        hospitalName: actor.hospitalName,
        accessStartedAt: committed.sessionRow.started_at,
        emergencyRequestId: committed.requestRow.id,
        emergencySessionId: committed.sessionRow.id,
        providerId: actor.providerId,
        hospitalId: actor.hospitalId,
        ...(smsAdapter ? { smsAdapter } : {}),
      },
      db
    );
  } catch (_err) {
    notificationSummary = [{ status: 'FAILED' }];
  }

  const expiresMs = new Date(committed.sessionRow.expires_at).getTime();
  const serverMs = new Date(committed.sessionRow.server_time).getTime();

  return {
    requestId: committed.requestRow.id,
    sessionId: committed.sessionRow.id,
    decision: 'GRANTED',
    status: committed.sessionRow.status,
    patient: {
      swasthyaId: committed.patient.swasthya_id,
      displayName: committed.patient.full_name,
    },
    emergencyReason: cleanReason,
    startedAt: committed.sessionRow.started_at,
    expiresAt: committed.sessionRow.expires_at,
    serverTime: committed.sessionRow.server_time,
    durationMinutes: EMERGENCY_SESSION_MINUTES,
    remainingSeconds: Math.max(0, Math.floor((expiresMs - serverMs) / 1000)),
    notificationStatus: notificationSummary.map((n) => ({
      recipientType: n.recipientType,
      channel: n.channel,
      status: n.status,
    })),
  };
}

// List ONLY this doctor's own emergency sessions (no cross-doctor session leakage!).
export async function listEmergencySessionsForActor(actor, db = pool, locale = 'en') {
  await expireStaleEmergencySessions(db);
  const msg = getMessages(locale);
  const res = await db.query(
    `SELECT s.id, s.request_id, s.status, s.started_at, s.expires_at, s.revoked_at, s.actor_channel,
            r.emergency_reason_code, r.created_at AS requested_at,
            p.swasthya_id, p.full_name AS patient_name,
            NOW() AS server_time
     FROM emergency_access_sessions s
     JOIN emergency_access_requests r ON r.id = s.request_id
     JOIN patients p ON p.id = s.patient_id
     WHERE s.provider_id = $1 AND s.hospital_id = $2
     ORDER BY s.started_at DESC
     LIMIT 30`,
    [actor.providerId, actor.hospitalId]
  );

  return {
    serverTime: res.rows[0]?.server_time || new Date().toISOString(),
    sessions: res.rows.map((row) => {
      const expiresMs = new Date(row.expires_at).getTime();
      const serverMs = new Date(row.server_time).getTime();
      const remainingSeconds = row.status === 'ACTIVE' ? Math.max(0, Math.floor((expiresMs - serverMs) / 1000)) : 0;
      return {
        sessionId: row.id,
        requestId: row.request_id,
        status: row.status,
        emergencyReason: row.emergency_reason_code,
        actorChannel: row.actor_channel,
        startedAt: row.started_at,
        expiresAt: row.expires_at,
        revokedAt: row.revoked_at,
        remainingSeconds,
        patient: {
          swasthyaId: row.swasthya_id,
          displayName: row.status === 'ACTIVE' ? row.patient_name : msg.maskedPatientName(row.swasthya_id),
        },
      };
    }),
  };
}

// Retrieve the live restricted 5-category emergency profile for an ACTIVE session owned strictly by this doctor.
export async function getEmergencyProfileForSession(
  { sessionId, actor, fetcher = undefined, locale = 'en' },
  db = pool
) {
  await expireStaleEmergencySessions(db);

  const res = await db.query(
    `SELECT s.*,
            r.emergency_reason_code, r.justification, r.created_at AS requested_at,
            p.id AS pat_id, p.swasthya_id, p.full_name AS patient_name, p.date_of_birth,
            p.gender, p.blood_group, p.emergency_access_enabled, p.updated_at AS patient_updated_at,
            p.emergency_contact_name, p.emergency_contact_relationship,
            p.emergency_contact_phone, p.emergency_contact_notify_enabled,
            NOW() AS server_time
     FROM emergency_access_sessions s
     JOIN emergency_access_requests r ON r.id = s.request_id
     JOIN patients p ON p.id = s.patient_id
     WHERE s.id = $1`,
    [sessionId]
  );

  if (res.rowCount === 0) {
    await recordAudit(
      {
        actorUserId: actor.userId,
        actorRole: actor.clinicalRole,
        providerId: actor.providerId,
        hospitalId: actor.hospitalId,
        sourceCode: actor.hospitalCode,
        action: 'EMERGENCY_ACCESS_DENIED',
        decision: 'DENIED',
        reasonCode: 'SESSION_NOT_FOUND',
      },
      db
    );
    throw new AppError(404, 'SESSION_NOT_FOUND', 'Emergency access session not found.');
  }

  const row = res.rows[0];

  // Strict per-doctor & per-hospital isolation: another doctor can NEVER inherit a session!
  if (row.provider_id !== actor.providerId || row.hospital_id !== actor.hospitalId) {
    await recordAudit(
      {
        actorUserId: actor.userId,
        actorRole: actor.clinicalRole,
        patientId: row.patient_id,
        providerId: actor.providerId,
        hospitalId: actor.hospitalId,
        sourceCode: actor.hospitalCode,
        emergencyRequestId: row.request_id,
        emergencySessionId: row.id,
        action: 'EMERGENCY_ACCESS_DENIED',
        decision: 'DENIED',
        reasonCode: 'SESSION_OWNER_MISMATCH',
      },
      db
    );
    throw new AppError(
      403,
      'SESSION_OWNER_MISMATCH',
      'Emergency sessions are strictly individual. Authenticate and submit your own emergency request.'
    );
  }

  if (row.status === 'REVOKED') {
    await recordAudit(
      {
        actorUserId: actor.userId,
        actorRole: actor.clinicalRole,
        patientId: row.patient_id,
        providerId: actor.providerId,
        hospitalId: actor.hospitalId,
        sourceCode: actor.hospitalCode,
        emergencyRequestId: row.request_id,
        emergencySessionId: row.id,
        action: 'EMERGENCY_ACCESS_DENIED',
        decision: 'DENIED',
        reasonCode: 'SESSION_REVOKED',
      },
      db
    );
    throw new AppError(403, 'SESSION_REVOKED', 'This emergency access session has been revoked.');
  }

  const expiresMs = new Date(row.expires_at).getTime();
  const serverMs = new Date(row.server_time).getTime();
  if (row.status === 'EXPIRED' || expiresMs <= serverMs) {
    await expireStaleEmergencySessions(db);
    await recordAudit(
      {
        actorUserId: actor.userId,
        actorRole: actor.clinicalRole,
        patientId: row.patient_id,
        providerId: actor.providerId,
        hospitalId: actor.hospitalId,
        sourceCode: actor.hospitalCode,
        emergencyRequestId: row.request_id,
        emergencySessionId: row.id,
        action: 'EMERGENCY_ACCESS_DENIED',
        decision: 'DENIED',
        reasonCode: 'SESSION_EXPIRED',
      },
      db
    );
    throw new AppError(
      410,
      'SESSION_EXPIRED',
      'This 30-minute emergency access session has expired. Start a new authenticated emergency request to continue.'
    );
  }

  // Re-check patient preference live so disabling emergency access immediately stops active sessions!
  if (!row.emergency_access_enabled) {
    await db.query(
      `UPDATE emergency_access_sessions
       SET status = 'REVOKED', revoked_at = NOW(), revoked_reason = 'PATIENT_DISABLED_PREFERENCE', updated_at = NOW()
       WHERE id = $1 AND status = 'ACTIVE'`,
      [row.id]
    );
    await recordAudit(
      {
        actorUserId: actor.userId,
        actorRole: actor.clinicalRole,
        patientId: row.patient_id,
        providerId: actor.providerId,
        hospitalId: actor.hospitalId,
        sourceCode: actor.hospitalCode,
        emergencyRequestId: row.request_id,
        emergencySessionId: row.id,
        action: 'EMERGENCY_SESSION_REVOKED',
        decision: 'INFO',
        reasonCode: 'PATIENT_DISABLED_PREFERENCE',
      },
      db
    );
    throw new AppError(
      403,
      'EMERGENCY_ACCESS_DISABLED',
      'Emergency access was disabled by the patient. This session has been revoked and no medical information is available.'
    );
  }

  const profile = await retrieveLiveEmergencyProfile({
    patient: {
      id: row.pat_id,
      swasthya_id: row.swasthya_id,
      blood_group: row.blood_group,
      updated_at: row.patient_updated_at,
    },
    db,
    correlationId: `emg-${row.id}`,
    locale,
    ...(fetcher ? { fetcher } : {}),
  });

  const sourceHospitals = profile.hospitalsStatus
    .filter((h) => h.mapped)
    .map((h) => ({ code: h.hospitalCode, status: h.status }));

  await recordAudit(
    {
      actorUserId: actor.userId,
      actorRole: actor.clinicalRole,
      patientId: row.patient_id,
      providerId: actor.providerId,
      hospitalId: actor.hospitalId,
      sourceCode: actor.hospitalCode,
      emergencyRequestId: row.request_id,
      emergencySessionId: row.id,
      resourceCategories: EMERGENCY_CATEGORIES,
      action: 'EMERGENCY_PROFILE_ACCESSED',
      decision: profile.partialAvailability ? 'PARTIAL' : 'ALLOWED',
      metadata: {
        swasthyaId: row.swasthya_id,
        emergencyReason: row.emergency_reason_code,
        actorChannel: actor.actorChannel,
        accessStartedAt: new Date(row.started_at).toISOString(),
        accessExpiresAt: new Date(row.expires_at).toISOString(),
        sourceHospitals,
        partialAvailability: profile.partialAvailability,
        conflictCategories: profile.conflictCategories,
      },
    },
    db
  );

  // Expose saved structured emergency contact ONLY to authorized central Provider Portal sessions.
  // Never infer from legacy patients.emergency_contact text and never expose to Hospital A/B HMS interfaces.
  const structuredContact = formatPatientEmergencyContact(row);
  const emergencyContact =
    actor.actorChannel === 'PROVIDER_PORTAL' && structuredContact.hasContact
      ? {
          name: structuredContact.name,
          relationship: structuredContact.relationship || null,
          phone: structuredContact.phone,
          notifyEnabled: structuredContact.notifyEnabled,
        }
      : null;

  return {
    session: {
      sessionId: row.id,
      requestId: row.request_id,
      status: 'ACTIVE',
      emergencyReason: row.emergency_reason_code,
      startedAt: row.started_at,
      expiresAt: row.expires_at,
      serverTime: row.server_time,
      durationMinutes: EMERGENCY_SESSION_MINUTES,
      remainingSeconds: Math.max(0, Math.floor((expiresMs - serverMs) / 1000)),
      requestingHospital: { code: actor.hospitalCode, name: actor.hospitalName },
      requestingDoctor: { code: actor.providerCode, name: actor.providerName, role: actor.clinicalRole },
    },
    patient: {
      swasthyaId: row.swasthya_id,
      displayName: row.patient_name,
      birthYear: row.date_of_birth ? new Date(row.date_of_birth).getUTCFullYear() : null,
      gender: row.gender,
    },
    emergencyContact,
    profile,
  };
}

export function normalizeEmergencyContactInput(input) {
  const name = String(input?.name ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  const relationship = String(input?.relationship ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  const phone = String(input?.phone ?? '')
    .trim()
    .replace(/\s+/g, ' ');
  const notifyEnabled = Boolean(input?.notifyEnabled);

  if (!name) {
    throw new AppError(400, 'CONTACT_NAME_REQUIRED', 'Enter the emergency contact name.');
  }
  if (name.length < 2 || name.length > 120) {
    throw new AppError(400, 'INVALID_CONTACT_NAME', 'Emergency contact name must be between 2 and 120 characters.');
  }
  if (relationship.length > 60) {
    throw new AppError(400, 'INVALID_RELATIONSHIP', 'Relationship must be 60 characters or fewer.');
  }
  if (!phone) {
    throw new AppError(400, 'CONTACT_PHONE_REQUIRED', 'Enter a phone number for the emergency contact.');
  }
  const digits = phone.replace(/\D/g, '');
  if (!/^[+\d][\d\s()-]{6,31}$/.test(phone) || digits.length < 7 || digits.length > 15) {
    throw new AppError(400, 'INVALID_PHONE', 'Enter a valid phone number (7 to 15 digits).');
  }

  return {
    name,
    relationship: relationship || null,
    phone,
    notifyEnabled,
  };
}

export function formatPatientEmergencyContact(row, { includeLegacyNote = false } = {}) {
  const name = String(row?.emergency_contact_name || '').trim();
  const relationship = String(row?.emergency_contact_relationship || '').trim();
  const phone = String(row?.emergency_contact_phone || '').trim();
  const hasContact = Boolean(name && phone);

  const payload = {
    hasContact,
    name: hasContact ? name : '',
    relationship: hasContact ? relationship : '',
    phone: hasContact ? phone : '',
    notifyEnabled: hasContact ? Boolean(row?.emergency_contact_notify_enabled) : false,
    updatedAt: row?.emergency_contact_updated_at || null,
  };

  if (includeLegacyNote) {
    // Legacy patients.emergency_contact text is informational only and never treated as a structured contact.
    payload.legacyTextNote = !hasContact ? String(row?.emergency_contact || '').trim() : '';
  }

  return payload;
}

export async function savePatientEmergencyContact({ userId, role, patientId, input }, db = pool) {
  const normalized = normalizeEmergencyContactInput(input);

  const upd = await db.query(
    `UPDATE patients
     SET emergency_contact_name = $2,
         emergency_contact_relationship = $3,
         emergency_contact_phone = $4,
         emergency_contact_notify_enabled = $5,
         emergency_contact_updated_at = NOW(),
         updated_at = NOW()
     WHERE id = $1
     RETURNING emergency_contact_name, emergency_contact_relationship, emergency_contact_phone,
               emergency_contact_notify_enabled, emergency_contact_updated_at`,
    [patientId, normalized.name, normalized.relationship, normalized.phone, normalized.notifyEnabled]
  );

  await recordAudit(
    {
      actorUserId: userId,
      actorRole: role,
      patientId,
      action: 'EMERGENCY_CONTACT_UPDATED',
      decision: 'INFO',
      metadata: {
        hasContactConfigured: true,
        notifyEnabled: normalized.notifyEnabled,
      },
    },
    db
  );

  return formatPatientEmergencyContact(upd.rows[0]);
}

export async function removePatientEmergencyContact({ userId, role, patientId }, db = pool) {
  const upd = await db.query(
    `UPDATE patients
     SET emergency_contact_name = NULL,
         emergency_contact_relationship = NULL,
         emergency_contact_phone = NULL,
         emergency_contact_notify_enabled = FALSE,
         emergency_contact_updated_at = NOW(),
         updated_at = NOW()
     WHERE id = $1
     RETURNING emergency_contact_name, emergency_contact_relationship, emergency_contact_phone,
               emergency_contact_notify_enabled, emergency_contact_updated_at`,
    [patientId]
  );

  await recordAudit(
    {
      actorUserId: userId,
      actorRole: role,
      patientId,
      action: 'EMERGENCY_CONTACT_REMOVED',
      decision: 'INFO',
      metadata: {
        hasContactConfigured: false,
      },
    },
    db
  );

  return formatPatientEmergencyContact(upd.rows[0]);
}
