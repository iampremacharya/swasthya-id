import app from "./app.js";
import { env } from "./config/env.js";
import { testDatabaseConnection } from "./config/database.js";

async function startServer() {
    try {
        // Check PostgreSQL connection first
        await testDatabaseConnection();

        // Start Express server
        app.listen(env.port, () => {
            console.log(`Swasthya ID server running on port ${env.port}`);
        });

    } catch (error) {
        console.error("Failed to start server:", error.message);
        process.exit(1);
    }
}

startServer();