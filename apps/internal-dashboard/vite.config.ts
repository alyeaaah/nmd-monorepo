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

/**
 * Vercel builds only: the dashboard is served through the public site, so
 * every VITE_*_URL must be the public-site alias. Fail the build when one is
 * missing (env.ts would silently fall back to localhost) or points at this
 * project's own *.vercel.app URL (users would leave the alias).
 */
function assertDeployedUrls() {
  if (!process.env.VERCEL) return;
  const ownHosts = [process.env.VERCEL_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.VERCEL_BRANCH_URL]
    .filter((host): host is string => Boolean(host))
    .map((host) => host.toLowerCase());
  for (const name of ["VITE_API_URL", "VITE_PUBLIC_URL", "VITE_DASHBOARD_URL"]) {
    const value = process.env[name]?.trim();
    if (!value) throw new Error(`[vite.config] ${name} is required on Vercel (the public-site URL).`);
    const host = new URL(value).host.toLowerCase();
    if (ownHosts.includes(host)) {
      throw new Error(
        `[vite.config] ${name}=${value} is this dashboard project's own URL. ` +
          `Use the public-site alias that proxies /dashboard instead.`,
      );
    }
  }
}

// Pure CSR/SPA build. No SSR here — this app is an internal tool behind
// auth, so SEO is irrelevant and a fast dev server / small SPA bundle wins.
export default defineConfig(({ command }) => {
  if (command === "build") assertDeployedUrls();
  return {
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
    alias: [
      { find: "@", replacement: path.resolve(__dirname, "./src") },
      { find: /^@repo\/shared-schema\/v1$/, replacement: path.resolve(__dirname, "../../packages/shared-schema/src/v1/index.ts") },
      { find: /^@repo\/shared-schema\/v1\/(auth|permissions|roles|users)$/, replacement: path.resolve(__dirname, "../../packages/shared-schema/src/v1/$1.ts") },
      { find: /^@repo\/shared-schema$/, replacement: path.resolve(__dirname, "../../packages/shared-schema/src/index.ts") },
    ]
  },
  plugins: [
    redirectToBase(),
    react(),
    svgr({
      include: "**/*.svg",
      svgrOptions: { icon: true },
    }),
  ],
};
});
