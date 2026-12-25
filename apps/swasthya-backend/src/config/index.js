import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';

export const config = {
  env: nodeEnv,
  isProd,
  port: Number(process.env.PORT || 4000),
  host: process.env.HOST || '0.0.0.0',
  databaseUrl:
    process.env.DATABASE_URL ||
    `postgresql://${encodeURIComponent(process.env.PGUSER || 'postgres')}:${encodeURIComponent(process.env.PGPASSWORD || '')}@${process.env.PGHOST || 'localhost'}:${process.env.PGPORT || 5432}/${process.env.DB_NAME || 'swasthya_id'}`,
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  publicFrontendBaseUrl: (process.env.PUBLIC_FRONTEND_BASE_URL || 'http://localhost:5173').replace(/\/+$/, ''),
  sessionCookieName: process.env.SESSION_COOKIE_NAME || 'swasthya_sid',
  sessionTtlHours: Number(process.env.SESSION_TTL_HOURS || 12),
  sessionSecret: process.env.SESSION_SECRET || 'dev-only-swasthya-session-secret-change-in-env',
  otp: {
    secret: process.env.OTP_SECRET || 'dev-only-swasthya-otp-hmac-secret-change-in-env',
    provider: process.env.OTP_PROVIDER || 'mock_demo',
    // Strictly disabled in production regardless of env flag
    exposeDemoOtp: !isProd && String(process.env.DEMO_OTP_EXPOSED || 'true').toLowerCase() === 'true',
    ttlSeconds: Number(process.env.OTP_TTL_SECONDS || 300),
    maxAttempts: Number(process.env.OTP_MAX_ATTEMPTS || 5),
    resendCooldownSeconds: Number(process.env.OTP_RESEND_COOLDOWN_SECONDS || 30),
  },
  qr: {
    expiryMinutes: Number(process.env.QR_EXPIRY_MINUTES || 10),
  },
  fhir: {
    timeoutMs: Number(process.env.FHIR_REQUEST_TIMEOUT_MS || 5000),
    documentProxyTimeoutMs: Number(process.env.DOCUMENT_PROXY_TIMEOUT_MS || 15000),
    documentMaxBytes: Number(process.env.DOCUMENT_MAX_BYTES || 15 * 1024 * 1024),
    hospitals: {
      'hospital-a': {
        code: 'hospital-a',
        name: 'Dhading Valley General Hospital',
        baseUrl: (process.env.HOSPITAL_A_FHIR_BASE_URL || 'http://localhost:4101/fhir').replace(/\/+$/, ''),
        clientId: process.env.HOSPITAL_A_FHIR_CLIENT_ID || 'swasthya-id-platform',
        apiKey: process.env.HOSPITAL_A_FHIR_API_KEY || '',
        linkApiKey: process.env.HOSPITAL_A_LINK_API_KEY || '',
      },
      'hospital-b': {
        code: 'hospital-b',
        name: 'Kathmandu Metro Care Hospital',
        baseUrl: (process.env.HOSPITAL_B_FHIR_BASE_URL || 'http://localhost:4102/fhir').replace(/\/+$/, ''),
        clientId: process.env.HOSPITAL_B_FHIR_CLIENT_ID || 'swasthya-id-platform',
        apiKey: process.env.HOSPITAL_B_FHIR_API_KEY || '',
        linkApiKey: process.env.HOSPITAL_B_LINK_API_KEY || '',
      },
    },
  },
};
