/**
 * Low-level, framework-agnostic cookie helpers.
 *
 * The session token itself lives in an HttpOnly cookie set by the API and is
 * never readable from JavaScript. Frontends only read `dx_signed_in`, a
 * non-secret hint that a session probably exists, to decide whether calling
 * `/auth/me` is worthwhile.
 */

export const SESSION_HINT_COOKIE = "dx_signed_in";

/** Cookies older builds wrote from JS (a bearer token and a user blob). */
const LEGACY_SESSION_COOKIES = ["session_token", "auth_user"] as const;

export function getCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined; // SSR-safe (Next.js)
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split("=")[1]) : undefined;
}

export function setCookie(name: string, value: string, maxAgeSeconds = 60 * 60 * 24 * 7) {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=${encodeURIComponent(
    value
  )}; path=/; max-age=${maxAgeSeconds}; SameSite=Lax`;
}

export function removeCookie(name: string) {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=; path=/; max-age=0`;
}

export function hasSessionHint(): boolean {
  return getCookie(SESSION_HINT_COOKIE) === "1";
}

/** Drops the hint locally, e.g. after a 401 or a logout call. */
export function clearSessionHint() {
  removeCookie(SESSION_HINT_COOKIE);
}

/** Deletes JS-readable tokens left behind by builds before the cookie switch. */
export function clearLegacySessionCookies() {
  LEGACY_SESSION_COOKIES.forEach(removeCookie);
}
