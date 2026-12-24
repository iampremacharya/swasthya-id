
import { pool } from "../config/database.js";

import {
    createUser,
    findUserByUsername
} from "../models/user.model.js";

import { hashPassword } from "../services/auth/password.service.js";

import { findPatientByDemoId } from "../models/patient.model.js";
import { findHospitalByCode } from "../models/hospital.model.js";

async function seedDemoUsers() {
    try {
        // Find existing demo patient and hospital
        const patient = await findPatientByDemoId("DEMO-NHI-0001");
        const hospital = await findHospitalByCode("KDH001");

        if (!patient || !hospital) {
            throw new Error("Demo patient or hospital not found");
        }

        // Check whether demo accounts already exist
        const existingPatientUser = await findUserByUsername("demo_patient");
        const existingDoctorUser = await findUserByUsername("demo_doctor");

        if (existingPatientUser || existingDoctorUser) {
            throw new Error("Demo users already exist. Skipping seed.");
        }

        // Hash passwords
        const patientHash = await hashPassword("PatientDemo123!");
        const doctorHash = await hashPassword("DoctorDemo123!");

        // Create patient account
        const patientUser = await createUser({
            username: "demo_patient",
            passwordHash: patientHash,
            role: "patient",
            patientId: patient.id
        });

        // Create doctor account
        const doctorUser = await createUser({
            username: "demo_doctor",
            passwordHash: doctorHash,
            role: "doctor",
            hospitalId: hospital.id
        });

        console.log("Demo users created successfully!");
        console.log(patientUser.username, patientUser.role);
        console.log(doctorUser.username, doctorUser.role);

    } catch (error) {
        console.error("Seeding failed:", error.message);
        process.exitCode = 1;

    } finally {
        await pool.end();
    }
}

seedDemoUsers();
