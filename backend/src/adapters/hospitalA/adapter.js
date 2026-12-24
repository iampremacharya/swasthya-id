import { hospitalARecords } from "./localRecords.js";
import { encounterClass, patientReference, patientResource } from "../../fhir/resources.js";
import { validateFhirResource } from "../../fhir/validate.js";

export function mapHospitalARecord(record) {
  const { demoId, patient } = record;
  const subject = patientReference(demoId);
  const resources = [
    patientResource({
      demoId,
      name: { given: [patient.givenName], family: patient.familyName },
      birthDate: patient.dateOfBirth,
    }),
    ...record.outpatientVisits.map((visit) => ({
      resourceType: "Encounter",
      id: visit.visitNumber,
      status: visit.visitStatus,
      class: encounterClass(visit.visitType),
      subject,
      period: { start: visit.visitedAt },
      reasonCode: [{ text: visit.reasonForVisit }],
    })),
    ...record.laboratoryResults.map((result) => ({
      resourceType: "Observation",
      id: result.accessionNumber,
      status: result.resultStatus,
      code: { text: result.testName },
      subject,
      effectiveDateTime: result.collectedAt,
      valueQuantity: { value: result.resultValue, unit: result.resultUnit },
    })),
  ];
  return resources.map(validateFhirResource);
}

export function mapHospitalARecords() {
  return hospitalARecords.flatMap(mapHospitalARecord);
}
