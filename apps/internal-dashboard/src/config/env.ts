import { z } from "zod";

const envSchema = z.object({
  VITE_API_URL: z.string().url(),
  VITE_PUBLIC_URL: z.string().url()
});

const globalProcess = (globalThis as unknown as { process?: { env?: Record<string, string> } }).process;
const rawEnv =
  typeof import.meta !== "undefined" && import.meta.env
    ? import.meta.env
    : globalProcess?.env ?? {};

export const env = envSchema.parse({
  VITE_API_URL: rawEnv?.VITE_API_URL || "http://localhost:3000",
  VITE_PUBLIC_URL: rawEnv?.VITE_PUBLIC_URL || "http://localhost:3000"
});

