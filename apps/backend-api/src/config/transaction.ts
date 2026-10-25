import { Prisma } from "../generated/prisma/client";
import { prisma } from "./prisma";

type TransactionOptions = {
  isolationLevel?: Prisma.TransactionIsolationLevel;
  maxWait?: number;
  timeout?: number;
};

const RETRYABLE_SQLSTATES = new Set([
  "40001", // serialization_failure
  "40P01", // deadlock_detected
]);

export function isRetryableTransactionError(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2034") return true;
    const meta = error.meta as { code?: unknown; driverAdapterError?: { cause?: { originalCode?: unknown } } } | undefined;
    const sqlState = meta?.code ?? meta?.driverAdapterError?.cause?.originalCode;
    if (typeof sqlState === "string" && RETRYABLE_SQLSTATES.has(sqlState)) return true;
  }
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && RETRYABLE_SQLSTATES.has(code);
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Interactive transaction with bounded retries on serialization failures and
 * deadlocks. Serializable isolation is only correct when callers retry; without
 * this, concurrent writers surface as 500s.
 *
 * The callback MUST be side-effect free outside the database (no emails,
 * uploads, HTTP calls): it can run more than once.
 */
export async function runInTransaction<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  options: TransactionOptions = {},
  maxAttempts = 4,
): Promise<T> {
  const settings = { maxWait: 5_000, timeout: 10_000, ...options };
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await prisma.$transaction(fn, settings);
    } catch (error) {
      if (attempt >= maxAttempts || !isRetryableTransactionError(error)) throw error;
      // Exponential backoff with full jitter: ~20, 40, 80ms ceilings.
      await sleep(Math.random() * 20 * 2 ** (attempt - 1));
    }
  }
}
