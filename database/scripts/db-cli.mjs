import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');

// Load root .env if present
dotenv.config({ path: path.join(ROOT, '.env') });

import { seedSwasthyaId } from '../swasthya_id/seed.mjs';
import { seedHospitalA } from '../hospital_a/seed.mjs';
import { seedHospitalB } from '../hospital_b/seed.mjs';

const { Client } = pg;

export function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt$16384$8$1$${salt}$${derived}`;
}

function getAdminConfig(database = 'postgres') {
  const host = process.env.PGHOST || 'localhost';
  const port = Number(process.env.PGPORT || 5432);
  const user = process.env.PGADMIN_USER || 'postgres';
  const password = process.env.PGADMIN_PASSWORD;
  if (!password) {
    throw new Error(
      'PGADMIN_PASSWORD is not set. Copy .env.example to .env and configure your local PostgreSQL password.'
    );
  }
  return { host, port, user, password, database };
}

function getDbNames() {
  return {
    swasthya: process.env.SWASTHYA_DB_NAME || 'swasthya_id',
    hospitalA: process.env.HOSPITAL_A_DB_NAME || 'swasthya_hospital_a',
    hospitalB: process.env.HOSPITAL_B_DB_NAME || 'swasthya_hospital_b',
  };
}

function assertSafeIdentifier(name) {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
    throw new Error(`Unsafe PostgreSQL database identifier: ${name}`);
  }
}

async function ensureDatabases() {
  const names = getDbNames();
  const client = new Client(getAdminConfig('postgres'));
  await client.connect();
  try {
    for (const dbName of Object.values(names)) {
      assertSafeIdentifier(dbName);
      const exists = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
      if (exists.rowCount === 0) {
        await client.query(`CREATE DATABASE "${dbName}"`);
        console.log(`Created database: ${dbName}`);
      } else {
        console.log(`Database exists: ${dbName}`);
      }
    }
  } finally {
    await client.end();
  }
}

async function dropAndRecreateDatabases() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to reset databases when NODE_ENV=production');
  }
  const names = getDbNames();
  const allowedDefaults = new Set(['swasthya_id', 'swasthya_hospital_a', 'swasthya_hospital_b']);
  const client = new Client(getAdminConfig('postgres'));
  await client.connect();
  try {
    for (const dbName of Object.values(names)) {
      assertSafeIdentifier(dbName);
      if (!allowedDefaults.has(dbName) && !dbName.startsWith('swasthya_')) {
        throw new Error(`Refusing to drop database not prefixed with swasthya_: ${dbName}`);
      }
      await client.query(
        `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`,
        [dbName]
      );
      await client.query(`DROP DATABASE IF EXISTS "${dbName}"`);
      await client.query(`CREATE DATABASE "${dbName}"`);
      console.log(`Recreated database: ${dbName}`);
    }
  } finally {
    await client.end();
  }
}

async function runMigrationsForDb(dbName, migrationsDir) {
  const client = new Client(getAdminConfig(dbName));
  await client.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    const files = fs
      .readdirSync(migrationsDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      const done = await client.query('SELECT 1 FROM schema_migrations WHERE version = $1', [file]);
      if (done.rowCount > 0) {
        console.log(`[${dbName}] Already applied: ${file}`);
        continue;
      }
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
        await client.query('COMMIT');
        console.log(`[${dbName}] Applied migration: ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
  } finally {
    await client.end();
  }
}

async function migrateAll() {
  const names = getDbNames();
  await ensureDatabases();
  await runMigrationsForDb(names.swasthya, path.join(ROOT, 'database/swasthya_id/migrations'));
  await runMigrationsForDb(names.hospitalA, path.join(ROOT, 'database/hospital_a/migrations'));
  await runMigrationsForDb(names.hospitalB, path.join(ROOT, 'database/hospital_b/migrations'));
}

async function seedAll() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed synthetic demo data when NODE_ENV=production');
  }
  const names = getDbNames();
  const configs = [
    { name: names.swasthya, fn: seedSwasthyaId, label: 'swasthya_id' },
    { name: names.hospitalA, fn: seedHospitalA, label: 'swasthya_hospital_a' },
    { name: names.hospitalB, fn: seedHospitalB, label: 'swasthya_hospital_b' },
  ];
  for (const item of configs) {
    const client = new Client(getAdminConfig(item.name));
    await client.connect();
    try {
      await client.query('BEGIN');
      await item.fn(client, { hashPassword });
      await client.query('COMMIT');
      console.log(`[${item.label}] Seeded synthetic demo data.`);
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      await client.end();
    }
  }
}

const command = process.argv[2];

async function main() {
  if (command === 'create') {
    await ensureDatabases();
  } else if (command === 'migrate') {
    await migrateAll();
  } else if (command === 'seed') {
    await seedAll();
  } else if (command === 'reset') {
    await dropAndRecreateDatabases();
    await migrateAll();
    await seedAll();
  } else {
    console.error('Usage: node database/scripts/db-cli.mjs <create|migrate|seed|reset>');
    process.exit(1);
  }
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isEntrypoint) {
  main().catch((err) => {
    console.error('Database CLI error:', err.message);
    process.exit(1);
  });
}
