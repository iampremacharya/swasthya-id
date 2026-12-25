import { pool } from '../db/pool.js';
import { maskPhone } from '../utils/crypto.js';
import { recordAudit } from './auditService.js';

export async function createNotification({ userId, patientId = null, sessionId = null, type, title, message }, db = pool) {
  if (!userId) return null;
  const res = await db.query(
    `INSERT INTO notifications (user_id, patient_id, session_id, type, title, message)
     VALUES ($1,$2,$3,$4,$5,$6)
     RETURNING id, type, title, message, is_read, created_at`,
    [userId, patientId, sessionId, type, title, message]
  );
  return res.rows[0];
}

// Replaceable SMS delivery adapter (simulated for MVP; no real SMS sent or secrets logged).
class MockSmsAdapter {
  get channel() {
    return 'MOCK_SMS';
  }

  async sendSms({ destinationMasked: _dest, message: _msg }) {
    return { ok: true, status: 'SIMULATED', channel: this.channel };
  }
}

const defaultSmsAdapter = new MockSmsAdapter();

// Build strictly non-sensitive emergency access notification copy.
// NEVER include blood group, allergies, medications, surgeries, or conditions!
export function buildEmergencyNotificationMessage({ hospitalName, accessTimeIso, recipientType }) {
  const formattedTime = new Date(accessTimeIso).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  if (recipientType === 'EMERGENCY_CONTACT') {
    return (
      `Swasthya ID Alert: Emergency access to a linked patient's limited emergency profile was granted to ${hospitalName} at ${formattedTime}. ` +
      `No medical details are included in this message. The patient can sign in to Swasthya ID (Access History) to review this event.`
    );
  }
  return (
    `Emergency access to your predefined Swasthya ID emergency profile was granted to ${hospitalName} at ${formattedTime} (expires after 30 minutes). ` +
    `Sign in to Swasthya ID and open Emergency Access / Access History to review this access event.`
  );
}

