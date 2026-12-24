import pg from 'pg';
import { config } from '../config/index.js';

const { Pool } = pg;

// Connects ONLY to swasthya_id. Never to Hospital A or Hospital B databases.
export const pool = new Pool({
  connectionString: config.databaseUrl,
  max: 15,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 4000,
});

export async function checkDbHealth() {
  const res = await pool.query('SELECT current_database() AS db, NOW() AS now');
  return res.rows[0];
}
