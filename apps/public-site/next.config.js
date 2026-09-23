const { z } = require("zod");

const nextEnv = z
  .object({
    DASHBOARD_ORIGIN: z
      .string()
      .url()
      .default("http://localhost:5173/dashboard"),
  })
  .parse({
    DASHBOARD_ORIGIN: process.env.DASHBOARD_ORIGIN,
  });

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Allow importing/compiling TS source directly from workspace packages
  // (no separate build step needed for @repo/ui during dev).
  transpilePackages: ["@repo/ui", "@repo/shared-schema"],
  async rewrites() {
    return [
      {
        source: "/dashboard",
        destination: `${nextEnv.DASHBOARD_ORIGIN}/dashboard/`,
      },
      {
        source: "/dashboard/:path*",
        destination: `${nextEnv.DASHBOARD_ORIGIN}/dashboard/:path*`,
      },
    ];
  },
};

module.exports = nextConfig;