// Non-blocking emergency notification dispatcher.
// Failures are logged in notification_deliveries and audit_logs without rolling back valid authorization.
export async function dispatchEmergencyNotifications(
  {
    patient,
    hospitalName,
    accessStartedAt,
    emergencyRequestId,
    emergencySessionId,
    providerId,
    hospitalId,
    smsAdapter = defaultSmsAdapter,
  },
  db = pool
) {
  const results = [];
  const patientMsg = buildEmergencyNotificationMessage({
    hospitalName,
    accessTimeIso: accessStartedAt,
    recipientType: 'PATIENT',
  });

  // 1. Patient in-app notification
  try {
    await createNotification(
      {
        userId: patient.user_id,
        patientId: patient.id,
        type: 'EMERGENCY_ACCESS_GRANTED',
        title: `Emergency access granted (${hospitalName})`,
        message: patientMsg,
      },
      db
    );
    await db.query(
      `INSERT INTO notification_deliveries (
        emergency_request_id, emergency_session_id, patient_id, recipient_type,
        channel, destination_masked, message_preview, status
      ) VALUES ($1,$2,$3,'PATIENT','IN_APP',$4,$5,'DELIVERED')`,
      [emergencyRequestId, emergencySessionId, patient.id, 'In-App Portal', patientMsg]
    );
    results.push({ recipientType: 'PATIENT', channel: 'IN_APP', status: 'DELIVERED' });
  } catch (err) {
    await recordDeliveryFailure({
      db,
      emergencyRequestId,
      emergencySessionId,
      patientId: patient.id,
      providerId,
      hospitalId,
      recipientType: 'PATIENT',
      channel: 'IN_APP',
      destinationMasked: 'In-App Portal',
      messagePreview: patientMsg,
      reason: err?.message || 'IN_APP_NOTIFICATION_ERROR',
    });
    results.push({ recipientType: 'PATIENT', channel: 'IN_APP', status: 'FAILED' });
  }

  // 2. Patient SMS notification (simulated provider in MVP)
  const patientMasked = maskPhone(patient.phone);
  try {
    const smsRes = await smsAdapter.sendSms({ destinationMasked: patientMasked, message: patientMsg });
    if (!smsRes || !smsRes.ok) {
      throw new Error(smsRes?.error || 'SMS_PROVIDER_UNAVAILABLE');
    }
    const status = smsRes.status || 'SIMULATED';
    await db.query(
      `INSERT INTO notification_deliveries (
        emergency_request_id, emergency_session_id, patient_id, recipient_type,
        channel, destination_masked, message_preview, status
      ) VALUES ($1,$2,$3,'PATIENT',$4,$5,$6,$7)`,
      [emergencyRequestId, emergencySessionId, patient.id, smsRes.channel || 'MOCK_SMS', patientMasked, patientMsg, status]
    );
    results.push({ recipientType: 'PATIENT', channel: smsRes.channel || 'MOCK_SMS', status });
  } catch (err) {
    await recordDeliveryFailure({
      db,
      emergencyRequestId,
      emergencySessionId,
      patientId: patient.id,
      providerId,
      hospitalId,
      recipientType: 'PATIENT',
      channel: smsAdapter.channel || 'MOCK_SMS',
      destinationMasked: patientMasked,
      messagePreview: patientMsg,
      reason: err?.message || 'SMS_PROVIDER_ERROR',
    });
    results.push({ recipientType: 'PATIENT', channel: smsAdapter.channel || 'MOCK_SMS', status: 'FAILED' });
  }

  // 3. Optional Emergency Contact notification — ONLY if patient explicitly authorized notifications!
  const hasContactPhone = Boolean(patient.emergency_contact_phone && String(patient.emergency_contact_phone).trim());
  const contactPermitted = Boolean(patient.emergency_contact_notify_enabled);

  if (!hasContactPhone) {
    await db.query(
      `INSERT INTO notification_deliveries (
        emergency_request_id, emergency_session_id, patient_id, recipient_type,
        channel, destination_masked, message_preview, status
      ) VALUES ($1,$2,$3,'EMERGENCY_CONTACT','MOCK_SMS',NULL,$4,'SKIPPED_NO_CONTACT')`,
      [emergencyRequestId, emergencySessionId, patient.id, 'No optional emergency contact phone configured.']
    );
    results.push({ recipientType: 'EMERGENCY_CONTACT', channel: 'MOCK_SMS', status: 'SKIPPED_NO_CONTACT' });
  } else if (!contactPermitted) {
    await db.query(
      `INSERT INTO notification_deliveries (
        emergency_request_id, emergency_session_id, patient_id, recipient_type,
        channel, destination_masked, message_preview, status
      ) VALUES ($1,$2,$3,'EMERGENCY_CONTACT','MOCK_SMS',$4,$5,'SKIPPED_NO_PERMISSION')`,
      [
        emergencyRequestId,
        emergencySessionId,
        patient.id,
        maskPhone(patient.emergency_contact_phone),
        'Emergency contact notification skipped: patient permission disabled.',
      ]
    );
    results.push({ recipientType: 'EMERGENCY_CONTACT', channel: 'MOCK_SMS', status: 'SKIPPED_NO_PERMISSION' });
  } else {
    const contactMasked = maskPhone(patient.emergency_contact_phone);
    const contactMsg = buildEmergencyNotificationMessage({
      hospitalName,
      accessTimeIso: accessStartedAt,
      recipientType: 'EMERGENCY_CONTACT',
    });
    try {
      const smsRes = await smsAdapter.sendSms({ destinationMasked: contactMasked, message: contactMsg });
      if (!smsRes || !smsRes.ok) {
        throw new Error(smsRes?.error || 'SMS_PROVIDER_UNAVAILABLE');
      }
      const status = smsRes.status || 'SIMULATED';
      await db.query(
        `INSERT INTO notification_deliveries (
          emergency_request_id, emergency_session_id, patient_id, recipient_type,
          channel, destination_masked, message_preview, status
        ) VALUES ($1,$2,$3,'EMERGENCY_CONTACT',$4,$5,$6,$7)`,
        [emergencyRequestId, emergencySessionId, patient.id, smsRes.channel || 'MOCK_SMS', contactMasked, contactMsg, status]
      );
      results.push({ recipientType: 'EMERGENCY_CONTACT', channel: smsRes.channel || 'MOCK_SMS', status });
    } catch (err) {
      await recordDeliveryFailure({
        db,
        emergencyRequestId,
        emergencySessionId,
        patientId: patient.id,
        providerId,
        hospitalId,
        recipientType: 'EMERGENCY_CONTACT',
        channel: smsAdapter.channel || 'MOCK_SMS',
        destinationMasked: contactMasked,
        messagePreview: contactMsg,
        reason: err?.message || 'SMS_PROVIDER_ERROR',
      });
      results.push({ recipientType: 'EMERGENCY_CONTACT', channel: smsAdapter.channel || 'MOCK_SMS', status: 'FAILED' });
    }
  }

  return results;
}

async function recordDeliveryFailure({
  db,
  emergencyRequestId,
  emergencySessionId,
  patientId,
  providerId,
  hospitalId,
  recipientType,
  channel,
  destinationMasked,
  messagePreview,
  reason,
}) {
  const safeReason = String(reason || 'DELIVERY_ERROR').slice(0, 180);
  await db
    .query(
      `INSERT INTO notification_deliveries (
        emergency_request_id, emergency_session_id, patient_id, recipient_type,
        channel, destination_masked, message_preview, status, failure_reason
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,'FAILED',$8)`,
      [emergencyRequestId, emergencySessionId, patientId, recipientType, channel, destinationMasked, messagePreview, safeReason]
    )
    .catch(() => {});

  await recordAudit(
    {
      actorRole: 'SYSTEM',
      patientId,
      providerId,
      hospitalId,
      emergencyRequestId,
      emergencySessionId,
      action: 'EMERGENCY_NOTIFICATION_FAILED',
      decision: 'INFO',
      reasonCode: 'NOTIFICATION_DELIVERY_FAILED',
      metadata: { recipientType, channel, deliveryStatus: 'FAILED' },
    },
    db
  ).catch(() => {});
}
