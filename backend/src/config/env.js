import dotenv from "dotenv";

dotenv.config();

const requiredVariables = ["DATABASE_URL", "SESSION_SECRET"];

for (const variable of requiredVariables) {
    if (!process.env[variable]) {
        throw new Error(`Missing environment variable: ${variable}`);
    }
}

export const env = {
    port: process.env.PORT || 3000,
    databaseUrl: process.env.DATABASE_URL,
    sessionSecret: process.env.SESSION_SECRET
};