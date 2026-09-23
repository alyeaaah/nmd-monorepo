/**
 * Low-level, framework-agnostic cookie helpers.
 * No business logic, no API calls — just shared utility so both apps
 * read/write the session cookie the exact same way.
 */

const SESSION_COOKIE_NAME = "session_token";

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

export function getSessionToken(): string | undefined {
  return getCookie(SESSION_COOKIE_NAME);
}

export function setSessionToken(token: string) {
  setCookie(SESSION_COOKIE_NAME, token);
}

export function clearSessionToken() {
  removeCookie(SESSION_COOKIE_NAME);
}

export { SESSION_COOKIE_NAME };
