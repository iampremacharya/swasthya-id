import { pool } from '../db/pool.js';
import { getMessages } from '../i18n/messages.js';
import { normalizeLocale } from '../utils/i18n.js';
import { maskPhone } from '../utils/crypto.js';
import { recordAudit } from './auditService.js';

export function formatUtcMinute(isoOrDate) {
  return new Date(isoOrDate).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

export function renderNotificationContent({ i18nKey, params = {}, fallbackTitle = '', fallbackMessage = '', locale = 'en' }) {
  const norm = normalizeLocale(locale);
  const n = getMessages(norm).notifications;
  const p = params || {};

  switch (i18nKey) {
    case 'notif.qrClaimed':
      return {
        title: n.qrClaimedTitle,
        message: n.qrClaimedMessage(p.providerName || '', p.hospitalName || ''),
      };
    case 'notif.accessRequest':
      return {
        title: n.accessRequestTitle,
        message: n.accessRequestMessage(p.providerName || '', p.hospitalName || '', p.count ?? 0, p.purpose || ''),
      };
    case 'notif.consentApproved':
      return {
        title: n.consentApprovedTitle,
        message: n.consentApprovedMessage(p.swasthyaId || '', p.expiresAt || ''),
      };
    case 'notif.consentRejected':
      return {
        title: n.consentRejectedTitle,
        message: n.consentRejectedMessage(p.swasthyaId || ''),
      };
    case 'notif.consentRevoked':
      return {
        title: n.consentRevokedTitle,
        message: n.consentRevokedMessage(p.swasthyaId || ''),
      };
    case 'notif.linkRequest':
      return {
        title: n.linkRequestTitle(p.hospitalName || ''),
        message: n.linkRequestMessage(p.staffName || '', p.externalPatientId || '', p.swasthyaId || ''),
      };
    case 'notif.linkVerified':
      return {
        title: n.linkVerifiedTitle(p.hospitalName || ''),
        message: n.linkVerifiedMessage(p.externalPatientId || '', p.swasthyaId || ''),
      };
    case 'notif.linkRejected':
      return {
        title: n.linkRejectedTitle(p.hospitalName || ''),
        message: n.linkRejectedMessage(p.externalPatientId || ''),
      };
    case 'notif.emergencyPatient': {
      const formattedTime = p.formattedTime || (p.accessTimeIso ? formatUtcMinute(p.accessTimeIso) : '');
      return {
        title: n.emergencyPatientTitle(p.hospitalName || ''),
        message: n.emergencyPatientMsg(p.hospitalName || '', formattedTime),
      };
    }
    case 'notif.emergencyContact': {
      const formattedTime = p.formattedTime || (p.accessTimeIso ? formatUtcMinute(p.accessTimeIso) : '');
      return {
        title: n.emergencyPatientTitle(p.hospitalName || ''),
        message: n.emergencyContactMsg(p.hospitalName || '', formattedTime),
      };
    }
    case 'notif.skippedNoContact':
      return { title: '', message: n.skippedNoContact };
    case 'notif.skippedNoPermission':
      return { title: '', message: n.skippedNoPermission };
    default:
      return { title: fallbackTitle, message: fallbackMessage };
  }
}

// Stores key + params JSON in `notifications.message` (and key in `notifications.title`) when `i18nKey` is given,
// so notifications are never permanently frozen in the sender's language and always render in the viewer's locale.
export async function createNotification(
  { userId, patientId = null, sessionId = null, type, title = '', message = '', i18nKey = null, params = null },
  db = pool
) {
  if (!userId) return null;
  const storedTitle = i18nKey ? i18nKey : title;
  const storedMessage = i18nKey ? JSON.stringify({ i18nKey, params: params || {} }) : message;
  const res = await db.query(
    `INSERT INTO notifications (user_id, patient_id, session_id, type, title, message)
     VALUES ($1,$2,$3,$4,$5,$6)
     RETURNING id, type, title, message, is_read, created_at`,
    [userId, patientId, sessionId, type, storedTitle, storedMessage]
  );
  return res.rows[0];
}

export function renderStoredNotificationRow(row, locale = 'en') {
  let i18nKey = null;
  let params = null;
  if (typeof row.message === 'string' && row.message.startsWith('{')) {
    try {
      const parsed = JSON.parse(row.message);
      if (parsed && typeof parsed.i18nKey === 'string') {
        i18nKey = parsed.i18nKey;
        params = parsed.params || {};
      }
    } catch {
      // Fall back to raw text
    }
  }
  if (!i18nKey && typeof row.title === 'string' && row.title.startsWith('notif.')) {
    i18nKey = row.title;
  }

  if (i18nKey) {
    const rendered = renderNotificationContent({
      i18nKey,
      params,
      fallbackTitle: row.title,
      fallbackMessage: row.message,
      locale,
    });
    return {
      ...row,
      title: rendered.title,
      message: rendered.message,
      i18nKey,
      i18nParams: params || {},
    };
  }
  return row;
}

export function renderEmergencyDeliveryRow(row, locale = 'en') {
  const norm = normalizeLocale(locale);
  let i18nKey = null;
  let i18nParams = {};

  if (row.status === 'SKIPPED_NO_CONTACT') {
    i18nKey = 'notif.skippedNoContact';
  } else if (row.status === 'SKIPPED_NO_PERMISSION') {
    i18nKey = 'notif.skippedNoPermission';
  } else if (row.hospital_name && row.access_started_at) {
    i18nKey = row.recipient_type === 'EMERGENCY_CONTACT' ? 'notif.emergencyContact' : 'notif.emergencyPatient';
    i18nParams = {
      hospitalName: row.hospital_name,
      accessTimeIso: new Date(row.access_started_at).toISOString(),
    };
  }

  if (!i18nKey) return row;

  const rendered = renderNotificationContent({
    i18nKey,
    params: i18nParams,
    fallbackMessage: row.message_preview,
    locale: norm,
  });

  return {
    id: row.id,
    emergency_session_id: row.emergency_session_id,
    recipient_type: row.recipient_type,
    channel: row.channel,
    destination_masked: row.destination_masked,
    message_preview: rendered.message || row.message_preview,
    status: row.status,
    failure_reason: row.failure_reason,
    created_at: row.created_at,
    i18nKey,
    i18nParams,
  };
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
export function buildEmergencyNotificationMessage({ hospitalName, accessTimeIso, recipientType, locale = 'en' }) {
  const formattedTime = formatUtcMinute(accessTimeIso);
  const msg = getMessages(locale).notifications;
  if (recipientType === 'EMERGENCY_CONTACT') {
    return msg.emergencyContactMsg(hospitalName, formattedTime);
  }
  return msg.emergencyPatientMsg(hospitalName, formattedTime);
}

// Non-blocking emergency notification dispatcher.
// Failures are logged in notification_deliveries and audit_logs without rolling back valid authorization.
// Stores message keys & params for in-app notifications so the viewing patient sees them in their chosen language.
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
  const accessTimeIso = new Date(accessStartedAt).toISOString();
  const patientMsg = buildEmergencyNotificationMessage({
    hospitalName,
    accessTimeIso,
    recipientType: 'PATIENT',
    locale: 'en',
  });

  // 1. Patient in-app notification (key + params stored so viewer's language determines rendering)
  try {
    await createNotification(
      {
        userId: patient.user_id,
        patientId: patient.id,
        type: 'EMERGENCY_ACCESS_GRANTED',
        i18nKey: 'notif.emergencyPatient',
        params: { hospitalName, accessTimeIso },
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
      accessTimeIso,
      recipientType: 'EMERGENCY_CONTACT',
      locale: 'en',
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
