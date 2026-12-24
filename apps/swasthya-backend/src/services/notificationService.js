import { pool } from '../db/pool.js';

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
