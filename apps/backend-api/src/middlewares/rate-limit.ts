import { createHash } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { env } from "../config/env";

type Duration = `${number} ${"s" | "m" | "h"}`;

type LimitResult = { success: boolean; reset: number };

interface Limiter {
  limit(key: string): Promise<LimitResult>;
}

const redis =
  env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
    ? new Redis({ url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN })
    : null;

if (!redis && env.NODE_ENV === "production") {
  console.warn(
    JSON.stringify({
      level: "warn",
      message:
        "UPSTASH_REDIS_REST_URL/TOKEN not set: rate limits are per-instance only and easy to bypass",
    }),
  );
}

function durationMs(window: Duration) {
  const [amount, unit] = window.split(" ") as [string, "s" | "m" | "h"];
  return Number(amount) * { s: 1_000, m: 60_000, h: 3_600_000 }[unit];
}

/** Fixed-window fallback for local dev/tests or a missing Redis config. */
class MemoryLimiter implements Limiter {
  private hits = new Map<string, { count: number; reset: number }>();
  constructor(
    private readonly max: number,
    private readonly windowMs: number,
  ) {}

  async limit(key: string): Promise<LimitResult> {
    const now = Date.now();
    if (this.hits.size > 10_000) {
      for (const [k, v] of this.hits) if (v.reset <= now) this.hits.delete(k);
    }
    const entry = this.hits.get(key);
    if (!entry || entry.reset <= now) {
      const fresh = { count: 1, reset: now + this.windowMs };
      this.hits.set(key, fresh);
      return { success: true, reset: fresh.reset };
    }
    entry.count += 1;
    return { success: entry.count <= this.max, reset: entry.reset };
  }
}

function createLimiter(name: string, max: number, window: Duration): Limiter {
  if (!redis) return new MemoryLimiter(max, durationMs(window));
  const limiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(max, window),
    prefix: `dx:rl:${name}`,
    analytics: false,
  });
  return { limit: (key) => limiter.limit(key) };
}

export function clientIp(req: Request): string {
  // `trust proxy` is set in app.ts, so req.ip is the client address from the
  // platform-controlled X-Forwarded-For.
  return req.ip ?? req.socket.remoteAddress ?? "unknown";
}

/** Normalised, hashed e-mail so no address is stored in Redis keys. */
export function emailKey(req: Request): string | null {
  const email = (req.body as { email?: unknown } | undefined)?.email;
  if (typeof email !== "string" || !email.includes("@")) return null;
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 32);
}

type RateLimitRule = {
  /** Unique per rule; becomes part of the storage key. */
  name: string;
  max: number;
  window: Duration;
  /** Returns the bucket key, or null to skip this rule for the request. */
  key: (req: Request) => string | null;
};

/**
 * Express middleware enforcing every rule; the first exhausted bucket answers
 * 429 with Retry-After. Limiter outages fail open (logged) so a Redis
 * incident cannot take login down.
 */
export function rateLimit(...rules: RateLimitRule[]) {
  const limiters = rules.map((rule) => ({
    rule,
    limiter: createLimiter(rule.name, rule.max, rule.window),
  }));

  return async function rateLimitMiddleware(
    req: Request,
    res: Response,
    next: NextFunction,
  ) {
    for (const { rule, limiter } of limiters) {
      const key = rule.key(req);
      if (!key) continue;
      try {
        const result = await limiter.limit(key);
        if (!result.success) {
          const retryAfter = Math.max(1, Math.ceil((result.reset - Date.now()) / 1000));
          res.setHeader("Retry-After", String(retryAfter));
          return res.status(429).json({
            error: "Too many requests. Please try again later.",
            retryAfterSeconds: retryAfter,
          });
        }
      } catch (error) {
        console.error(
          JSON.stringify({
            level: "error",
            message: "rate limiter unavailable; failing open",
            rule: rule.name,
            error: error instanceof Error ? error.message : String(error),
          }),
        );
      }
    }
    return next();
  };
}

const byIp = (req: Request) => clientIp(req);

/** Shared policies for public, unauthenticated write endpoints. */
export const authRateLimits = {
  login: rateLimit(
    { name: "login:ip", max: 20, window: "10 m", key: byIp },
    { name: "login:email", max: 10, window: "15 m", key: emailKey },
  ),
  register: rateLimit({ name: "register:ip", max: 5, window: "1 h", key: byIp }),
  emailSending: rateLimit(
    { name: "email:ip", max: 10, window: "1 h", key: byIp },
    { name: "email:email", max: 5, window: "1 h", key: emailKey },
  ),
  tokenRedemption: rateLimit({ name: "token:ip", max: 20, window: "15 m", key: byIp }),
  googleAuth: rateLimit({ name: "google:ip", max: 30, window: "10 m", key: byIp }),
  publicForm: rateLimit({ name: "form:ip", max: 10, window: "1 h", key: byIp }),
  // One request per file, up to 3 files per report.
  publicUpload: rateLimit({ name: "upload:ip", max: 20, window: "1 h", key: byIp }),
};
