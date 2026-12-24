import { config } from './config.js';
import { safeEqual } from './crypto.js';

export function operationOutcome(severity, code, diagnostics) {
  return {
    resourceType: 'OperationOutcome',
    issue: [{ severity, code, diagnostics }],
  };
}

export function requireFhirServiceAuth(req, res, next) {
  const clientId = req.get('X-Swasthya-Client-Id') || '';
  const apiKey = req.get('X-Swasthya-Api-Key') || '';

  if (!config.fhir.apiKey) {
    return res
      .status(503)
      .json(
        operationOutcome(
          'error',
          'transient',
          'Hospital A FHIR adapter server-to-server key is not configured.'
        )
      );
  }

  const clientOk = safeEqual(clientId, config.fhir.allowedClientId);
  const keyOk = safeEqual(apiKey, config.fhir.apiKey);

  if (!clientOk || !keyOk) {
    return res
      .status(401)
      .json(
        operationOutcome(
          'error',
          'security',
          'Unauthorized FHIR adapter request. Valid Swasthya ID service credentials required.'
        )
      );
  }

  req.fhirCorrelationId = req.get('X-Swasthya-Correlation-Id') || null;
  next();
}
