// Deterministic synthetic seed for swasthya_id database.
// ALL DATA IS SYNTHETIC / DEMO ONLY.

export async function seedSwasthyaId(client, { hashPassword }) {
  const demoPassword = process.env.DEMO_SEED_PASSWORD || 'SwasthyaDemo!2026';
  const passwordHash = hashPassword(demoPassword);

  const hospitalAUrl = process.env.HOSPITAL_A_FHIR_BASE_URL || 'http://localhost:4101/fhir';
  const hospitalBUrl = process.env.HOSPITAL_B_FHIR_BASE_URL || 'http://localhost:4102/fhir';

  // 1. Hospitals registry
  const hospitals = [
    {
      code: 'hospital-a',
      name: 'Dhading Valley General Hospital',
      city: 'Dhading Besi',
      district: 'Dhading',
      fhir_base_url: hospitalAUrl,
    },
    {
      code: 'hospital-b',
      name: 'Kathmandu Metro Care Hospital',
      city: 'Kathmandu',
      district: 'Kathmandu',
      fhir_base_url: hospitalBUrl,
    },
  ];

  const hospitalIds = {};
  for (const h of hospitals) {
    const res = await client.query(
      `INSERT INTO hospitals (code, name, city, district, integration_mode, fhir_base_url, status)
       VALUES ($1, $2, $3, $4, 'SIMULATED_FHIR_HTTP', $5, 'ACTIVE')
       ON CONFLICT (code) DO UPDATE SET
         name = EXCLUDED.name,
         city = EXCLUDED.city,
         district = EXCLUDED.district,
         fhir_base_url = EXCLUDED.fhir_base_url,
         status = 'ACTIVE',
         updated_at = NOW()
       RETURNING id`,
      [h.code, h.name, h.city, h.district, h.fhir_base_url]
    );
    hospitalIds[h.code] = res.rows[0].id;
  }

  // Helper to upsert user
  async function upsertUser(email, role, isActive = true) {
    const res = await client.query(
      `INSERT INTO users (email, password_hash, role, is_active)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE SET
         password_hash = EXCLUDED.password_hash,
         role = EXCLUDED.role,
         is_active = EXCLUDED.is_active,
         updated_at = NOW()
       RETURNING id`,
      [email.toLowerCase(), passwordHash, role, isActive]
    );
    return res.rows[0].id;
  }

  // 2. Synthetic Patients (SW-10001..SW-10004)
  const patients = [
    {
      email: 'aarav.patient@demo.swasthya.test',
      swasthya_id: 'SW-10001',
      full_name: 'Aarav Shrestha (Synthetic)',
      date_of_birth: '1991-05-14',
      gender: 'MALE',
      phone: '+977-9801003210',
      address: 'Nilkantha-3, Dhading Besi (Currently in Kathmandu)',
      blood_group: 'O+',
      emergency_contact: 'Sunita Shrestha (+977-9801003211)',
      mappings: [
        { hospital: 'hospital-a', external_id: 'HA-204' },
        { hospital: 'hospital-b', external_id: 'HB-871' },
      ],
    },
    {
      email: 'sita.patient@demo.swasthya.test',
      swasthya_id: 'SW-10002',
      full_name: 'Sita Gurung (Synthetic)',
      date_of_birth: '1986-11-02',
      gender: 'FEMALE',
      phone: '+977-9802004410',
      address: 'Benighat Rorang-5, Dhading',
      blood_group: 'A+',
      emergency_contact: 'Prem Gurung (+977-9802004411)',
      mappings: [{ hospital: 'hospital-a', external_id: 'HA-209' }],
    },
    {
      email: 'bikram.patient@demo.swasthya.test',
      swasthya_id: 'SW-10003',
      full_name: 'Bikram Rai (Synthetic)',
      date_of_birth: '1978-03-22',
      gender: 'MALE',
      phone: '+977-9803005520',
      address: 'Lazimpat-2, Kathmandu',
      blood_group: 'B+',
      emergency_contact: 'Kala Rai (+977-9803005521)',
      mappings: [{ hospital: 'hospital-b', external_id: 'HB-904' }],
    },
    {
      email: 'maya.patient@demo.swasthya.test',
      swasthya_id: 'SW-10004',
      full_name: 'Maya Tamang (Synthetic)',
      date_of_birth: '1995-08-19',
      gender: 'FEMALE',
      phone: '+977-9804006630',
      address: 'Gajuri-1, Dhading',
      blood_group: 'AB+',
      emergency_contact: 'Rajan Tamang (+977-9804006631)',
      mappings: [
        { hospital: 'hospital-a', external_id: 'HA-215' },
        { hospital: 'hospital-b', external_id: 'HB-918' },
      ],
    },
  ];

  const patientIds = {};
  for (const p of patients) {
    const userId = await upsertUser(p.email, 'PATIENT', true);
    const pRes = await client.query(
      `INSERT INTO patients (user_id, swasthya_id, full_name, date_of_birth, gender, phone, address, blood_group, emergency_contact)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (swasthya_id) DO UPDATE SET
         full_name = EXCLUDED.full_name,
         date_of_birth = EXCLUDED.date_of_birth,
         gender = EXCLUDED.gender,
         phone = EXCLUDED.phone,
         address = EXCLUDED.address,
         blood_group = EXCLUDED.blood_group,
         emergency_contact = EXCLUDED.emergency_contact,
         updated_at = NOW()
       RETURNING id`,
      [userId, p.swasthya_id, p.full_name, p.date_of_birth, p.gender, p.phone, p.address, p.blood_group, p.emergency_contact]
    );
    const patientId = pRes.rows[0].id;
    patientIds[p.swasthya_id] = patientId;

    for (const m of p.mappings) {
      await client.query(
        `INSERT INTO patient_hospital_mappings (patient_id, hospital_id, external_patient_id, mapping_status, verified_at)
         VALUES ($1, $2, $3, 'VERIFIED', NOW())
         ON CONFLICT (patient_id, hospital_id) DO UPDATE SET
           external_patient_id = EXCLUDED.external_patient_id,
           mapping_status = 'VERIFIED',
           verified_at = NOW(),
           updated_at = NOW()`,
        [patientId, hospitalIds[m.hospital], m.external_id]
      );
    }
  }

  // 3. Synthetic Providers (one at Hospital A, one at Hospital B)
  const providers = [
    {
      email: 'dr.bhattarai@hospital-a.demo.swasthya.test',
      provider_code: 'DR-A01',
      hospital: 'hospital-a',
      full_name: 'Dr. Ramesh Bhattarai (Synthetic)',
      specialty: 'Internal Medicine',
      license_number: 'SYN-NMC-A1042',
      clinical_role: 'DOCTOR',
      hms_identifier: 'dr.bhattarai',
    },
    {
      email: 'dr.adhiraj@hospital-b.demo.swasthya.test',
      provider_code: 'DR-B01',
      hospital: 'hospital-b',
      full_name: 'Dr. Priya Adhikari (Synthetic)',
      specialty: 'Emergency & Internal Medicine',
      license_number: 'SYN-NMC-B2088',
      clinical_role: 'PHYSICIAN',
      hms_identifier: 'dr.adhikari@kmch.demo',
    },
  ];

  for (const pr of providers) {
    const userId = await upsertUser(pr.email, 'PROVIDER', true);
    await client.query(
      `INSERT INTO providers (user_id, hospital_id, provider_code, full_name, specialty, license_number, is_active, clinical_role, emergency_access_enabled, hms_identifier)
       VALUES ($1, $2, $3, $4, $5, $6, TRUE, $7, TRUE, $8)
       ON CONFLICT (provider_code) DO UPDATE SET
         hospital_id = EXCLUDED.hospital_id,
         full_name = EXCLUDED.full_name,
         specialty = EXCLUDED.specialty,
         clinical_role = EXCLUDED.clinical_role,
         hms_identifier = EXCLUDED.hms_identifier,
         is_active = TRUE,
         updated_at = NOW()`,
      [userId, hospitalIds[pr.hospital], pr.provider_code, pr.full_name, pr.specialty, pr.license_number, pr.clinical_role, pr.hms_identifier]
    );
  }

  // 4. Platform-originated Records (owned by Swasthya ID database)
  const platformRecords = [
    {
      swasthya_id: 'SW-10001',
      local_record_id: 'SWREC-1001',
      resource_type: 'Observation',
      category: 'LAB_REPORT',
      code: 'SYN-HOME-BP',
      display: 'Home Blood Pressure Log (Self-Reported)',
      effective_date: '2026-12-18T08:15:00Z',
      status: 'final',
      value: '134/86',
      unit: 'mmHg',
      summary: 'Patient-logged morning seated reading from home digital cuff.',
      performer: 'Patient Self-Log (Swasthya ID Wallet)',
    },
    {
      swasthya_id: 'SW-10001',
      local_record_id: 'SWREC-1002',
      resource_type: 'Condition',
      category: 'DIAGNOSIS',
      code: 'SYN-ALLERGY-PEN',
      display: 'Documented Drug Intolerance: Mild Penicillin Rash (Synthetic)',
      effective_date: '2026-04-10T09:00:00Z',
      status: 'active',
      value: 'Moderate',
      unit: null,
      summary: 'Reported to Swasthya ID personal health wallet for cross-hospital awareness.',
      performer: 'Swasthya ID Patient Wallet',
    },
    {
      swasthya_id: 'SW-10001',
      local_record_id: 'SWREC-1003',
      resource_type: 'DiagnosticReport',
      category: 'DIAGNOSTIC_REPORT',
      code: 'SYN-VACC-SUM',
      display: 'Personal Immunization Summary Card (Synthetic)',
      effective_date: '2026-01-12T10:30:00Z',
      status: 'final',
      value: 'Up to date',
      unit: null,
      summary: 'Influenza seasonal booster and Tetanus booster recorded in patient wallet.',
      performer: 'Swasthya ID Platform Summary',
    },
    {
      swasthya_id: 'SW-10002',
      local_record_id: 'SWREC-2001',
      resource_type: 'Observation',
      category: 'LAB_REPORT',
      code: 'SYN-HOME-GLUC',
      display: 'Fasting Capillary Glucose (Self-Log)',
      effective_date: '2026-12-15T06:45:00Z',
      status: 'final',
      value: '108',
      unit: 'mg/dL',
      summary: 'Recorded using personal glucometer prior to breakfast.',
      performer: 'Patient Self-Log (Swasthya ID Wallet)',
    },
    {
      swasthya_id: 'SW-10003',
      local_record_id: 'SWREC-3001',
      resource_type: 'Observation',
      category: 'LAB_REPORT',
      code: 'SYN-HOME-SPO2',
      display: 'Resting Oxygen Saturation (Self-Log)',
      effective_date: '2026-12-19T19:00:00Z',
      status: 'final',
      value: '97',
      unit: '%',
      summary: 'Pulse oximeter home reading during evening rest.',
      performer: 'Patient Self-Log (Swasthya ID Wallet)',
    },
    {
      swasthya_id: 'SW-10004',
      local_record_id: 'SWREC-4001',
      resource_type: 'Encounter',
      category: 'ENCOUNTER',
      code: 'SYN-TELE-CHECKIN',
      display: 'Annual Wellness Check-in Summary',
      effective_date: '2026-11-28T11:00:00Z',
      status: 'finished',
      value: 'Completed',
      unit: null,
      summary: 'Tele-triage preventive care review stored in Swasthya ID wallet.',
      performer: 'Swasthya ID Care Coordination (Demo)',
    },
  ];

  for (const r of platformRecords) {
    await client.query(
      `INSERT INTO platform_records (
        patient_id, local_record_id, resource_type, category, code, code_system,
        display, effective_date, status, value, unit, summary, performer, raw_payload
      ) VALUES ($1,$2,$3,$4,$5,'urn:swasthya:synthetic-demo',$6,$7,$8,$9,$10,$11,$12,$13)
      ON CONFLICT (local_record_id) DO UPDATE SET
        display = EXCLUDED.display,
        effective_date = EXCLUDED.effective_date,
        value = EXCLUDED.value,
        unit = EXCLUDED.unit,
        summary = EXCLUDED.summary`,
      [
        patientIds[r.swasthya_id],
        r.local_record_id,
        r.resource_type,
        r.category,
        r.code,
        r.display,
        r.effective_date,
        r.status,
        r.value,
        r.unit,
        r.summary,
        r.performer,
        JSON.stringify({ synthetic: true, origin: 'swasthya_id' }),
      ]
    );
  }
}
