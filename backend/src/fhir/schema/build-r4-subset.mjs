// Usage: node build-r4-subset.mjs <HL7 fhir.schema.json> <output.json>
// Source: https://hl7.org/fhir/R4/fhir.schema.json.zip
import { readFile, writeFile } from "node:fs/promises";

const [, , input, output] = process.argv;
if (!input || !output) throw new Error("Provide input and output schema paths.");

const source = JSON.parse(await readFile(input, "utf8"));
const resourceTypes = ["Patient", "Encounter", "Observation", "MedicationRequest"];
// This demo does not support contained resources. Excluding them keeps the
// dependency set small and makes unsupported contained resources fail validation.
for (const definition of Object.values(source.definitions)) {
  if (definition.properties) delete definition.properties.contained;
}

const definitions = {};
function visit(value) {
  if (!value || typeof value !== "object") return;
  if (typeof value.$ref === "string" && value.$ref.startsWith("#/definitions/")) {
    include(value.$ref.slice("#/definitions/".length));
  }
  for (const child of Object.values(value)) visit(child);
}
function include(name) {
  if (definitions[name]) return;
  if (!source.definitions[name]) throw new Error(`Missing definition ${name}`);
  definitions[name] = source.definitions[name];
  visit(definitions[name]);
}
for (const type of resourceTypes) include(type);

function removeDescriptions(value) {
  if (!value || typeof value !== "object") return;
  if (typeof value.description === "string") delete value.description;
  for (const child of Object.values(value)) removeDescriptions(child);
}
removeDescriptions(definitions);
const subset = {
  $schema: source.$schema,
  description: "Derived from HL7 FHIR R4 4.0.1 JSON Schema. Supports four resource types without contained resources.",
  oneOf: resourceTypes.map((type) => ({ $ref: `#/definitions/${type}` })),
  definitions,
};
await writeFile(output, `${JSON.stringify(subset, null, 2)}\n`);
