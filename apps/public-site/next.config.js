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

/**
 * Upstream origin. Pointing an upstream at the public site itself would make
 * the rewrite proxy to itself forever, so fail the build instead of silently
 * dropping the route (which shows up as a 404 on /dashboard).
 */
function upstreamOrigin(url, name) {
  const origin = new URL(url).origin;
  if (origin === ownOrigin) {
    throw new Error(
      `[next.config] ${name} (${origin}) is the public site itself. Set it to the ` +
        `upstream project's own URL, e.g. https://<dashboard-project>.vercel.app.`,
    );
  }
  return origin;
}

// Private staging routes the browser via the existing Access-protected
// edge proxy. Never expose or use the service-only upstream as browser URL.
const edgeRouting = process.env.NMDC_EDGE_ROUTING === "true";
// Direct Vercel staging ingress is enabled only after its dedicated browser
// API service and CMS bypass are configured. The host-specific vercel.json
// native routes preserve the existing Caddy rollback architecture.
const directStagingProxy = process.env.NMDC_VERCEL_BROWSER_PROXY === "true";
if (directStagingProxy && (!edgeRouting ||
    !process.env.NMDC_BROWSER_CF_ACCESS_CLIENT_ID?.trim() ||
    !process.env.NMDC_BROWSER_CF_ACCESS_CLIENT_SECRET?.trim() ||
    !process.env.NMDC_CMS_VERCEL_BYPASS_SECRET?.trim())) {
  throw new Error("[next.config] Direct staging routing requires the private staging mode and dedicated server-only proxy credentials.");
}

if (edgeRouting) {
  if (ownOrigin !== "https://staging.nmdc-feed.id" ||
      nextEnv.API_UPSTREAM_URL !== "https://staging-api-internal.nmdc-feed.id" ||
      !process.env.NMDC_CF_ACCESS_CLIENT_ID?.trim() ||
      !process.env.NMDC_CF_ACCESS_CLIENT_SECRET?.trim()) {
    throw new Error("[next.config] Private staging edge routing requires the pinned public/API origins and server service credentials.");
  }
  for (const key of ["NEXT_PUBLIC_API_URL", "NEXT_PUBLIC_DASHBOARD_URL", "NEXT_PUBLIC_PUBLIC_URL"]) {
    if (process.env[key] !== "https://staging.nmdc-feed.id") {
      throw new Error("[next.config] Private staging browser URL must use the protected staging alias.");
    }
  }
}
if (process.env.VERCEL && !edgeRouting && !optionalUrl.parse(process.env.DASHBOARD_UPSTREAM_URL)) {
  throw new Error(
    "[next.config] DASHBOARD_UPSTREAM_URL is required on Vercel: the dashboard project's own URL.",
  );
}

const dashboardOrigin = edgeRouting ? null : upstreamOrigin(
  nextEnv.DASHBOARD_UPSTREAM_URL,
  "DASHBOARD_UPSTREAM_URL",
);
const apiOrigin = nextEnv.API_UPSTREAM_URL
  ? upstreamOrigin(nextEnv.API_UPSTREAM_URL, "API_UPSTREAM_URL")
  : null;

/**
 * Browser-facing URLs must be the alias, never an upstream host: otherwise
 * login / share redirects and API calls would leave the public-site domain
 * (and the host-only session cookie behind).
 */
function assertNotUpstream(name, upstream) {
  const value = optionalUrl.parse(process.env[name]);
  if (upstream && value && new URL(value).origin === upstream) {
    throw new Error(
      `[next.config] ${name} (${value}) is an upstream project URL. ` +
        "Set it to the public-site alias; the upstream is reached through the rewrite.",
    );
  }
}
// Vercel only: in local dev the dashboard is opened on its own Vite port.
if (process.env.VERCEL && ownOrigin) {
  assertNotUpstream("NEXT_PUBLIC_DASHBOARD_URL", dashboardOrigin);
  assertNotUpstream("NEXT_PUBLIC_API_URL", apiOrigin);
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Don't advertise the framework (X-Powered-By: Next.js).
  poweredByHeader: false,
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
    const privateIndex = [{ key: "X-Robots-Tag", value: "noindex, nofollow" }];
    return [
      // Independent of robots.txt; covers auth redirects, preview query URLs
      // and CMS rewrites without forcing static article routes into SSR.
      { source: "/auth/:path*", headers: privateIndex },
      { source: "/dashboard/:path*", headers: privateIndex },
      { source: "/:path*", has: [{ type: "query", key: "preview" }], headers: privateIndex },
      { source: "/news", has: [{ type: "query", key: "q" }], headers: privateIndex },
      { source: "/news", has: [{ type: "query", key: "categoryId" }], headers: privateIndex },
      { source: "/products", has: [{ type: "query", key: "q" }], headers: privateIndex },
      { source: "/products", has: [{ type: "query", key: "categoryId" }], headers: privateIndex },
      ...((edgeRouting || process.env.VERCEL_ENV === "preview") ? [{ source: "/:path*", headers: privateIndex }] : []),
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: "object-src 'none'; base-uri 'self'; frame-ancestors 'self'",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Legacy equivalent of frame-ancestors 'self' for older browsers/scanners.
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
          },
        ],
      },
    ];
  },
  // Direct HTTP redirects at routing time so even prerendered legacy routes
  // have real Location headers (not solely an App Router redirect payload).
  async redirects() {
    return [
      { source: "/our-impact", destination: "/about", permanent: true },
      { source: "/science-quality", destination: "/about/editorial", permanent: true },
      { source: "/about/dexa-nigeria", destination: "/about", permanent: false },
      { source: "/about/dexa-international", destination: "/about/editorial", permanent: false },
    ];
  },
  /*
   * rewrites() = transparent proxy: the address bar keeps the public-site URL
   * and Next fetches the page from the upstream project. (redirects() would
   * send the browser to the upstream host instead: never use it here.)
   */
  async rewrites() {
    if (edgeRouting) return { beforeFiles: [] };
    return {
      // beforeFiles: these prefixes never reach Next pages. /api/revalidate
      // stays local because only /api/v1/* is proxied.
      beforeFiles: [
        // No trailing slash on the upstream root: the dashboard project only
        // matches "/dashboard" (its "/dashboard/" used to 404). Next itself
        // 308s "/dashboard/" -> "/dashboard" first (trailingSlash: false).
        { source: "/dashboard", destination: `${dashboardOrigin}/dashboard` },
        { source: "/dashboard/:path*", destination: `${dashboardOrigin}/dashboard/:path*` },
        ...(apiOrigin
          ? [{ source: "/api/v1/:path*", destination: `${apiOrigin}/api/v1/:path*` }]
          : []),
      ],
    };
  },
};

module.exports = nextConfig;
