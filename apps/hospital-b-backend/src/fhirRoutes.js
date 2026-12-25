import express from 'express';
import { config } from './config.js';
import { operationOutcome, requireFhirServiceAuth } from './fhirAuth.js';
import { buildContentDisposition, fileExists, openReadStream } from './storage.js';
import {
  getPersonAsPatientFhir,
  getEncountersFhir,
  getConditionsFhir,
  getTestResultsAsObservationsFhir,
  getStudiesAsDiagnosticReportsFhir,
  getMedicationOrdersFhir,
  getAttachmentsAsDocumentReferencesFhir,
  getAttachmentMetadataForPerson,
  getRecordsBundle,
  getEmergencyProfileBundle,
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
          { type: 'AllergyIntolerance', interaction: [{ code: 'search-type' }] },
          { type: 'Procedure', interaction: [{ code: 'search-type' }] },
          { type: 'MedicationStatement', interaction: [{ code: 'search-type' }] },
          { type: 'Observation', interaction: [{ code: 'search-type' }] },
          { type: 'DiagnosticReport', interaction: [{ code: 'search-type' }] },
          { type: 'MedicationRequest', interaction: [{ code: 'search-type' }] },
          { type: 'DocumentReference', interaction: [{ code: 'search-type' }] },
          { type: 'Binary', interaction: [{ code: 'read' }] },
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

fhirRouter.get('/DocumentReference', async (req, res, next) => {
  try {
    const patient = requirePatientParam(req, res);
    if (!patient) return;
    res.json(wrapBundle(await getAttachmentsAsDocumentReferencesFhir(patient, parseDateQuery(req.query))));
  } catch (err) {
    next(err);
  }
});

// Authenticated Binary endpoint scoped strictly by Hospital B person_code (prevents cross-patient access)
fhirRouter.get('/Binary/:docId', async (req, res, next) => {
  try {
    const patient = requirePatientParam(req, res);
    if (!patient) return;
    const docId = req.params.docId;
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(docId)) {
      return res.status(400).json(operationOutcome('error', 'invalid', 'Invalid document identifier.'));
    }

    const doc = await getAttachmentMetadataForPerson(docId, patient);
    if (!doc) {
      return res.status(404).json(operationOutcome('error', 'not-found', `Document ${docId} not found for person ${patient} in Hospital B.`));
    }

    const exists = await fileExists(doc.object_key);
    if (!exists) {
      return res.status(404).json(operationOutcome('error', 'not-found', 'Document metadata exists, but the file is missing from Hospital B storage.'));
    }

    if (req.query.asResource === 'true') {
      const chunks = [];
      for await (const chunk of openReadStream(doc.object_key)) {
        chunks.push(chunk);
      }
      const data = Buffer.concat(chunks);
      return res.json({
        resourceType: 'Binary',
        id: doc.attachment_ref,
        contentType: doc.content_type,
        securityContext: { reference: `Patient/${doc.person_code}` },
        data: data.toString('base64'),
      });
    }

    const download = req.query.download === '1' || req.query.download === 'true';
    res.setHeader('Content-Type', doc.content_type);
    res.setHeader('Content-Length', String(doc.byte_length));
    res.setHeader('Content-Disposition', buildContentDisposition(doc.display_filename, download));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Swasthya-Document-Id', doc.attachment_ref);
    res.setHeader('X-Swasthya-Document-Title', encodeURIComponent(doc.title));
    res.setHeader('X-Swasthya-Filename', encodeURIComponent(doc.display_filename));
    res.setHeader('X-Swasthya-Hospital-Code', config.hospital.code);

    const stream = openReadStream(doc.object_key);
    stream.on('error', (err) => {
      if (!res.headersSent) {
        res.status(500).json(operationOutcome('error', 'exception', 'Failed to read document stream from Hospital B storage.'));
      } else {
        res.destroy(err);
      }
    });
    stream.pipe(res);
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

// Predefined emergency-profile FHIR R4 Bundle (ONLY the 5 approved categories)
fhirRouter.get('/emergency-profile', async (req, res, next) => {
  try {
    const patient = requirePatientParam(req, res);
    if (!patient) return;
    const bundle = await getEmergencyProfileBundle(patient);
    if (!bundle) {
      return res.status(404).json(operationOutcome('error', 'not-found', `Person ${patient} not found in Hospital B.`));
    }
    res.setHeader('Cache-Control', 'private, no-store');
    res.json(bundle);
  } catch (err) {
    next(err);
  }
});
