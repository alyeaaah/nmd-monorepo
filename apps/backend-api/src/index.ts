/**
 * Vercel Functions entrypoint.
 *
 * Vercel's Express auto-detection recognises `index.ts` under `src/` and
 * serves the whole app as a single serverless function, passing every request
 * through Express's own router (no rewrites required). The app instance is
 * exported as the default export.
 *
 * This module is transport-only: it does not call `app.listen()`, does not
 * `prisma.$connect()` eagerly, and runs no migration or seed. The shared
 * PrismaClient connects lazily on first use and reuses its connection pool
 * across warm invocations.
 *
 * The local/long-running entrypoint remains `src/server.ts`.
 */
import { createApp } from "./app";

export default createApp();
