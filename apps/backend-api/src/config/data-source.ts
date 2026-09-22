import "reflect-metadata";
import { DataSource } from "typeorm";
import * as dotenv from "dotenv";
import { User } from "../entities/User";

dotenv.config();

const useSsl = process.env.DB_SSL !== "false"; // Supabase requires SSL — default ON
const usePooler = process.env.DB_USE_POOLER === "true";

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL is not set. Copy .env.example to .env and fill in your Supabase connection string."
  );
}

/**
 * Single TypeORM DataSource, shared by both the running server (src/server.ts)
 * and the TypeORM CLI (migration:generate / migration:run — see package.json).
 *
 * `synchronize` is always false: schema changes go through migrations only,
 * never auto-sync, to avoid TypeORM guessing DDL against a shared Supabase DB.
 */
export const AppDataSource = new DataSource({
  type: "postgres",
  url: process.env.DATABASE_URL,
  ssl: useSsl ? { rejectUnauthorized: false } : false,
  // pgbouncer in transaction-pooling mode (Supabase's port 6543) does not
  // support prepared statements, which TypeORM's pg driver uses by default.
  extra: usePooler ? { statement_cache_size: 0 } : undefined,
  synchronize: false,
  logging: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  entities: [User],
  migrations: ["src/migrations/*.ts"],
  migrationsTableName: "typeorm_migrations"
});
