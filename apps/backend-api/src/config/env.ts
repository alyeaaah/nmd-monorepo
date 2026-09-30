import * as dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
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
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),
  DATABASE_URL: z.string().url(),
  DB_USE_POOLER: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  DB_SSL: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  JWT_SECRET: z.string().min(16),
  JWT_EXPIRES_IN: z.string().min(1).default("7d"),
  GOOGLE_CLIENT_ID: z.string().optional(),
  CLOUDINARY_URL: z.string().min(1),
  CLOUDINARY_UPLOAD_FOLDER: z.string().min(1).default("GUE/DEXA/UPLOADS"),
  MEDIA_MAX_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(5 * 1024 * 1024),
});

export const env = envSchema.parse(process.env);
