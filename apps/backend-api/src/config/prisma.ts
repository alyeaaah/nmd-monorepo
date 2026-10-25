import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { env } from "./env";

type GlobalWithPrisma = typeof globalThis & {
  prismaClient?: PrismaClient;
};

const globalForPrisma = globalThis as GlobalWithPrisma;

function createPrismaClient() {
  // The pg driver adapter owns pooling: Prisma's `connection_limit` /
  // `pool_timeout` URL params are NOT read. Size the pool here. Each serverless
  // instance holds its own pool, so keep it small and let Supavisor
  // (transaction mode, port 6543) multiplex.
  const adapter = new PrismaPg({
    connectionString: env.DATABASE_URL,
    max: env.DB_POOL_MAX,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
  });

  return new PrismaClient({ adapter });
}

// Cached on globalThis in every environment: survives dev hot reloads and makes
// warm serverless invocations reuse one client/pool per instance.
export const prisma = globalForPrisma.prismaClient ?? createPrismaClient();
globalForPrisma.prismaClient = prisma;
