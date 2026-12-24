import authRoutes from "./routes/auth/auth.routes.js";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import { sessionMiddleware } from "./config/session.js";
import { errorHandler } from "./middleware/error.middleware.js";
const app = express();

app.use(helmet());

app.use(cors({
    origin: "http://localhost:5173",
    credentials: true
}));

app.use(express.json());

// PostgreSQL-backed session management
app.use(sessionMiddleware);
app.use("/api/auth", authRoutes);

app.get("/api/health", (req, res) => {
    res.status(200).json({
        status: "success",
        message: "Swasthya ID backend is running"
    });
});
app.use(errorHandler);
export default app;