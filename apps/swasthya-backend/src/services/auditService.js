import { pool } from '../db/pool.js';

const SENSITIVE_KEY_PATTERN =
  /(password|otp|token|secret|apikey|api_key|authorization|cookie|raw_payload|allerg|medication|blood_group|bloodgroup|surger|condition_text|clinical_notes)/i;

function sanitizeMetadata(meta) {
  if (!meta || typeof meta !== 'object') return {};
  const clean = {};
  for (const [key, value] of Object.entries(meta)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) continue;
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      clean[key] = sanitizeMetadata(value);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

export async function recordAudit(entry, db = pool) {
  const {
    actorUserId = null,
    actorRole = 'SYSTEM',
    patientId = null,
    providerId = null,
    hospitalId = null,
    sessionId = null,
    emergencyRequestId = null,
    emergencySessionId = null,
    action,
    sourceCode = null,
    resourceCategories = null,
    decision = 'INFO',
    reasonCode = null,
    metadata = {},
  } = entry;

  await db.query(
    `INSERT INTO audit_logs (
      actor_user_id, actor_role, patient_id, provider_id, hospital_id, session_id,
      emergency_request_id, emergency_session_id,
      action, source_code, resource_categories, decision, reason_code, metadata
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14::jsonb)`,
    [
      actorUserId,
      actorRole,
      patientId,
      providerId,
      hospitalId,
      sessionId,
      emergencyRequestId,
      emergencySessionId,
      action,
      sourceCode,
      resourceCategories ? JSON.stringify(resourceCategories) : null,
      decision,
      reasonCode,
      JSON.stringify(sanitizeMetadata(metadata)),
    ]
  );
}
