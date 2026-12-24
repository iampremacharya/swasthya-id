import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';

export function notFoundHandler(_req, res) {
  res.status(404).json({
    success: false,
    error: { code: 'NOT_FOUND', message: 'API endpoint not found.' },
  });
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof AppError) {
    const body = {
      success: false,
      error: { code: err.code, message: err.message },
    };
    if (err.details) body.error.details = err.details;
    return res.status(err.status).json(body);
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: err.issues[0]?.message || 'Request validation failed.',
      },
    });
  }

  // Postgres unique violation
  if (err && err.code === '23505') {
    return res.status(409).json({
      success: false,
      error: { code: 'CONFLICT', message: 'A record with the provided identifier already exists.' },
    });
  }

  // Invalid UUID syntax
  if (err && err.code === '22P02') {
    return res.status(400).json({
      success: false,
      error: { code: 'INVALID_IDENTIFIER', message: 'Invalid identifier format.' },
    });
  }

  console.error('[Swasthya ID Error]', err?.message || err);
  return res.status(500).json({
    success: false,
    error: { code: 'INTERNAL_ERROR', message: 'An unexpected server error occurred.' },
  });
}
