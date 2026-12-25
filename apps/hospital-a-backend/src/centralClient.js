import { config } from './config.js';

// Authenticated hospital-to-central HTTP client for Swasthya ID identity linking.
// NEVER sends clinical records or document binaries to central Swasthya ID.
export async function createCentralLinkRequest({ swasthyaId, externalPatientId, externalPatientLabel, staffName }) {
  if (!config.central.linkApiKey) {
    return {
      ok: false,
      status: 'FAILED',
      code: 'CENTRAL_KEY_MISSING',
      message: 'Hospital A central linking API key is not configured.',
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.central.timeoutMs);
  try {
    const res = await fetch(`${config.central.baseUrl}/api/integrations/hospitals/link-requests`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Hospital-Code': config.hospital.code,
        'X-Hospital-Api-Key': config.central.linkApiKey,
      },
      body: JSON.stringify({
        swasthyaId,
        externalPatientId,
        externalPatientLabel,
        staffName,
      }),
      signal: controller.signal,
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        status: 'FAILED',
        httpStatus: res.status,
        code: payload?.error?.code || 'CENTRAL_ERROR',
        message: payload?.error?.message || `Central Swasthya ID rejected linking request (HTTP ${res.status}).`,
      };
    }
    return {
      ok: true,
      data: payload.data,
    };
  } catch (err) {
    return {
      ok: false,
      status: 'FAILED',
      code: err?.name === 'AbortError' ? 'CENTRAL_TIMEOUT' : 'CENTRAL_UNAVAILABLE',
      message:
        err?.name === 'AbortError'
          ? 'Central Swasthya ID platform timed out. Local patient registration is intact.'
          : 'Central Swasthya ID platform is unreachable. Local patient registration is intact.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchCentralLinkStatus(requestId) {
  if (!config.central.linkApiKey || !requestId) {
    return { ok: false, message: 'Central linking key or request ID missing.' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.central.timeoutMs);
  try {
    const res = await fetch(
      `${config.central.baseUrl}/api/integrations/hospitals/link-requests/${encodeURIComponent(requestId)}`,
      {
        method: 'GET',
        headers: {
          'X-Hospital-Code': config.hospital.code,
          'X-Hospital-Api-Key': config.central.linkApiKey,
        },
        signal: controller.signal,
      }
    );
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        httpStatus: res.status,
        code: payload?.error?.code || 'CENTRAL_ERROR',
        message: payload?.error?.message || `Failed to query central link status (HTTP ${res.status}).`,
      };
    }
    return { ok: true, data: payload.data };
  } catch {
    return { ok: false, code: 'CENTRAL_UNAVAILABLE', message: 'Central Swasthya ID platform is currently unreachable.' };
  } finally {
    clearTimeout(timer);
  }
}
