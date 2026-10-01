import { z } from "zod";

const envSchema = z.object({
  API_URL: z.string().url(),
  PUBLIC_URL: z.string().url(),
  DASHBOARD_URL: z.string().url(),
  SESSION_HANDOFF_SECRET: z.string().min(16).default("local-session-handoff-secret")
});

const globalProcess = (globalThis as unknown as { process?: { env?: Record<string, string> } }).process;
const rawEnv =
  typeof import.meta !== "undefined" && import.meta.env
    ? import.meta.env
    : globalProcess?.env ?? {};

export const env = envSchema.parse({
  API_URL: rawEnv?.VITE_API_URL || "http://localhost:3000",
  PUBLIC_URL: rawEnv?.VITE_PUBLIC_URL || "http://localhost:5173",
  DASHBOARD_URL: rawEnv?.VITE_DASHBOARD_URL || "http://localhost:5174",
  SESSION_HANDOFF_SECRET: rawEnv?.VITE_SESSION_HANDOFF_SECRET
});
