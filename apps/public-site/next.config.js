const { z } = require("zod");
const path = require("node:path");

/*
 * Single-origin deployment: the public site is the only host browsers talk to.
 *
 *   <public-site>/            -> this Next app
 *   <public-site>/dashboard/* -> DASHBOARD_UPSTREAM_URL (Vite dashboard project)
 *   <public-site>/api/v1/*    -> API_UPSTREAM_URL       (backend project)
 *
 * Needed because *.vercel.app is a public suffix: three vercel.app hosts are
 * three different sites, so the HttpOnly session cookie could never be shared.
 * Through the proxy every request is same-origin and the cookie is host-only.
 *
 * The *_UPSTREAM_URL vars are server-only and read at BUILD time (rewrites are
 * compiled into the deployment): redeploy after changing them. They must be
 * the projects' own deployment URLs, never the public-site URL itself.
 */
const optionalUrl = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? undefined : value,
  z.string().url().optional(),
);

const nextEnv = z
  .object({
    PUBLIC_URL: optionalUrl,
    DASHBOARD_UPSTREAM_URL: z.string().url(),
    API_UPSTREAM_URL: optionalUrl,
  })
  .parse({
    PUBLIC_URL: process.env.NEXT_PUBLIC_PUBLIC_URL,
    // Local dev: the Vite dev server. Legacy fallback: NEXT_PUBLIC_DASHBOARD_URL.
    DASHBOARD_UPSTREAM_URL:
      optionalUrl.parse(process.env.DASHBOARD_UPSTREAM_URL) ??
      optionalUrl.parse(process.env.NEXT_PUBLIC_DASHBOARD_URL) ??
      "http://localhost:5174",
    // Local dev talks to the API directly (NEXT_PUBLIC_API_URL), so no proxy.
    API_UPSTREAM_URL: process.env.API_UPSTREAM_URL,
  });

const ownOrigin = nextEnv.PUBLIC_URL
  ? new URL(nextEnv.PUBLIC_URL).origin
  : null;

/** Upstream origin, or null when it points back at this site (would loop). */
function upstreamOrigin(url, name) {
  const origin = new URL(url).origin;
  if (origin === ownOrigin) {
    console.warn(
      `[next.config] ${name} points at the public site itself; rewrite skipped.`,
    );
    return null;
  }
  return origin;
}

const dashboardOrigin = upstreamOrigin(
  nextEnv.DASHBOARD_UPSTREAM_URL,
  "DASHBOARD_UPSTREAM_URL",
);
const apiOrigin = nextEnv.API_UPSTREAM_URL
  ? upstreamOrigin(nextEnv.API_UPSTREAM_URL, "API_UPSTREAM_URL")
  : null;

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
      rule.test?.test?.(".svg"),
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
      },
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
    return {
      // beforeFiles: these prefixes never reach Next pages. /api/revalidate
      // stays local because only /api/v1/* is proxied.
      // beforeFiles: [
      //   ...(dashboardOrigin
      //     ? [
      //         { source: "/dashboard", destination: `${dashboardOrigin}/dashboard/` },
      //         { source: "/dashboard/:path*", destination: `${dashboardOrigin}/dashboard/:path*` },
      //       ]
      //     : []),
      //   ...(apiOrigin
      //     ? [{ source: "/api/v1/:path*", destination: `${apiOrigin}/api/v1/:path*` }]
      //     : []),
      // ],
    };
  },
};

module.exports = nextConfig;
