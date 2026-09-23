import "reflect-metadata";
import { AppDataSource } from "./config/data-source";
import { env } from "./config/env";
import { createApp } from "./app";

async function bootstrap() {
  try {
    await AppDataSource.initialize();
    console.log("[backend-api] Connected to Supabase Postgres via TypeORM");

    const app = createApp();
    app.listen(env.PORT, () => {
      console.log(`[backend-api] Listening on http://localhost:${env.PORT}`);
    });
  } catch (err) {
    console.error("[backend-api] Failed to start:", err);
    process.exit(1);
  }
}

bootstrap();
