import { findUserById } from "../models/user.model.js";

export async function requireAuth(req, res, next) {
    try {
        // Check whether a session exists
        if (!req.session || !req.session.userId) {
            return res.status(401).json({
                message: "Authentication required"
            });
        }

        // Find the user associated with the session
        const user = await findUserById(req.session.userId);

        if (!user) {
            return res.status(401).json({
                message: "Invalid session"
            });
        }

        // Attach authenticated user to request
        req.user = user;

        next();

    } catch (error) {
        next(error);
    }
}