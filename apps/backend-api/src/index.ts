/**
 * Express handler for Vercel Functions.
 *
 * `api/index.ts` re-exports this app as Vercel's function entrypoint.
 * The catch-all rewrite in `vercel.json` passes requests through Express's
 * own router. The app instance is exported as the default export.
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
