import { z } from "zod";

const envSchema = z.object({
  API_URL: z.string().url(),
  DASHBOARD_URL: z.string().url(),
  PUBLIC_URL: z.string().url(),
});

export const clientEnv = envSchema.parse({
  API_URL: process.env.NEXT_PUBLIC_API_URL,
  DASHBOARD_URL: process.env.NEXT_PUBLIC_DASHBOARD_URL,
  PUBLIC_URL: process.env.NEXT_PUBLIC_PUBLIC_URL
});
