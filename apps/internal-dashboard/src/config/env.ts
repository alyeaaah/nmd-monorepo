import { z } from "zod";

const envSchema = z.object({
  API_URL: z.string().url(),
  PUBLIC_URL: z.string().url(),
  DASHBOARD_URL: z.string().url(),
  DEXAN_AI_URL: z.string().url().optional(),
  PUBLIC_AI_URL: z.string().url().optional(),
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
  DEXAN_AI_URL: rawEnv?.VITE_DEXAN_AI_URL || undefined,
  PUBLIC_AI_URL: rawEnv?.VITE_PUBLIC_FAQ_URL
});
