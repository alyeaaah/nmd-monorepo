import type { CookieOptions, NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../../../config/env";

/**
 * Session transport: an HttpOnly cookie scoped to the parent domain shared by
 * the public site, the dashboard (/dashboard) and the API. JavaScript never
 * sees the session token. `dx_signed_in` is a non-secret hint so frontends can
 * skip `/auth/me` for anonymous visitors.
 */
export const SESSION_COOKIE = "dx_session";
export const SESSION_HINT_COOKIE = "dx_signed_in";
const LEGACY_JS_COOKIES = ["session_token", "auth_user"] as const;

const JWT_ISSUER = "dx-api";
const JWT_AUDIENCE = "dx-web";

const baseCookie: CookieOptions = {
  secure: env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
  ...(env.SESSION_COOKIE_DOMAIN ? { domain: env.SESSION_COOKIE_DOMAIN } : {}),
};

export type SessionClaims = { userId: string; ver: number; interactive: boolean };

export function signSession(user: { id: string; tokenVersion: number }, interactive = false) {
  if (!Number.isInteger(user.tokenVersion)) {
    // jwt.sign silently drops undefined claims, which mints tokens that can
    // never verify. Fail loudly instead: the Prisma client is stale.
    throw new Error(
      "signSession: user.tokenVersion is missing. Run `pnpm --filter backend-api prisma:generate` and `pnpm migration:run`, then restart.",
    );
  }
  return jwt.sign({ ver: user.tokenVersion, interactive }, env.JWT_SECRET, {
    algorithm: "HS256",
    subject: user.id,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
  });
}

export function verifySession(token: string): SessionClaims | null {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, {
      algorithms: ["HS256"],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    if (
      typeof decoded === "string" ||
      !decoded.sub ||
      typeof decoded.ver !== "number"
    ) {
      return null;
    }
    return { userId: decoded.sub, ver: decoded.ver, interactive: decoded.interactive === true };
  } catch {
    return null;
  }
}

function cookieMaxAgeMs(token: string) {
  const decoded = jwt.decode(token);
  if (decoded && typeof decoded !== "string" && decoded.exp) {
    return Math.max(0, decoded.exp * 1000 - Date.now());
  }
  return undefined;
}

export function setSessionCookies(res: Response, token: string) {
  const maxAge = cookieMaxAgeMs(token);
  res.cookie(SESSION_COOKIE, token, { ...baseCookie, httpOnly: true, maxAge });
  res.cookie(SESSION_HINT_COOKIE, "1", { ...baseCookie, httpOnly: false, maxAge });
}

export function clearSessionCookies(res: Response) {
  res.clearCookie(SESSION_COOKIE, { ...baseCookie, httpOnly: true });
  res.clearCookie(SESSION_HINT_COOKIE, { ...baseCookie, httpOnly: false });
  // Tokens/user blobs the old frontends wrote into JS-readable cookies.
  for (const name of LEGACY_JS_COOKIES) {
    res.clearCookie(name, { path: "/", sameSite: "lax" });
    if (env.SESSION_COOKIE_DOMAIN) {
      res.clearCookie(name, { path: "/", sameSite: "lax", domain: env.SESSION_COOKIE_DOMAIN });
    }
  }
}

export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() !== name) continue;
    const raw = part.slice(index + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return undefined;
}

function bearerToken(req: Request) {
  const header = req.headers.authorization;
  return header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : null;
}

/**
 * Cookie first. Bearer remains accepted for server-to-server callers and
 * tests; browsers no longer have a token to put in the header.
 */
export function readSessionToken(req: Request): string | null {
  return readCookie(req, SESSION_COOKIE) ?? bearerToken(req);
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF guard for cookie-authenticated requests. SameSite=Lax already blocks
 * cross-site POSTs; this also blocks sibling subdomains (same-site) that are
 * not explicitly trusted. Bearer-only requests carry no ambient credential
 * and are not affected.
 */
export function requireTrustedOriginForCookieAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (SAFE_METHODS.has(req.method)) return next();
  if (!readCookie(req, SESSION_COOKIE)) return next();

  const origin = req.get("origin");
  const trusted =
    env.CORS_ORIGINS.length === 0
      ? env.NODE_ENV !== "production"
      : !!origin && env.CORS_ORIGINS.includes(origin);
  if (!trusted) {
    return res.status(403).json({ error: "Untrusted request origin" });
  }
  return next();
}

/**
 * Development-only explanation of why a request is unauthenticated. Never
 * exposed in production (it would help token probing).
 */
export function describeMissingSession(req: Request): string {
  const cookieToken = readCookie(req, SESSION_COOKIE);
  const bearer = bearerToken(req);
  if (!cookieToken && !bearer) {
    if (readCookie(req, SESSION_HINT_COOKIE)) {
      return `"${SESSION_HINT_COOKIE}" arrived without "${SESSION_COOKIE}": the HttpOnly cookie was not stored or not sent. Check that the page and API use the same host name (localhost vs 127.0.0.1) and that the request is made with credentials.`;
    }
    if (readCookie(req, "session_token")) {
      return `Only the legacy "session_token" cookie was sent: sign in again to get "${SESSION_COOKIE}".`;
    }
    return `No "${SESSION_COOKIE}" cookie on the request (is the browser sending credentials to this origin?).`;
  }
  const token = (cookieToken ?? bearer) as string;
  return verifySession(token)
    ? "Token is valid but its user is gone, ineligible, or token_version was bumped (password reset, staff removal): sign in again."
    : "Token failed verification (expired, signed with another JWT_SECRET, or a legacy token without iss/aud/ver): sign in again.";
}
