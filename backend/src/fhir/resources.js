function patientResourceId(demoId) {
  if (typeof demoId !== "string" || !/^DEMO-NHI-\d{4}$/.test(demoId)) {
    throw new Error("Expected a fictional DEMO-NHI identifier.");
  }
  return demoId.toLowerCase();
}

export function patientResource({ demoId, name, birthDate, gender }) {
  return {
    resourceType: "Patient",
    id: patientResourceId(demoId),
    identifier: [{ value: demoId }],
    name: [name],
    birthDate,
    ...(gender ? { gender } : {}),
  };
}

export function patientReference(demoId) {
  return { reference: `Patient/${patientResourceId(demoId)}` };
}

export function encounterClass(localType) {
  if (localType !== "outpatient") throw new Error("Unsupported local encounter type.");
  return { system: "http://terminology.hl7.org/CodeSystem/v3-ActCode", code: "AMB", display: "ambulatory" };
}
