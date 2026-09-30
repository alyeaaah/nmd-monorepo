import "reflect-metadata";
import { DataSource } from "typeorm";
import { Role } from "../entities/Role";
import { Permission } from "../entities/Permission";
import { User } from "../entities/User";
import { RolePermission } from "../entities/RolePermission";
import { StaffProfile } from "../entities/StaffProfile";
import { ProductCategory } from "../entities/ProductCategory";
import { Product } from "../entities/Product";
import { ProductImage } from "../entities/ProductImage";
import { ProductWarning } from "../entities/ProductWarning";
import { env } from "./env";

const useSsl = env.DB_SSL; // Supabase requires SSL — default ON
const usePooler = env.DB_USE_POOLER;

/**
 * Single TypeORM DataSource, shared by both the running server (src/server.ts)
 * and the TypeORM CLI (migration:generate / migration:run — see package.json).
 *
 * `synchronize` is always false: schema changes go through migrations only,
 * never auto-sync, to avoid TypeORM guessing DDL against a shared Supabase DB.
 */
export const AppDataSource = new DataSource({
  type: "postgres",
  url: env.DATABASE_URL,
  ssl: useSsl ? { rejectUnauthorized: false } : false,
  // pgbouncer in transaction-pooling mode (Supabase's port 6543) does not
  // support prepared statements, which TypeORM's pg driver uses by default.
  extra: usePooler ? { statement_cache_size: 0 } : undefined,
  synchronize: false,
  logging: env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  entities: [
    User,
    StaffProfile,
    Role,
    Permission,
    RolePermission,
    ProductCategory,
    Product,
    ProductImage,
    ProductWarning,
  ],
  migrations: ["src/migrations/*.ts"],
  migrationsTableName: "typeorm_migrations",
});
