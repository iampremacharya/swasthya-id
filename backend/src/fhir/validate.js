import Ajv from "ajv";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const schema = require("./schema/fhir-r4.schema.json");
const draft6 = require("ajv/dist/refs/json-schema-draft-06.json");
const schemaId = "urn:swasthya-id:fhir:r4:subset";
const ajv = new Ajv({ strict: false, allErrors: true });
ajv.addMetaSchema(draft6);
ajv.addSchema(schema, schemaId);

const supportedTypes = new Set(["Patient", "Encounter", "Observation", "MedicationRequest"]);
const validators = new Map();
const requiredFields = {
  Patient: ["id", "identifier", "name", "birthDate"],
  Encounter: ["id", "status", "class", "subject"],
  Observation: ["id", "status", "code", "subject", "valueQuantity"],
  MedicationRequest: ["id", "status", "intent", "medicationCodeableConcept", "subject"],
};
const medicationStatuses = new Set([
  "active", "on-hold", "cancelled", "completed", "entered-in-error", "stopped", "draft", "unknown",
]);
const medicationIntents = new Set([
  "proposal", "plan", "order", "original-order", "reflex-order", "filler-order", "instance-order", "option",
]);

// Validates only the resources and fields used by this demo.
export function validateFhirResource(resource) {
  const type = resource?.resourceType;
  if (!supportedTypes.has(type)) throw new Error("Unsupported FHIR resource type.");
  for (const field of requiredFields[type]) {
    if (resource[field] == null || (Array.isArray(resource[field]) && resource[field].length === 0)) {
      throw new Error(`${type} requires ${field} in the demo mapping.`);
    }
  }
  if (typeof resource.id !== "string" || !/^[A-Za-z0-9.-]{1,64}$/.test(resource.id)) {
    throw new Error(`${type} has an invalid id.`);
  }
  if (type !== "Patient" && !/^Patient\/[A-Za-z0-9.-]{1,64}$/.test(resource.subject?.reference ?? "")) {
    throw new Error(`${type} requires a Patient reference in the demo mapping.`);
  }
  if (type === "MedicationRequest" &&
      (!medicationStatuses.has(resource.status) || !medicationIntents.has(resource.intent))) {
    throw new Error("MedicationRequest has an invalid status or intent.");
  }
  if (!validators.has(type)) {
    validators.set(type, ajv.compile({ $ref: `${schemaId}#/definitions/${type}` }));
  }
  const validate = validators.get(type);
  if (!validate(resource)) {
    const issues = validate.errors.map(({ instancePath, keyword }) => `${instancePath || "/"} ${keyword}`);
    throw new Error(`${type} failed R4 schema validation: ${issues.join(", ")}`);
  }
  return resource;
}
