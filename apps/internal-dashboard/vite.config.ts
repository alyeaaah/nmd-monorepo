import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// Pure CSR/SPA build. No SSR here — this app is an internal tool behind
// auth, so SEO is irrelevant and a fast dev server / small SPA bundle wins.
export default defineConfig({
  base: "/dashboard/",
  plugins: [react()],
  server: {
    port: 5175
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src")
    }
  }
});
