import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const appRoot = path.resolve(__dirname, '..');

export const config = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4102),
  host: process.env.HOST || '0.0.0.0',
  databaseUrl:
    process.env.DATABASE_URL ||
    `postgresql://${encodeURIComponent(process.env.PGUSER || 'postgres')}:${encodeURIComponent(process.env.PGPASSWORD || '')}@${process.env.PGHOST || 'localhost'}:${process.env.PGPORT || 5432}/${process.env.DB_NAME || 'swasthya_hospital_b'}`,
  hospital: {
    code: process.env.HOSPITAL_CODE || 'hospital-b',
    name: process.env.HOSPITAL_NAME || 'Kathmandu Metro Care Hospital',
    city: process.env.HOSPITAL_CITY || 'Kathmandu',
  },
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5175,http://127.0.0.1:5175')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  cookieName: process.env.HMS_SESSION_COOKIE_NAME || 'hospital_b_hms_sid',
  sessionTtlHours: Number(process.env.HMS_SESSION_TTL_HOURS || 12),
  fhir: {
    allowedClientId: process.env.FHIR_ALLOWED_CLIENT_ID || 'swasthya-id-platform',
    apiKey: process.env.FHIR_API_KEY || '',
  },
  central: {
    baseUrl: (process.env.CENTRAL_SWASTHYA_BASE_URL || 'http://localhost:4000').replace(/\/+$/, ''),
    linkApiKey: process.env.CENTRAL_LINK_API_KEY || '',
    timeoutMs: Number(process.env.CENTRAL_REQUEST_TIMEOUT_MS || 5000),
  },
  storage: {
    driver: process.env.STORAGE_DRIVER || 'local_fs',
    dir: path.resolve(appRoot, process.env.STORAGE_DIR || './storage/uploads'),
    maxUploadBytes: Number(process.env.MAX_UPLOAD_BYTES || 10 * 1024 * 1024),
  },
};
