import express from "express";
import cors from "cors";
import helmet from "helmet";
import { authRouter } from "./modules/v1/auth/auth.router";
import { permissionsRouter } from "./modules/v1/permissions/permissions.router";
import { rolesRouter } from "./modules/v1/roles/roles.router";
import { usersRouter } from "./modules/v1/users/users.router";
import { productCategoriesRouter } from "./modules/v1/product-categories/product-categories.router";
import { productsRouter } from "./modules/v1/products/products.router";
import { mediaRouter } from "./modules/v1/media/media.router";
import { errorHandler } from "./middlewares/error-handler";
import { env } from "./config/env";

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGINS.length > 0 ? env.CORS_ORIGINS : true,
      credentials: true,
    }),
  );
  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // Consumed by apps/public-site (NEXT_PUBLIC_API_URL) and
  // apps/internal-dashboard (VITE_API_URL) — see their .env.example files.
  app.use("/api/v1/auth", authRouter);
  app.use("/api/v1/permissions", permissionsRouter);
  app.use("/api/v1/roles", rolesRouter);
  app.use("/api/v1/users", usersRouter);
  app.use("/api/v1/admin/staff", usersRouter);
  app.use("/api/v1/admin/product-categories", productCategoriesRouter);
  app.use("/api/v1/admin/products", productsRouter);
  app.use("/api/v1/admin/media", mediaRouter);

  app.use(errorHandler);

  return app;
}
