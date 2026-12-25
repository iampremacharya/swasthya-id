import crypto from 'node:crypto';
import { config } from '../config/index.js';
import { getMessages } from '../i18n/messages.js';

// Trusted server-side registry mapping hospital codes ONLY to configured HTTP FHIR endpoints.
// Never accepts URLs or module names from client input.
export function getHospitalFhirEndpoint(hospitalCode) {
  return config.fhir.hospitals[hospitalCode] || null;
}

export async function fetchHospitalFhirRecords({
  hospitalCode,
  externalPatientId,
  categories,
  dateFrom,
  dateTo,
  correlationId,
  locale = 'en',
}) {
  const fhirMsg = getMessages(locale).fhir;
  const endpoint = getHospitalFhirEndpoint(hospitalCode);
  if (!endpoint) {
    return {
      ok: false,
      status: 'NOT_CONFIGURED',
      message: fhirMsg.notConfigured(hospitalCode),
      resources: [],
    };
  }

  if (!endpoint.apiKey) {
    return {
      ok: false,
      status: 'AUTH_NOT_CONFIGURED',
      message: fhirMsg.authNotConfigured(endpoint.name),
      resources: [],
    };
  }

  const params = new URLSearchParams();
  params.set('patient', externalPatientId);
  if (Array.isArray(categories) && categories.length > 0) {
    params.set('categories', categories.join(','));
  }
  if (dateFrom) params.set('dateFrom', String(dateFrom).slice(0, 10));
  if (dateTo) params.set('dateTo', String(dateTo).slice(0, 10));

  const url = `${endpoint.baseUrl}/records?${params.toString()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.fhir.timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/fhir+json, application/json',
        'X-Swasthya-Client-Id': endpoint.clientId,
        'X-Swasthya-Api-Key': endpoint.apiKey,
        'X-Swasthya-Correlation-Id': correlationId || crypto.randomUUID(),
      },
      signal: controller.signal,
    });

    if (response.status === 404) {
      return {
        ok: true,
        status: 'OK',
        message: fhirMsg.noLocalPatient,
        hospitalName: endpoint.name,
        resources: [],
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        status: 'UNAVAILABLE',
        httpStatus: response.status,
        message: fhirMsg.httpError(endpoint.name, response.status),
        hospitalName: endpoint.name,
        resources: [],
      };
    }

    const bundle = await response.json();
    const resources = Array.isArray(bundle?.entry)
      ? bundle.entry.map((e) => e.resource).filter(Boolean)
      : [];

    return {
      ok: true,
      status: 'OK',
      hospitalName: endpoint.name,
      total: resources.length,
      resources,
    };
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: false,
      status: 'UNAVAILABLE',
      message: isTimeout
        ? fhirMsg.timeout(endpoint.name, config.fhir.timeoutMs)
        : fhirMsg.unreachable(endpoint.name),
      hospitalName: endpoint.name,
      resources: [],
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchHospitalEmergencyProfile({
  hospitalCode,
  externalPatientId,
  correlationId,
  locale = 'en',
}) {
  const fhirMsg = getMessages(locale).fhir;
  const endpoint = getHospitalFhirEndpoint(hospitalCode);
  if (!endpoint) {
    return {
      ok: false,
      status: 'NOT_CONFIGURED',
      message: fhirMsg.notConfigured(hospitalCode),
      hospitalName: hospitalCode,
      resources: [],
    };
  }
  if (!endpoint.apiKey) {
    return {
      ok: false,
      status: 'AUTH_NOT_CONFIGURED',
      message: fhirMsg.authNotConfigured(endpoint.name),
      hospitalName: endpoint.name,
      resources: [],
    };
  }

  const params = new URLSearchParams({ patient: externalPatientId });
  const url = `${endpoint.baseUrl}/emergency-profile?${params.toString()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.fhir.timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/fhir+json, application/json',
        'X-Swasthya-Client-Id': endpoint.clientId,
        'X-Swasthya-Api-Key': endpoint.apiKey,
        'X-Swasthya-Correlation-Id': correlationId || crypto.randomUUID(),
      },
      signal: controller.signal,
    });

    if (response.status === 404) {
      return {
        ok: true,
        status: 'OK',
        message: fhirMsg.noLocalPatient,
        hospitalName: endpoint.name,
        resources: [],
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        status: 'UNAVAILABLE',
        httpStatus: response.status,
        message: fhirMsg.emgHttpError(endpoint.name, response.status),
        hospitalName: endpoint.name,
        resources: [],
      };
    }

    const bundle = await response.json();
    const resources = Array.isArray(bundle?.entry)
      ? bundle.entry.map((e) => e.resource).filter(Boolean)
      : [];

    return {
      ok: true,
      status: 'OK',
      hospitalName: endpoint.name,
      total: resources.length,
      resources,
    };
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: false,
      status: 'UNAVAILABLE',
      message: isTimeout
        ? fhirMsg.emgTimeout(endpoint.name, config.fhir.timeoutMs)
        : fhirMsg.emgUnreachable(endpoint.name),
      hospitalName: endpoint.name,
      resources: [],
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkHospitalHealth(hospitalCode, locale = 'en') {
  const fhirMsg = getMessages(locale).fhir;
  const endpoint = getHospitalFhirEndpoint(hospitalCode);
  if (!endpoint) {
    return { status: 'NOT_CONFIGURED', message: fhirMsg.healthNotConfigured };
  }
  const healthUrl = `${endpoint.baseUrl.replace(/\/fhir$/i, '')}/api/health`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(config.fhir.timeoutMs, 2500));
  try {
    const res = await fetch(healthUrl, { method: 'GET', signal: controller.signal });
    if (!res.ok) {
      return { status: 'UNAVAILABLE', message: fhirMsg.healthHttpError(endpoint.name, res.status) };
    }
    return { status: 'ONLINE', message: null };
  } catch (err) {
    return {
      status: 'UNAVAILABLE',
      message:
        err?.name === 'AbortError'
          ? fhirMsg.healthTimeout(endpoint.name)
          : fhirMsg.healthUnreachable(endpoint.name),
    };
  } finally {
    clearTimeout(timer);
  }
}

