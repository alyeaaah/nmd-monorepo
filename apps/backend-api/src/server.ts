import { prisma } from "./config/prisma";
import { env } from "./config/env";
import { createApp } from "./app";

async function bootstrap() {
  try {
    await prisma.$connect();
    console.log("[backend-api] Connected to Supabase Postgres via Prisma");

    const app = createApp();
    app.listen(env.PORT, () => {
      console.log(`[backend-api] Listening on http://localhost:${env.PORT}`);
    });
  } catch (err) {
    console.error("[backend-api] Failed to start:", err);
    process.exit(1);
  }
}

// Only listen when run directly (e.g. `node dist/server.js` or `tsx src/server.ts`).
// On Vercel, the function entrypoint `src/index.ts` imports `createApp` directly
// and never reaches this guard, so no port listener is started serverlessly.
if (require.main === module) {
  bootstrap();
}
