import "reflect-metadata";
import * as dotenv from "dotenv";
dotenv.config();

import { AppDataSource } from "./config/data-source";
import { createApp } from "./app";

const PORT = Number(process.env.PORT ?? 4000);

async function bootstrap() {
  try {
    await AppDataSource.initialize();
    console.log("[backend-api] Connected to Supabase Postgres via TypeORM");

    const app = createApp();
    app.listen(PORT, () => {
      console.log(`[backend-api] Listening on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error("[backend-api] Failed to start:", err);
    process.exit(1);
  }
}

bootstrap();
