import { ZodError } from 'zod';
import { translateErrorMessage, translateZodMessage } from '../i18n/messages.js';
import { AppError } from '../utils/errors.js';
import { resolveRequestLocale } from '../utils/i18n.js';

export function notFoundHandler(req, res) {
  const locale = req?.locale || resolveRequestLocale(req);
  res.status(404).json({
    success: false,
    error: { code: 'NOT_FOUND', message: translateErrorMessage('NOT_FOUND', 'API endpoint not found.', locale) },
  });
}

export function errorHandler(err, req, res, _next) {
  const locale = req?.locale || resolveRequestLocale(req);

  if (err instanceof AppError) {
    const body = {
      success: false,
      error: {
        code: err.code,
        message: translateErrorMessage(err.code, err.message, locale, err.params),
      },
    };
    if (err.details) body.error.details = err.details;
    return res.status(err.status).json(body);
  }

  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: translateZodMessage(err.issues[0], locale),
      },
    });
  }

  // Postgres unique violation
  if (err && err.code === '23505') {
    return res.status(409).json({
      success: false,
      error: {
        code: 'CONFLICT',
        message: translateErrorMessage('CONFLICT', 'A record with the provided identifier already exists.', locale),
      },
    });
  }

  // Invalid UUID syntax
  if (err && err.code === '22P02') {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_IDENTIFIER',
        message: translateErrorMessage('INVALID_IDENTIFIER', 'Invalid identifier format.', locale),
      },
    });
  }

  console.error('[Swasthya ID Error]', err?.message || err);
  return res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: translateErrorMessage('INTERNAL_ERROR', 'An unexpected server error occurred.', locale),
    },
  });
}
