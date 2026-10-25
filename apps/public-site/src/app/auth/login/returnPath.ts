/**
 * The dashboard app is mounted at /dashboard/ (Vite `base`). Its root must be
 * addressed WITH the trailing slash: Vite's dev server answers a bare
 * "/dashboard" with "did you mean to visit /dashboard/". Production Vercel
 * rewrites accept both, but one canonical form keeps dev and prod identical.
 */
const DASHBOARD_ROOT = "/dashboard/";

export function sanitizeLocalReturnPath(next: string | null) {
  if (
    !next ||
    !next.startsWith("/") ||
    next.startsWith("//") ||
    next.includes("\\") ||
    /%5c/i.test(next)
  ) return DASHBOARD_ROOT;

  try {
    const parsed = new URL(next, "http://local.return");
    if (parsed.origin !== "http://local.return") return DASHBOARD_ROOT;

    const pathname = parsed.pathname;
    const dashboardPath =
      pathname === "/" || pathname === "/dashboard"
        ? DASHBOARD_ROOT
        : pathname.startsWith(DASHBOARD_ROOT)
          ? pathname
          : `${DASHBOARD_ROOT}${pathname.replace(/^\//, "")}`;

    return `${dashboardPath}${parsed.search}${parsed.hash}`;
  } catch {
    return DASHBOARD_ROOT;
  }
}

export function dashboardUrlForReturnPath(next: string | null, dashboardBaseUrl: string) {
  const dashboardUrl = new URL(dashboardBaseUrl);
  const returnUrl = new URL(sanitizeLocalReturnPath(next), dashboardUrl.origin);
  dashboardUrl.pathname = returnUrl.pathname;
  dashboardUrl.search = returnUrl.search;
  dashboardUrl.hash = returnUrl.hash;
  return dashboardUrl.toString();
}
