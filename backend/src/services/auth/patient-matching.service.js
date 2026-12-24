import { findPatientByDemoId } from "../../models/patient.model.js";

export async function matchPatientByDemoId(demoId) {
    if (!demoId || typeof demoId !== "string") {
        return null;
    }

    const normalizedDemoId = demoId.trim().toUpperCase();

    return await findPatientByDemoId(normalizedDemoId);
}