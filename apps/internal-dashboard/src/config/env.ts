import { z } from "zod";

const envSchema = z.object({
  VITE_API_URL: z.string().url(),
  VITE_PUBLIC_URL: z.string().url()
});

export const env = envSchema.parse({
  VITE_API_URL: import.meta.env.VITE_API_URL,
  VITE_PUBLIC_URL: import.meta.env.VITE_PUBLIC_URL
});