const ALLOWED_PROXY_MIMES = new Set(['application/pdf', 'image/jpeg', 'image/png']);

// Streams actual file bytes from the originating hospital's authenticated FHIR Binary endpoint.
// Central Swasthya ID NEVER persists the file bytes to PostgreSQL or local disk.
export async function fetchAndStreamHospitalBinary({
  hospitalCode,
  externalPatientId,
  docId,
  download = false,
  correlationId,
  res,
  locale = 'en',
}) {
  const msg = getMessages(locale);
  const fhirMsg = msg.fhir;
  const errMsg = msg.errors;
  const endpoint = getHospitalFhirEndpoint(hospitalCode);
  if (!endpoint) {
    return { ok: false, status: 404, code: 'HOSPITAL_NOT_FOUND', message: errMsg.HOSPITAL_NOT_FOUND };
  }
  if (!endpoint.apiKey) {
    return { ok: false, status: 503, code: 'AUTH_NOT_CONFIGURED', message: fhirMsg.authNotConfigured(endpoint.name) };
  }
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(String(docId || ''))) {
    return { ok: false, status: 400, code: 'INVALID_DOCUMENT_ID', message: errMsg.INVALID_DOCUMENT_ID };
  }

  const params = new URLSearchParams({ patient: externalPatientId });
  if (download) params.set('download', '1');
  const url = `${endpoint.baseUrl}/Binary/${encodeURIComponent(docId)}?${params.toString()}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.fhir.documentProxyTimeoutMs);
  try {
    const upstream = await fetch(url, {
      method: 'GET',
      headers: {
        Accept: 'application/pdf, image/jpeg, image/png, application/octet-stream',
        'X-Swasthya-Client-Id': endpoint.clientId,
        'X-Swasthya-Api-Key': endpoint.apiKey,
        'X-Swasthya-Correlation-Id': correlationId || crypto.randomUUID(),
      },
      signal: controller.signal,
    });

    if (upstream.status === 404) {
      return { ok: false, status: 404, code: 'DOCUMENT_NOT_FOUND', message: fhirMsg.docNotFound(docId, endpoint.name) };
    }
    if (!upstream.ok) {
      return {
        ok: false,
        status: upstream.status === 401 || upstream.status === 403 ? 502 : upstream.status,
        code: 'UPSTREAM_ERROR',
        message: fhirMsg.docUpstreamError(endpoint.name, upstream.status),
      };
    }

    const rawMime = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_PROXY_MIMES.has(rawMime)) {
      return { ok: false, status: 415, code: 'UNSUPPORTED_CONTENT_TYPE', message: errMsg.UNSUPPORTED_CONTENT_TYPE };
    }

    const declaredLength = Number(upstream.headers.get('content-length') || 0);
    if (declaredLength > config.fhir.documentMaxBytes) {
      return { ok: false, status: 413, code: 'DOCUMENT_TOO_LARGE', message: errMsg.DOCUMENT_TOO_LARGE };
    }

    const filenameHeader = upstream.headers.get('x-swasthya-filename');
    const safeName = (filenameHeader ? decodeURIComponent(filenameHeader) : `${docId}`)
      .replace(/[^\x20-\x7E]/g, '_')
      .replace(/["\\\r\n]/g, '_')
      .slice(0, 120);

    res.setHeader('Content-Type', rawMime);
    if (declaredLength > 0) res.setHeader('Content-Length', String(declaredLength));
    res.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="${safeName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Swasthya-Hospital-Code', hospitalCode);

    const reader = upstream.body?.getReader();
    if (!reader) {
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.end(buf);
      return { ok: true, contentType: rawMime, bytes: buf.length };
    }

    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > config.fhir.documentMaxBytes) {
        reader.cancel().catch(() => {});
        res.destroy();
        return { ok: false, aborted: true, status: 413, code: 'DOCUMENT_TOO_LARGE', message: errMsg.DOCUMENT_TOO_LARGE };
      }
      res.write(Buffer.from(value));
    }
    res.end();
    return { ok: true, contentType: rawMime, bytes: totalBytes };
  } catch (err) {
    if (res.headersSent) {
      res.destroy(err);
      return { ok: false, aborted: true, status: 502, code: 'STREAM_ERROR', message: errMsg.STREAM_ERROR };
    }
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: false,
      status: 503,
      code: 'HOSPITAL_UNAVAILABLE',
      message: isTimeout
        ? fhirMsg.docTimeout(endpoint.name)
        : fhirMsg.docUnavailable(endpoint.name),
    };
  } finally {
    clearTimeout(timer);
  }
}
