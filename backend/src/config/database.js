import pg from "pg";
import { env } from "./env.js";

const { Pool } = pg;

export const pool = new Pool({
    connectionString: env.databaseUrl
});

pool.on("error", (error) => {
    console.error("Unexpected database error:", error);
});

export async function testDatabaseConnection() {
    try {
        const result = await pool.query("SELECT NOW()");
        console.log("PostgreSQL connected successfully!");
        console.log("Database time:", result.rows[0].now);
    } catch (error) {
        console.error("Database connection failed:", error.message);
        throw error;
    }
}