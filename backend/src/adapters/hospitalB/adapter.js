import { hospitalBRecords } from "./localRecords.js";
import { encounterClass, patientReference, patientResource } from "../../fhir/resources.js";
import { validateFhirResource } from "../../fhir/validate.js";

export function mapHospitalBRecord(record) {
  const { demoId, demographics } = record;
  const subject = patientReference(demoId);
  const gender = { F: "female", M: "male", O: "other", U: "unknown" }[demographics.genderAtRegistration];
  if (!gender) throw new Error("Unsupported Hospital B registration gender.");
  const resources = [
    patientResource({
      demoId,
      name: { text: demographics.displayName },
      birthDate: demographics.birthDate,
      gender,
    }),
    ...record.encounters.map((encounter) => ({
      resourceType: "Encounter",
      id: encounter.encounterCode,
      status: encounter.encounterStatus,
      class: encounterClass(encounter.encounterType),
      subject,
      period: { start: encounter.encounterDate },
      reasonCode: [{ text: encounter.chiefComplaint }],
    })),
    ...record.medicationOrders.map((order) => ({
      resourceType: "MedicationRequest",
      id: order.orderCode,
      status: order.orderStatus,
      intent: order.intent,
      medicationCodeableConcept: { text: order.itemDisplay },
      subject,
      authoredOn: order.orderedOn,
    })),
  ];
  return resources.map(validateFhirResource);
}

export function mapHospitalBRecords() {
  return hospitalBRecords.flatMap(mapHospitalBRecord);
}
