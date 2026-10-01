import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import svgr from "vite-plugin-svgr";

import path from "node:path";

// Pure CSR/SPA build. No SSR here — this app is an internal tool behind
// auth, so SEO is irrelevant and a fast dev server / small SPA bundle wins.
export default defineConfig({
  base: "/dashboard/",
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
    react(),
    svgr({
      include: "**/*.svg",
      svgrOptions: { icon: true },
    }),
  ],
});
