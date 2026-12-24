// Fictional source records for the Hospital A demo adapter.
// These values are synthetic and are not connected to a real provider.
export const hospitalARecords = [
  {
    registrationNumber: "A-REG-1042",
    demoId: "DEMO-NHI-0001",
    patient: {
      givenName: "Mira",
      familyName: "Sample",
      dateOfBirth: "1994-03-12",
      sex: "female",
    },
    outpatientVisits: [
      {
        visitNumber: "A-VIS-260514",
        visitedAt: "2026-05-14T09:30:00+05:45",
        visitType: "outpatient",
        visitStatus: "finished",
        department: "General Medicine",
        reasonForVisit: "Fictional seasonal cough",
        clinicianName: "Dr. Tara Example",
        assessment: "Mild symptoms; routine follow-up advised.",
      },
    ],
    laboratoryResults: [
      {
        accessionNumber: "A-LAB-260514-08",
        testName: "Hemoglobin",
        resultValue: 12.8,
        resultUnit: "g/dL",
        resultStatus: "final",
        collectedAt: "2026-05-14T09:45:00+05:45",
      },
    ],
  },
];
