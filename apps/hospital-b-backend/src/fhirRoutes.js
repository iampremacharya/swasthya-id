import express from 'express';
import { config } from './config.js';
import { operationOutcome, requireFhirServiceAuth } from './fhirAuth.js';
import {
  getPersonAsPatientFhir,
  getEncountersFhir,
  getConditionsFhir,
  getTestResultsAsObservationsFhir,
  getStudiesAsDiagnosticReportsFhir,
  getMedicationOrdersFhir,
  getRecordsBundle,
} from './fhirAdapter.js';

export const fhirRouter = express.Router();

fhirRouter.get('/metadata', (_req, res) => {
  res.json({
    resourceType: 'CapabilityStatement',
    status: 'active',
    kind: 'instance',
    fhirVersion: '4.0.1',
    format: ['json'],
    software: {
      name: `${config.hospital.name} FHIR Adapter B (MVP Subset)`,
      version: '1.0.0',
    },
    implementation: {
      description:
        'Simulated FHIR R4 subset adapter owned by Hospital B HMS. Not formally FHIR conformance validated. Requires authenticated server-to-server requests.',
    },
    rest: [
      {
        mode: 'server',
        resource: [
          { type: 'Patient', interaction: [{ code: 'read' }] },
          { type: 'Encounter', interaction: [{ code: 'search-type' }] },
          { type: 'Condition', interaction: [{ code: 'search-type' }] },
          { type: 'Observation', interaction: [{ code: 'search-type' }] },
          { type: 'DiagnosticReport', interaction: [{ code: 'search-type' }] },
          { type: 'MedicationRequest', interaction: [{ code: 'search-type' }] },
        ],
      },
    ],
  });
});

fhirRouter.use(requireFhirServiceAuth);

function parseDateQuery(query) {
  let dateFrom = query.dateFrom || null;
  let dateTo = query.dateTo || null;
  const dateParams = query.date ? (Array.isArray(query.date) ? query.date : [query.date]) : [];
  for (const d of dateParams) {
    if (typeof d === 'string' && d.startsWith('ge')) dateFrom = d.slice(2, 12);
    if (typeof d === 'string' && d.startsWith('le')) dateTo = d.slice(2, 12);
  }
  const isoDate = /^\d{4}-\d{2}-\d{2}$/;
  return {
    dateFrom: dateFrom && isoDate.test(dateFrom) ? dateFrom : null,
    dateTo: dateTo && isoDate.test(dateTo) ? dateTo : null,
  };
}

function wrapBundle(resources) {
  return {
    resourceType: 'Bundle',
    type: 'searchset',
    timestamp: new Date().toISOString(),
    total: resources.length,
    entry: resources.map((resource) => ({
      fullUrl: `urn:swasthya:${config.hospital.code}:${resource.resourceType}:${resource.id}`,
      resource,
    })),
  };
}

function requirePatientParam(req, res) {
  const patient = req.query.patient;
  if (!patient || typeof patient !== 'string' || !/^[A-Za-z0-9_-]{2,40}$/.test(patient)) {
    res
      .status(400)
      .json(operationOutcome('error', 'required', 'A valid local patient query parameter is required.'));
    return null;
  }
  return patient;
}

fhirRouter.get('/Patient/:personCode', async (req, res, next) => {
  try {
    const id = req.params.personCode;
    if (!/^[A-Za-z0-9_-]{2,40}$/.test(id)) {
      return res.status(400).json(operationOutcome('error', 'invalid', 'Invalid patient identifier.'));
    }
    const resource = await getPersonAsPatientFhir(id);
    if (!resource) {
      return res.status(404).json(operationOutcome('error', 'not-found', `Person ${id} not found in Hospital B.`));
    }
    res.json(resource);
  } catch (err) {
    next(err);
  }
});

fhirRouter.get('/Encounter', async (req, res, next) => {
  try {
    const patient = requirePatientParam(req, res);
    if (!patient) return;
    res.json(wrapBundle(await getEncountersFhir(patient, parseDateQuery(req.query))));
  } catch (err) {
    next(err);
  }
});

fhirRouter.get('/Condition', async (req, res, next) => {
  try {
    const patient = requirePatientParam(req, res);
    if (!patient) return;
    res.json(wrapBundle(await getConditionsFhir(patient, parseDateQuery(req.query))));
  } catch (err) {
    next(err);
  }
});

fhirRouter.get('/Observation', async (req, res, next) => {
  try {
    const patient = requirePatientParam(req, res);
    if (!patient) return;
    res.json(wrapBundle(await getTestResultsAsObservationsFhir(patient, parseDateQuery(req.query))));
  } catch (err) {
    next(err);
  }
});

fhirRouter.get('/DiagnosticReport', async (req, res, next) => {
  try {
    const patient = requirePatientParam(req, res);
    if (!patient) return;
    res.json(wrapBundle(await getStudiesAsDiagnosticReportsFhir(patient, parseDateQuery(req.query))));
  } catch (err) {
    next(err);
  }
});

fhirRouter.get('/MedicationRequest', async (req, res, next) => {
  try {
    const patient = requirePatientParam(req, res);
    if (!patient) return;
    res.json(wrapBundle(await getMedicationOrdersFhir(patient, parseDateQuery(req.query))));
  } catch (err) {
    next(err);
  }
});

fhirRouter.get('/records', async (req, res, next) => {
  try {
    const patient = requirePatientParam(req, res);
    if (!patient) return;
    const rawCats = typeof req.query.categories === 'string' ? req.query.categories : '';
    const categories = rawCats ? rawCats.split(',').map((c) => c.trim().toUpperCase()).filter(Boolean) : [];
    const { dateFrom, dateTo } = parseDateQuery(req.query);
    const bundle = await getRecordsBundle(patient, { categories, dateFrom, dateTo });
    if (!bundle) {
      return res.status(404).json(operationOutcome('error', 'not-found', `Person ${patient} not found in Hospital B.`));
    }
    res.json(bundle);
  } catch (err) {
    next(err);
  }
});
