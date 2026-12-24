import pg from 'pg';
import { config } from './config.js';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: config.databaseUrl,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 4000,
});

export async function checkDbHealth() {
  const res = await pool.query('SELECT current_database() AS db, NOW() AS now');
  return res.rows[0];
}
