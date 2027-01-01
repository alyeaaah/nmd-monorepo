import * as dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: z.coerce.number().int().positive().default(4000),
    CORS_ORIGINS: z
      .string()
      .optional()
      .transform((value) =>
        (value ?? "")
          .split(",")
          .map((origin) => origin.trim().replace(/\/+$/, ""))
          .filter(Boolean),
      ),
    DATABASE_URL: z.string().url(),
    DIRECT_URL: z.string().url().optional(),
    DB_POOL_MAX: z.coerce.number().int().min(1).max(50).default(3),
    DB_SSL: z
      .enum(["true", "false"])
      .default("true")
      .transform((value) => value === "true"),
    JWT_SECRET: z.string().min(16),
    JWT_EXPIRES_IN: z.string().min(1).default("7d"),
    // Parent domain shared by the public site, dashboard and API in production
    // (e.g. ".example.com"). Leave unset locally: host-only cookies on localhost
    // are already shared across ports.
    SESSION_COOKIE_DOMAIN: z.string().min(1).optional(),
    GOOGLE_CLIENT_ID: z.string().optional(),
    PUBLIC_SITE_URL: z.string().url().default("http://localhost:5173"),
    // Shared with apps/public-site (REVALIDATE_SECRET). When set, admin writes
    // to public content trigger on-demand revalidation of the public site.
    REVALIDATE_SECRET: z.string().min(32).optional(),
    // Only the verified staging public project may receive the server-only
    // Vercel protection credential; browser/public links use PUBLIC_SITE_URL.
    REVALIDATE_UPSTREAM_URL: z.literal("https://nmdc-staging-public.vercel.app").optional(),
    REVALIDATE_VERCEL_BYPASS_SECRET: z.string().min(32).optional(),
    SMTP_HOST: z.string().min(1).optional(),
    SMTP_PORT: z.coerce.number().int().positive().default(465),
    SMTP_SECURE: z
      .enum(["true", "false"])
      .default("true")
      .transform((value) => value === "true"),
    SMTP_USERNAME: z.string().min(1).optional(),
    SMTP_PASSWORD: z.string().min(1).optional(),
    SMTP_FROM: z.string().min(1).optional(),
    // One private editorial recipient per environment. Missing settings retain
    // submissions safely; the worker refuses to send until explicitly configured.
    CONTACT_NEWSROOM_EMAIL: z.string().trim().email().max(255).optional(),
    CRON_SECRET: z.string().min(32).optional(),
    CONTACT_DELIVERY_ENABLED: z.enum(["true", "false"]).default("false").transform(v => v === "true"),
    CLOUDINARY_URL: z.string().min(1),
    CLOUDINARY_UPLOAD_FOLDER: z.string().min(1).default("NMDC/FEED/UPLOADS"),
    CAPTCHA_ENABLED: z
      .enum(["true", "false"])
      .default("true")
      .transform((value) => value === "true"),
    CAPTCHA_SECRET_KEY: z.string().min(1).optional(),
    CAPTCHA_MIN_SCORE: z.coerce.number().min(0).max(1).default(0.5),
    // Shared rate-limit store. Without it each serverless instance limits on
    // its own (best effort only); configure it in every deployed environment.
    UPSTASH_REDIS_REST_URL: z.string().url().optional(),
    UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
    MEDIA_MAX_BYTES: z.coerce
      .number()
      .int()
      .positive()
      .default(5 * 1024 * 1024),
  })
  .superRefine((value, ctx) => {
    if (Boolean(value.REVALIDATE_UPSTREAM_URL) !== Boolean(value.REVALIDATE_VERCEL_BYPASS_SECRET) ||
        (value.REVALIDATE_UPSTREAM_URL && (!value.REVALIDATE_SECRET || value.PUBLIC_SITE_URL !== "https://staging.nmdc-feed.id"))) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["REVALIDATE_UPSTREAM_URL"],
        message: "Protected staging revalidation requires its pinned public URL and both server secrets" });
    }
    if (
      value.NODE_ENV === "production" &&
      value.CAPTCHA_ENABLED &&
      !value.CAPTCHA_SECRET_KEY
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["CAPTCHA_SECRET_KEY"],
        message: "Required in production",
      });
    }

    const smtpValues = [value.SMTP_HOST, value.SMTP_USERNAME, value.SMTP_PASSWORD];
    if (smtpValues.some(Boolean) && !smtpValues.every(Boolean)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["SMTP_HOST"],
        message: "SMTP_HOST, SMTP_USERNAME, and SMTP_PASSWORD must be configured together",
      });
    }

    if (value.NODE_ENV === "production" && !smtpValues.every(Boolean)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["SMTP_HOST"],
        message: "SMTP configuration is required in production",
      });
    }

    if (value.NODE_ENV === "production" && value.CORS_ORIGINS.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["CORS_ORIGINS"],
        message:
          "Required in production: credentialed CORS must never reflect arbitrary origins",
      });
    }

    if (
      value.NODE_ENV === "production" &&
      ["localhost", "127.0.0.1"].includes(new URL(value.PUBLIC_SITE_URL).hostname)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["PUBLIC_SITE_URL"],
        message: "A deployed public-site URL is required in production",
      });
    }
  });

// `KEY=` lines (as in .env.example) mean "unset", not "empty string": without
// this, optional URL/min(1) vars would fail validation and crash startup.
const definedEnv = Object.fromEntries(
  Object.entries(process.env).filter(([, value]) => value !== undefined && value.trim() !== ""),
);

export const env = envSchema.parse(definedEnv);
