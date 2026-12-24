import { pool } from "../config/database.js";

export async function findUserByUsername(username) {
    const query = `
        SELECT
            id,
            username,
            password_hash,
            role,
            patient_id,
            hospital_id
        FROM users
        WHERE username = $1
        LIMIT 1
    `;

    const result = await pool.query(query, [username]);

    return result.rows[0] || null;
}

export async function findUserById(userId) {
    const query = `
        SELECT
            id,
            username,
            password_hash,
            role,
            patient_id,
            hospital_id
        FROM users
        WHERE id = $1
        LIMIT 1
    `;

    const result = await pool.query(query, [userId]);

    return result.rows[0] || null;
}
export async function createUser({
    username,
    passwordHash,
    role,
    patientId = null,
    hospitalId = null
}) {
    const query = `
        INSERT INTO users (
            username,
            password_hash,
            role,
            patient_id,
            hospital_id
        )
        VALUES ($1, $2, $3, $4, $5)
        RETURNING
            id,
            username,
            role,
            patient_id,
            hospital_id
    `;

    const result = await pool.query(query, [
        username,
        passwordHash,
        role,
        patientId,
        hospitalId
    ]);

    return result.rows[0];
}