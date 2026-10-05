import { z } from "zod";

const envSchema = z.object({
  API_URL: z.string().url(),
  DASHBOARD_URL: z.string().url(),
  PUBLIC_URL: z.string().url(),
  SESSION_HANDOFF_SECRET: z
    .string()
    .min(16)
    .default("local-session-handoff-secret"),
  GOOGLE_CLIENT_ID: z.string().min(1),
  CAPTCHA_ENABLED: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  CAPTCHA_SITE_KEY: z.string().min(1),
});

export const clientEnv = envSchema.parse({
  API_URL: process.env.NEXT_PUBLIC_API_URL,
  DASHBOARD_URL: process.env.NEXT_PUBLIC_DASHBOARD_URL,
  PUBLIC_URL: process.env.NEXT_PUBLIC_PUBLIC_URL,
  SESSION_HANDOFF_SECRET: process.env.NEXT_PUBLIC_SESSION_HANDOFF_SECRET,
  GOOGLE_CLIENT_ID: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
  CAPTCHA_ENABLED:
    process.env.NEXT_PUBLIC_CAPTCHA_ENABLED ?? process.env.CAPTCHA_ENABLED,
  CAPTCHA_SITE_KEY:
    process.env.NEXT_PUBLIC_CAPTCHA_SITE_KEY ?? process.env.CAPTCHA_SITE_KEY,
});
