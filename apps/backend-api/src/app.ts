import { privateSuggestionHeaders } from "./modules/v1/news/news-suggestions.router";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { measureExplicitPublication, measureLegacyPublication } from "./modules/v1/metrics/publication-attempts";
import { v1Router } from "./modules/v1/routes";
import { errorHandler } from "./middlewares/error-handler";
import { env } from "./config/env";
import { requireTrustedOriginForCookieAuth } from "./modules/v1/auth/session";

export function createApp() {
  const app = express();

  // One trusted hop (Vercel's edge) sets X-Forwarded-For; req.ip is then the
  // client address used for rate limiting.
  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  app.use(helmet());
  app.use(
    cors({
      // Empty list is rejected in production by env validation; locally any
      // origin is reflected so ad-hoc ports keep working.
      origin: env.CORS_ORIGINS.length > 0 ? env.CORS_ORIGINS : true,
      credentials: true,
    }),
  );
  // Even malformed/oversize JSON and auth failures on AI routes remain private.
  app.use("/api/v1/admin/news/:id/suggestions",privateSuggestionHeaders);
  app.use(measureExplicitPublication);
  app.use(express.json({ limit: "1mb" }));
  app.use(measureLegacyPublication);
  app.use(requireTrustedOriginForCookieAuth);

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // Consumed by apps/public-site (NEXT_PUBLIC_API_URL) and
  // apps/internal-dashboard (VITE_API_URL) — see their .env.example files.
  app.use("/api/v1", v1Router);

  app.use(errorHandler);

  return app;
}
