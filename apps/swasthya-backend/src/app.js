import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { config } from './config/index.js';
import { checkDbHealth } from './db/pool.js';
import { generalLimiter } from './middleware/rateLimiters.js';
import { resolveRequestLocale } from './utils/i18n.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { authRouter } from './modules/auth/authRoutes.js';
import { patientRouter } from './modules/patients/patientRoutes.js';
import { providerRouter } from './modules/providers/providerRoutes.js';
import { sharingRouter } from './modules/sharing/sharingRoutes.js';
import { auditRouter } from './modules/audit/auditRoutes.js';
import { hospitalLinkRouter } from './modules/linking/hospitalLinkRoutes.js';
import {
  emergencyRouter,
  hospitalEmergencyIntegrationRouter,
  patientEmergencyRouter,
} from './modules/emergency/emergencyRoutes.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-site' },
      contentSecurityPolicy: {
        directives: {
          ...helmet.contentSecurityPolicy.getDefaultDirectives(),
          'frame-ancestors': ["'self'"],
          'object-src': ["'self'"],
        },
      },
    })
  );
  app.use(
    cors({
      origin(origin, cb) {
        if (!origin) return cb(null, true);
          if (
            config.corsOrigins.includes(origin) ||
            (!config.isProd && /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+):5173$/.test(origin))
          ) {
            return cb(null, true);
          }
        return cb(null, false);
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '512kb' }));
  app.use(cookieParser());
  app.use((req, _res, next) => {
    req.locale = resolveRequestLocale(req);
    next();
  });
  app.use(generalLimiter);

  app.get('/api/health', async (_req, res) => {
    try {
      const db = await checkDbHealth();
      res.json({
        success: true,
        data: {
          service: 'swasthya-id-backend',
          port: config.port,
          database: db.db,
          otpMode: config.otp.exposeDemoOtp ? 'mock_demo_visible_to_patient_only' : 'production_hidden',
          connectedHospitals: Object.entries(config.fhir.hospitals).map(([code, h]) => ({
            code,
            name: h.name,
            fhirBaseUrl: h.baseUrl,
          })),
          status: 'ok',
        },
      });
    } catch (_err) {
      res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Swasthya ID database is unreachable.' },
      });
    }
  });

  app.use('/api/auth', authRouter);
  app.use('/api/patients', patientRouter);
  app.use('/api/patients/me', patientEmergencyRouter);
  app.use('/api/providers', providerRouter);
  app.use('/api/emergency', emergencyRouter);
  app.use('/api/share-sessions', sharingRouter);
  app.use('/api/audit-logs', auditRouter);
  app.use('/api/integrations/hospitals/emergency', hospitalEmergencyIntegrationRouter);
  app.use('/api/integrations/hospitals', hospitalLinkRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
