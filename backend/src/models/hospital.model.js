import { pool } from "../config/database.js";

export async function findHospitalById(hospitalId) {
    const query = `
        SELECT
            id,
            name,
            address,
            phone_number,
            email,
            code
        FROM hospitals
        WHERE id = $1
        LIMIT 1
    `;

    const result = await pool.query(query, [hospitalId]);

    return result.rows[0] || null;
}

export async function findHospitalByCode(code) {
    const query = `
        SELECT
            id,
            name,
            address,
            phone_number,
            email,
            code
        FROM hospitals
        WHERE code = $1
        LIMIT 1
    `;

    const result = await pool.query(query, [code]);

    return result.rows[0] || null;
}