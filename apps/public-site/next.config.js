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
  webpack(config) {
    const fileLoaderRule = config.module.rules.find((rule) =>
      rule.test?.test?.(".svg")
    );

    config.module.rules.push(
      {
        ...fileLoaderRule,
        test: /\.svg$/i,
        resourceQuery: /url/,
      },
      {
        test: /\.svg$/i,
        issuer: fileLoaderRule.issuer,
        resourceQuery: { not: [...fileLoaderRule.resourceQuery.not, /url/] },
        use: ["@svgr/webpack"],
      }
    );

    fileLoaderRule.exclude = /\.svg$/i;

    return config;
  },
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
