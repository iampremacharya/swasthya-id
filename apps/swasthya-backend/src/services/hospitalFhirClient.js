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
