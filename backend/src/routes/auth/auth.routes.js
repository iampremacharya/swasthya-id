import express from "express";
import { login } from "../../controllers/auth/login.controller.js";
import { requireAuth } from "../../middleware/auth.middleware.js";
import { logout } from "../../controllers/auth/logout.controller.js";
import { requireRole } from "../../middleware/role.middleware.js";
const router = express.Router();

router.post("/login", login);

router.get("/session", requireAuth, (req, res) => {
    res.status(200).json({
        authenticated: true,
        user: {
            id: req.user.id,
            username: req.user.username,
            role: req.user.role,
            patientId: req.user.patient_id,
            hospitalId: req.user.hospital_id
        }
    });
});
router.post("/logout", requireAuth, logout);

export default router;