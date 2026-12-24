import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { pool } from "./database.js";
import { env } from "./env.js";

const PgSessionStore = connectPgSimple(session);

export const sessionMiddleware = session({
    store: new PgSessionStore({
        pool: pool,
        tableName: "user_sessions",
        createTableIfMissing: true
    }),

    secret: env.sessionSecret,

    resave: false,
    saveUninitialized: false,

    cookie: {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 1000 * 60 * 60 * 8
    }
});