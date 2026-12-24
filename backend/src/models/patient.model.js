import { pool } from "../config/database.js";

export async function findPatientById(patientId) {
    const query = `
        SELECT
            id,
            demo_id,
            display_name,
            created_at
        FROM patients
        WHERE id = $1
        LIMIT 1
    `;

    const result = await pool.query(query, [patientId]);

    return result.rows[0] || null;
}

export async function findPatientByDemoId(demoId) {
    const query = `
        SELECT
            id,
            demo_id,
            display_name,
            created_at
        FROM patients
        WHERE demo_id = $1
        LIMIT 1
    `;

    const result = await pool.query(query, [demoId]);

    return result.rows[0] || null;
}
export async function findPatientByUserId(userId) {
    const query = `
        SELECT
            p.id,
            p.demo_id,
            p.display_name,
            p.created_at
        FROM patients p
        INNER JOIN users u ON u.patient_id = p.id
        WHERE u.id = $1
          AND u.role = 'patient'
        LIMIT 1
    `;

    const result = await pool.query(query, [userId]);

    return result.rows[0] || null;
}