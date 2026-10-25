import { defineConfig, type Connect, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import svgr from "vite-plugin-svgr";

import path from "node:path";

const BASE = "/dashboard/";

/**
 * Vite only serves the app under `base` WITH its trailing slash; a bare
 * "/dashboard" (or "/") gets the "did you mean to visit /dashboard/" page.
 * Production (vercel.json) accepts both, so mirror that locally.
 */
function redirectToBase(): Plugin {
  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const [pathname, query] = (req.url ?? "").split("?");
    if (pathname === "/" || pathname === BASE.slice(0, -1)) {
      res.statusCode = 308;
      res.setHeader("Location", `${BASE}${query ? `?${query}` : ""}`);
      res.end();
      return;
    }
    next();
  };
  return {
    name: "dashboard-redirect-to-base",
    configureServer: (server) => void server.middlewares.use(middleware),
    configurePreviewServer: (server) => void server.middlewares.use(middleware),
  };
}

// Pure CSR/SPA build. No SSR here — this app is an internal tool behind
// auth, so SEO is irrelevant and a fast dev server / small SPA bundle wins.
export default defineConfig({
  base: BASE,
  server: {
    host: "0.0.0.0",
    port: 5174,
    strictPort: true,
  },
  preview: {
    port: 4174,
    strictPort: true,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@repo/shared-schema/v1/auth": path.resolve(
        __dirname,
        "../../packages/shared-schema/src/v1/auth.ts"
      ),
      "@repo/shared-schema": path.resolve(__dirname, "../../packages/shared-schema/src/index.ts")
    }
  },
  plugins: [
    redirectToBase(),
    react(),
    svgr({
      include: "**/*.svg",
      svgrOptions: { icon: true },
    }),
  ],
});
