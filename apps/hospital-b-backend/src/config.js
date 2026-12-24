import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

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
};
