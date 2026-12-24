import { findUserByUsername } from "../../models/user.model.js";
import { comparePassword } from "./password.service.js";

export async function authenticateUser(username, password) {
    // Find account
    const user = await findUserByUsername(username);

    // Reject if account doesn't exist
    if (!user) {
        return null;
    }

    // Verify password
    const isPasswordValid = await comparePassword(
        password,
        user.password_hash
    );

    if (!isPasswordValid) {
        return null;
    }

    // Return safe user information
    return {
        id: user.id,
        username: user.username,
        role: user.role,
        patientId: user.patient_id,
        hospitalId: user.hospital_id
    };
}