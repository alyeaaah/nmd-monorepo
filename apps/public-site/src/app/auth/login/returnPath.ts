export function sanitizeLocalReturnPath(next: string | null) {
  if (
    !next ||
    !next.startsWith("/") ||
    next.startsWith("//") ||
    next.includes("\\") ||
    /%5c/i.test(next)
  ) return "/dashboard";

  try {
    const parsed = new URL(next, "http://local.return");
    if (parsed.origin !== "http://local.return") return "/dashboard/";

    const normalizedPath = parsed.pathname === "/" ? "/dashboard/" : parsed.pathname;
    const dashboardPath = normalizedPath === "/dashboard" || normalizedPath === "/dashboard/" || normalizedPath.startsWith("/dashboard/")
      ? normalizedPath
      : `/dashboard/${normalizedPath.replace(/^\//, '')}`;

    return `${dashboardPath}${parsed.search}${parsed.hash}`;
  } catch {
    return "/dashboard/";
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

export function dashboardSessionHandoffUrl(session: string, dashboardBaseUrl: string) {
  const dashboardUrl = new URL(dashboardBaseUrl);
  dashboardUrl.pathname = "/dashboard/session";
  dashboardUrl.search = "";
  dashboardUrl.hash = "";
  dashboardUrl.searchParams.set("session", session);
  return dashboardUrl.toString();
}
