import express from "express";
import cors from "cors";
import helmet from "helmet";
import { usersRouter } from "./modules/users/users.router";
import { errorHandler } from "./middlewares/error-handler";

export function createApp() {
  const app = express();

  const allowedOrigins = (process.env.CORS_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.use(helmet());
  app.use(
    cors({
      origin: allowedOrigins.length > 0 ? allowedOrigins : true,
      credentials: true
    })
  );
  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // Consumed by apps/public-site (NEXT_PUBLIC_API_URL) and
  // apps/internal-dashboard (VITE_API_URL) — see their .env.example files.
  app.use("/api/users", usersRouter);

  app.use(errorHandler);

  return app;
}
