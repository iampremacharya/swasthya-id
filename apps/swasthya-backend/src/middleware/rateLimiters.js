import rateLimit from 'express-rate-limit';
import { translateErrorMessage } from '../i18n/messages.js';
import { resolveRequestLocale } from '../utils/i18n.js';

function jsonLimitHandler(message) {
  return (req, res) => {
    const locale = req?.locale || resolveRequestLocale(req);
    res.status(429).json({
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: locale === 'ne' ? translateErrorMessage('RATE_LIMITED', message, locale) : message,
      },
    });
  };
}

export const generalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 240,
  standardHeaders: true,
  legacyHeaders: false,
  handler: jsonLimitHandler('Too many requests. Please wait a moment and try again.'),
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  handler: jsonLimitHandler('Too many authentication attempts. Please wait and try again.'),
});

export const otpLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: jsonLimitHandler('Too many OTP requests. Please wait before trying again.'),
});

export const lookupLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 45,
  standardHeaders: true,
  legacyHeaders: false,
  handler: jsonLimitHandler('Too many patient lookup or QR scan attempts. Please slow down.'),
});

export const emergencyLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: jsonLimitHandler('Too many emergency-access requests. Please wait a moment and try again.'),
});
