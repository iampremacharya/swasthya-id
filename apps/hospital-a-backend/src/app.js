import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import { checkDbHealth } from './db.js';
import { fhirRouter } from './fhirRoutes.js';
import { hmsRouter } from './hmsRoutes.js';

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
        if (config.corsOrigins.includes(origin) || (config.env !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+):5174$/.test(origin))) {
          return cb(null, true);
        }
        return cb(null, false);
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '512kb' }));
  app.use(cookieParser());

  app.use(
    rateLimit({
      windowMs: 60 * 1000,
      max: 240,
      standardHeaders: true,
      legacyHeaders: false,
    })
  );

  app.get('/api/health', async (_req, res) => {
    try {
      const db = await checkDbHealth();
      res.json({
        success: true,
        data: {
          service: 'hospital-a-backend',
          hospital: config.hospital,
          port: config.port,
          database: db.db,
          fhirAdapter: '/fhir',
          status: 'ok',
        },
      });
    } catch (err) {
      res.status(503).json({
        success: false,
        error: { code: 'DB_UNAVAILABLE', message: 'Hospital A database is unreachable.' },
      });
    }
  });

  app.use('/fhir', fhirRouter);
  app.use('/api/hms', hmsRouter);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Endpoint not found on Hospital A HMS backend.' },
    });
  });

  app.use((err, _req, res, _next) => {
    const status = Number.isInteger(err?.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
    if (status >= 500) {
      console.error('[Hospital A Error]', err.message);
    }
    res.status(status).json({
      success: false,
      error: {
        code: err?.code || 'INTERNAL_ERROR',
        message: status < 500 ? err.message : 'An unexpected error occurred in Hospital A backend.',
      },
    });
  });

  return app;
}
