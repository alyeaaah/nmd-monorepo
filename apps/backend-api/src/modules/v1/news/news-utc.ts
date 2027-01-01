import type { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";
import { runInTransaction } from "../../../config/transaction";

type Options = {
  isolationLevel?: Prisma.TransactionIsolationLevel;
  maxWait?: number;
  timeout?: number;
};

/**
 * The pg adapter may decode PostgreSQL timestamptz as a timezone-less wall
 * clock. Normalize only the editorial transaction before reading/writing any
 * model dates. SET LOCAL ends with commit or rollback, works with pooled
 * connections, and leaves the next borrower's session configuration alone.
 */
async function pinUtc(tx: Prisma.TransactionClient) {
  await tx.$executeRaw`SET LOCAL TIME ZONE 'UTC'`;
}

export async function readNewsUtc<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>, options?: Options) {
  return prisma.$transaction(async tx => {
    await pinUtc(tx);
    return fn(tx);
  }, options);
}

export async function runNewsUtc<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>, options?: Options) {
  // The local timezone is re-established for every retried transaction.
  return runInTransaction(async tx => {
    await pinUtc(tx);
    return fn(tx);
  }, options);
}

export async function newsDatabaseNow(tx: Prisma.TransactionClient): Promise<Date> {
  const [{ ms }] = await tx.$queryRaw<{ ms: bigint }[]>`
    SELECT floor(extract(epoch FROM clock_timestamp()) * 1000)::bigint AS ms
  `;
  const date = new Date(Number(ms));
  if (!Number.isFinite(date.getTime())) throw new Error("Invalid database clock");
  return date;
}
