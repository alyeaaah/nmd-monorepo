/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Allow importing/compiling TS source directly from workspace packages
  // (no separate build step needed for @repo/ui or @repo/auth during dev).
  transpilePackages: ["@repo/ui", "@repo/auth"],
  async rewrites() {
    const dashboardOrigin =
      process.env.DASHBOARD_ORIGIN ?? "http://localhost:5175";

    return [
      {
        source: "/dashboard",
        destination: `${dashboardOrigin}/dashboard/`
      },
      {
        source: "/dashboard/:path*",
        destination: `${dashboardOrigin}/dashboard/:path*`
      }
    ];
  }
};

module.exports = nextConfig;
