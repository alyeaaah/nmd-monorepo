const { z } = require("zod");
const path = require("node:path");

const nextEnv = z
  .object({
    DASHBOARD_URL: z
      .string()
      .url()
      .default("http://localhost:5174/dashboard"),
  })
  .parse({
    DASHBOARD_URL: process.env.NEXT_PUBLIC_DASHBOARD_URL,
  });

function dashboardDestination(pathSuffix = "") {
  const dashboardUrl = new URL(nextEnv.DASHBOARD_URL);
  const basePath = dashboardUrl.pathname === "/" ? "/dashboard" : dashboardUrl.pathname.replace(/\/$/, "");
  return `${dashboardUrl.origin}${basePath}${pathSuffix}`;
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_CAPTCHA_SITE_KEY:
      process.env.NEXT_PUBLIC_CAPTCHA_SITE_KEY ?? process.env.CAPTCHA_SITE_KEY,
  },
  // Allow importing/compiling TS source directly from workspace packages
  // (no separate build step needed for @repo/ui during dev).
  transpilePackages: ["@repo/ui", "@repo/shared-schema"],
  images: {
    loader: "custom",
    loaderFile: "./src/lib/cloudinaryLoader.ts",
  },
  webpack(config) {
    config.resolve.alias = {
      ...config.resolve.alias,
      "@repo/shared-schema": path.resolve(
        __dirname,
        "../../packages/shared-schema/src",
      ),
    };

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
  async headers() {
    // Enforced subset that cannot break the current site (no plugins, no
    // <base>, no third-party framing). Tighten script-src once inline scripts
    // from Google sign-in / reCAPTCHA are inventoried.
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "object-src 'none'; base-uri 'self'; frame-ancestors 'self'",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/dashboard",
        destination: dashboardDestination("/"),
      },
      {
        source: "/dashboard/:path*",
        destination: dashboardDestination("/:path*"),
      },
    ];
  },
};

module.exports = nextConfig;
