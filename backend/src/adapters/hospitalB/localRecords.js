// Fictional source records for the Hospital B demo adapter.
// These values are synthetic and are not connected to a real provider.
export const hospitalBRecords = [
  {
    uhid: "B-88310",
    demoId: "DEMO-NHI-0001",
    demographics: {
      displayName: "Mira Sample",
      birthDate: "1994-03-12",
      genderAtRegistration: "F",
    },
    encounters: [
      {
        encounterCode: "B-OPD-7716",
        encounterDate: "2026-06-02",
        encounterType: "outpatient",
        encounterStatus: "finished",
        clinicCode: "OPD-GEN",
        chiefComplaint: "Follow-up after cough resolved",
        clinician: "Dr. Nabin Example",
        noteText: "Synthetic follow-up record; patient reports improvement.",
      },
    ],
    medicationOrders: [
      {
        orderCode: "B-RX-21904",
        itemDisplay: "Example saline lozenge",
        orderStatus: "completed",
        intent: "order",
        orderedOn: "2026-06-02",
      },
    ],
  },
];
