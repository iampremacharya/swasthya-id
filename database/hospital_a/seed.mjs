// Deterministic synthetic seed for swasthya_hospital_a database.
// Organization: Dhading Valley General Hospital
// ALL DATA IS SYNTHETIC / DEMO ONLY.

export async function seedHospitalA(client, { hashPassword }) {
  const staffPass = process.env.HOSPITAL_A_STAFF_PASSWORD || 'HospitalADemo!2026';
  const passHash = hashPassword(staffPass);

  await client.query(
    `INSERT INTO staff_users (username, password_hash, full_name, role, department, active)
     VALUES
       ('dr.bhattarai', $1, 'Dr. Ramesh Bhattarai', 'DOCTOR', 'Internal Medicine', TRUE),
       ('lab.karki', $1, 'Anju Karki', 'LAB_TECH', 'Pathology Lab', TRUE)
     ON CONFLICT (username) DO UPDATE SET
       password_hash = EXCLUDED.password_hash,
       full_name = EXCLUDED.full_name,
       active = TRUE`,
    [passHash]
  );

  // Patients in Hospital A schema (patient_master)
  const patients = [
    ['HA-204', 'Aarav Shrestha', '1991-05-14', 'M', '+977-9801003210', 'Dhading', 'Nilkantha-3', 'O+', 'Mild penicillin rash reported'],
    ['HA-209', 'Sita Gurung', '1986-11-02', 'F', '+977-9802004410', 'Dhading', 'Benighat Rorang-5', 'A+', 'None known'],
    ['HA-215', 'Maya Tamang', '1995-08-19', 'F', '+977-9804006630', 'Dhading', 'Gajuri-1', 'AB+', 'Dust allergy'],
  ];

  for (const p of patients) {
    await client.query(
      `INSERT INTO patient_master
        (local_patient_id, full_name, dob, sex, phone_number, district, municipality, blood_type, allergies_text)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (local_patient_id) DO UPDATE SET
         full_name = EXCLUDED.full_name,
         phone_number = EXCLUDED.phone_number,
         allergies_text = EXCLUDED.allergies_text`,
      p
    );
  }

  // Visit history
  const visits = [
    ['HA-V-1001', 'HA-204', '2026-08-12T09:30:00Z', 'General Medicine', 'Dr. Ramesh Bhattarai', 'OPD', 'Elevated blood pressure during routine screening', 'Started lifestyle guidance and low-dose antihypertensive. Follow-up in 4 weeks.', 'COMPLETED'],
    ['HA-V-1002', 'HA-204', '2026-11-04T14:15:00Z', 'Emergency', 'Dr. Ramesh Bhattarai', 'EMERGENCY', 'Acute fever, retro-orbital pain, fatigue (3 days)', 'Suspected viral febrile illness; dengue panel ordered, IV hydration given, discharged stable.', 'DISCHARGED_STABLE'],
    ['HA-V-1003', 'HA-209', '2026-10-18T10:00:00Z', 'Internal Medicine', 'Dr. Ramesh Bhattarai', 'OPD', 'Excessive thirst and fatigue', 'Ordered fasting blood sugar and HbA1c screening.', 'COMPLETED'],
    ['HA-V-1004', 'HA-215', '2026-09-25T11:20:00Z', 'Pulmonology', 'Dr. Ramesh Bhattarai', 'OPD', 'Intermittent dry cough and wheezing', 'Mild seasonal bronchial hyperreactivity; inhaler prescribed.', 'COMPLETED'],
  ];

  for (const v of visits) {
    await client.query(
      `INSERT INTO visit_history
        (visit_id, local_patient_id, visit_date, dept_name, attending_doctor, visit_type, chief_complaint, clinical_notes, discharge_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (visit_id) DO UPDATE SET
         clinical_notes = EXCLUDED.clinical_notes,
         discharge_status = EXCLUDED.discharge_status`,
      v
    );
  }

  // Diagnoses
  const diagnoses = [
    ['HA-D-201', 'HA-204', 'HA-V-1001', 'SYN-HA-HTN1', 'Essential Hypertension Stage 1 (Synthetic)', 'MODERATE', 'active', '2026-08-12', 'Two consecutive readings above 140/90 mmHg.', 'Dr. Ramesh Bhattarai'],
    ['HA-D-202', 'HA-204', 'HA-V-1002', 'SYN-HA-DFEV', 'Dengue Fever without Warning Signs (Synthetic)', 'MODERATE', 'resolved', '2026-11-04', 'Recovered after 6 days of supportive fluid therapy.', 'Dr. Ramesh Bhattarai'],
    ['HA-D-203', 'HA-209', 'HA-V-1003', 'SYN-HA-PREDIAB', 'Impaired Fasting Glucose (Synthetic)', 'MILD', 'active', '2026-10-18', 'Dietary and exercise counseling provided.', 'Dr. Ramesh Bhattarai'],
    ['HA-D-204', 'HA-215', 'HA-V-1004', 'SYN-HA-ASTH1', 'Mild Intermittent Asthma (Synthetic)', 'MILD', 'active', '2026-09-25', 'Triggered by seasonal dust exposure.', 'Dr. Ramesh Bhattarai'],
  ];

  for (const d of diagnoses) {
    await client.query(
      `INSERT INTO diagnosis_records
        (diag_id, local_patient_id, visit_id, diagnosis_code, diagnosis_title, severity, clinical_status, diagnosed_date, notes, recorded_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (diag_id) DO UPDATE SET
         diagnosis_title = EXCLUDED.diagnosis_title,
         clinical_status = EXCLUDED.clinical_status`,
      d
    );
  }

  // Lab reports
  const labs = [
    ['HA-L-301', 'HA-204', 'HA-V-1002', 'SYN-CBC-HGB', 'Hemoglobin', 13.4, null, 'g/dL', '13.0 - 17.5', 'NORMAL', '2026-11-04T15:10:00Z', 'Anju Karki', 'final'],
    ['HA-L-302', 'HA-204', 'HA-V-1002', 'SYN-CBC-PLT', 'Platelet Count', 112.0, null, '10^3/uL', '150 - 400', 'LOW', '2026-11-04T15:10:00Z', 'Anju Karki', 'final'],
    ['HA-L-303', 'HA-204', 'HA-V-1001', 'SYN-LIP-LDL', 'LDL Cholesterol', 142.0, null, 'mg/dL', '< 100', 'HIGH', '2026-08-12T11:00:00Z', 'Anju Karki', 'final'],
    ['HA-L-304', 'HA-204', 'HA-V-1002', 'SYN-DEN-NS1', 'Dengue NS1 Antigen', null, 'Reactive', 'qualitative', 'Non-reactive', 'ABNORMAL', '2026-11-04T15:40:00Z', 'Anju Karki', 'final'],
    ['HA-L-305', 'HA-209', 'HA-V-1003', 'SYN-MET-FBS', 'Fasting Blood Glucose', 116.0, null, 'mg/dL', '70 - 99', 'HIGH', '2026-10-18T11:30:00Z', 'Anju Karki', 'final'],
    ['HA-L-306', 'HA-215', 'HA-V-1004', 'SYN-CBC-EOS', 'Eosinophil Count', 6.8, null, '%', '1.0 - 4.0', 'HIGH', '2026-09-25T12:15:00Z', 'Anju Karki', 'final'],
  ];

  for (const l of labs) {
    await client.query(
      `INSERT INTO lab_reports
        (lab_id, local_patient_id, visit_id, test_code, test_name, result_numeric, result_text, result_unit, reference_range, abnormal_flag, collected_at, verified_by, report_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       ON CONFLICT (lab_id) DO UPDATE SET
         result_numeric = EXCLUDED.result_numeric,
         result_text = EXCLUDED.result_text,
         abnormal_flag = EXCLUDED.abnormal_flag`,
      l
    );
  }

  // Imaging diagnostics
  const imaging = [
    ['HA-I-401', 'HA-204', 'HA-V-1002', 'X-RAY', 'SYN-IMG-CXR', 'Chest X-Ray (PA View)', 'Clear lung fields bilaterally. Normal cardiothoracic ratio. No pleural effusion.', 'No acute cardiopulmonary abnormality.', '2026-11-04T16:20:00Z', 'Dr. Suman Paudel', 'final'],
    ['HA-I-402', 'HA-204', 'HA-V-1001', 'ULTRASOUND', 'SYN-IMG-ABD', 'Abdominal Ultrasound', 'Normal liver parenchyma and spleen size. No free fluid.', 'Unremarkable abdominal ultrasound.', '2026-08-12T13:00:00Z', 'Dr. Suman Paudel', 'final'],
    ['HA-I-403', 'HA-215', 'HA-V-1004', 'SPIROMETRY', 'SYN-IMG-PFT', 'Pulmonary Function Spirometry', 'Mild reversible airflow limitation; FEV1/FVC 72% pre-bronchodilator, improved post-salbutamol.', 'Consistent with mild intermittent asthma.', '2026-09-25T13:30:00Z', 'Dr. Suman Paudel', 'final'],
  ];

  for (const img of imaging) {
    await client.query(
      `INSERT INTO imaging_diagnostics
        (report_id, local_patient_id, visit_id, modality, study_code, study_title, findings, impression, performed_at, radiologist_name, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (report_id) DO UPDATE SET
         impression = EXCLUDED.impression,
         findings = EXCLUDED.findings`,
      img
    );
  }

  // Prescriptions
  const rxs = [
    ['HA-RX-501', 'HA-204', 'HA-V-1001', 'SYN-DRUG-AML5', 'Amlodipine 5 mg Tablet', '5 mg', 'Once daily', 'Oral', 90, 'Take in the morning with water. Monitor BP twice weekly.', '2026-08-12T10:15:00Z', 'Dr. Ramesh Bhattarai', 'active'],
    ['HA-RX-502', 'HA-204', 'HA-V-1002', 'SYN-DRUG-PCM500', 'Paracetamol 500 mg Tablet', '500 mg', 'Every 6 hours PRN fever', 'Oral', 5, 'Avoid NSAIDs/aspirin until platelet count normalizes.', '2026-11-04T17:00:00Z', 'Dr. Ramesh Bhattarai', 'completed'],
    ['HA-RX-503', 'HA-209', 'HA-V-1003', 'SYN-DRUG-VITD', 'Cholecalciferol 1000 IU', '1000 IU', 'Once daily', 'Oral', 60, 'Take after dinner.', '2026-10-18T10:40:00Z', 'Dr. Ramesh Bhattarai', 'active'],
    ['HA-RX-504', 'HA-215', 'HA-V-1004', 'SYN-DRUG-SALB', 'Salbutamol MDI 100 mcg', '2 puffs', 'As needed for wheezing', 'Inhalation', 30, 'Rinse mouth after use if combined with controller.', '2026-09-25T12:00:00Z', 'Dr. Ramesh Bhattarai', 'active'],
  ];

  for (const rx of rxs) {
    await client.query(
      `INSERT INTO prescriptions
        (rx_id, local_patient_id, visit_id, drug_code, drug_name, dosage, frequency, route, duration_days, instructions, prescribed_on, prescribed_by, rx_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       ON CONFLICT (rx_id) DO UPDATE SET
         instructions = EXCLUDED.instructions,
         rx_status = EXCLUDED.rx_status`,
      rx
    );
  }
}
