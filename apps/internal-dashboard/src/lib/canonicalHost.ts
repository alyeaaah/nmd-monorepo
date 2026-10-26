import { env } from "../config/env";

/**
 * In production the dashboard is served through the public site
 * (<public-site>/dashboard/* is a Next rewrite to this project). Anyone who
 * opens this project's own deployment URL directly (e.g. *.vercel.app) would
 * see a different site with no session, so send them to the canonical alias
 * with the same path.
 *
 * Returns true when a redirect was started (skip rendering).
 */
export function redirectToCanonicalHost(): boolean {
  if (!import.meta.env.PROD) return false;
  const canonical = new URL(env.DASHBOARD_URL).origin;
  if (window.location.origin === canonical) return false;

  const { pathname, search, hash } = window.location;
  window.location.replace(`${canonical}${pathname}${search}${hash}`);
  return true;
}
