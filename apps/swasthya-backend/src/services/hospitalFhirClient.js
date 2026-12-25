import crypto from 'node:crypto';
import { config } from '../config/index.js';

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
}) {
  const endpoint = getHospitalFhirEndpoint(hospitalCode);
  if (!endpoint) {
    return {
      ok: false,
      status: 'NOT_CONFIGURED',
      message: `No FHIR adapter endpoint is configured for ${hospitalCode}.`,
      resources: [],
    };
  }

  if (!endpoint.apiKey) {
    return {
      ok: false,
      status: 'AUTH_NOT_CONFIGURED',
      message: `Server-to-server API key for ${endpoint.name} is not configured.`,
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
        message: 'No matching local patient record found at this hospital.',
        hospitalName: endpoint.name,
        resources: [],
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        status: 'UNAVAILABLE',
        httpStatus: response.status,
        message: `${endpoint.name} FHIR adapter returned HTTP ${response.status}.`,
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
        ? `${endpoint.name} FHIR adapter timed out after ${config.fhir.timeoutMs} ms.`
        : `${endpoint.name} FHIR adapter is currently unreachable.`,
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
}) {
  const endpoint = getHospitalFhirEndpoint(hospitalCode);
  if (!endpoint) {
    return {
      ok: false,
      status: 'NOT_CONFIGURED',
      message: `No FHIR adapter endpoint is configured for ${hospitalCode}.`,
      hospitalName: hospitalCode,
      resources: [],
    };
  }
  if (!endpoint.apiKey) {
    return {
      ok: false,
      status: 'AUTH_NOT_CONFIGURED',
      message: `Server-to-server API key for ${endpoint.name} is not configured.`,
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
        message: 'No matching local patient record found at this hospital.',
        hospitalName: endpoint.name,
        resources: [],
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        status: 'UNAVAILABLE',
        httpStatus: response.status,
        message: `${endpoint.name} is currently unavailable (HTTP ${response.status}). Existing records at this hospital could not be checked.`,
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
        ? `${endpoint.name} timed out after ${config.fhir.timeoutMs} ms. Absence of data here does NOT mean no records exist.`
        : `${endpoint.name} is offline or unreachable. Absence of data here does NOT mean no records exist.`,
      hospitalName: endpoint.name,
      resources: [],
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkHospitalHealth(hospitalCode) {
  const endpoint = getHospitalFhirEndpoint(hospitalCode);
  if (!endpoint) {
    return { status: 'NOT_CONFIGURED', message: 'Hospital endpoint not configured.' };
  }
  const healthUrl = `${endpoint.baseUrl.replace(/\/fhir$/i, '')}/api/health`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.min(config.fhir.timeoutMs, 2500));
  try {
    const res = await fetch(healthUrl, { method: 'GET', signal: controller.signal });
    if (!res.ok) {
      return { status: 'UNAVAILABLE', message: `${endpoint.name} returned HTTP ${res.status}.` };
    }
    return { status: 'ONLINE', message: null };
  } catch (err) {
    return {
      status: 'UNAVAILABLE',
      message:
        err?.name === 'AbortError'
          ? `${endpoint.name} health check timed out.`
          : `${endpoint.name} is currently offline or unreachable.`,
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
}) {
  const endpoint = getHospitalFhirEndpoint(hospitalCode);
  if (!endpoint) {
    return { ok: false, status: 404, code: 'HOSPITAL_NOT_FOUND', message: `Hospital ${hospitalCode} is not configured.` };
  }
  if (!endpoint.apiKey) {
    return { ok: false, status: 503, code: 'AUTH_NOT_CONFIGURED', message: `API key for ${endpoint.name} is not configured.` };
  }
  if (!/^[A-Za-z0-9_-]{3,40}$/.test(String(docId || ''))) {
    return { ok: false, status: 400, code: 'INVALID_DOCUMENT_ID', message: 'Invalid document identifier.' };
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
      return { ok: false, status: 404, code: 'DOCUMENT_NOT_FOUND', message: `Document ${docId} was not found at ${endpoint.name} for this patient.` };
    }
    if (!upstream.ok) {
      return {
        ok: false,
        status: upstream.status === 401 || upstream.status === 403 ? 502 : upstream.status,
        code: 'UPSTREAM_ERROR',
        message: `${endpoint.name} could not serve this document (HTTP ${upstream.status}).`,
      };
    }

    const rawMime = (upstream.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_PROXY_MIMES.has(rawMime)) {
      return { ok: false, status: 415, code: 'UNSUPPORTED_CONTENT_TYPE', message: 'Hospital returned an unsupported document content type.' };
    }

    const declaredLength = Number(upstream.headers.get('content-length') || 0);
    if (declaredLength > config.fhir.documentMaxBytes) {
      return { ok: false, status: 413, code: 'DOCUMENT_TOO_LARGE', message: 'Document exceeds central proxy streaming size limit.' };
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
        return { ok: false, aborted: true, status: 413, code: 'DOCUMENT_TOO_LARGE', message: 'Document exceeded streaming limit.' };
      }
      res.write(Buffer.from(value));
    }
    res.end();
    return { ok: true, contentType: rawMime, bytes: totalBytes };
  } catch (err) {
    if (res.headersSent) {
      res.destroy(err);
      return { ok: false, aborted: true, status: 502, code: 'STREAM_ERROR', message: 'Stream interrupted.' };
    }
    const isTimeout = err?.name === 'AbortError';
    return {
      ok: false,
      status: 503,
      code: 'HOSPITAL_UNAVAILABLE',
      message: isTimeout
        ? `${endpoint.name} timed out while retrieving the document.`
        : `${endpoint.name} is currently unavailable. Please retry when the hospital comes back online.`,
    };
  } finally {
    clearTimeout(timer);
  }
}
