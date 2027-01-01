import type { Request, Response, NextFunction } from "express";
import { prisma } from "../../../config/prisma";
import { isRetryableTransactionError } from "../../../config/transaction";
import type { Prisma } from "../../../generated/prisma/client";
import { catalogUnavailableResponse, catalogVisibilitySchema } from "@repo/shared-schema";

export class CatalogUnavailableError extends Error {
  constructor() { super(catalogUnavailableResponse.error); }
}

/** Never cache a catalog result (including errors or authenticated responses). */
export function catalogNoStore(_req: Request, res: Response, next: NextFunction) {
  res.set("Cache-Control", "no-store");
  next();
}

/** Check the actual persisted singleton on every request. No cached true. */
export async function catalogEnabled(): Promise<boolean> {
  try {
    const row = await prisma.catalogSettings.findUnique({
      where: { id: 1 }, select: { showProducts: true },
    });
    const parsed = catalogVisibilitySchema.safeParse(row);
    return parsed.success && parsed.data.showProducts;
  } catch {
    // Do not expose database failures, state, or details to a catalog caller.
    return false;
  }
}

export async function requireCatalogEnabled(_req: Request, res: Response, next: NextFunction) {
  res.set("Cache-Control", "no-store");
  if (!await catalogEnabled()) return res.status(404).json(catalogUnavailableResponse);
  return next();
}

/**
 * In database-only catalog mutations, take a shared row lock at the start of
 * the same transaction that will write. The singleton UPDATE waits for an
 * already-admitted writer, and a writer starting after OFF commits is denied.
 * Never hold this lock across provider network requests. Serializable retry
 * rechecks the setting instead of replaying a previously allowed decision.
 */
export async function assertCatalogWritable(tx: Prisma.TransactionClient) {
  try {
    const rows = await tx.$queryRaw<unknown[]>`
      SELECT show_products AS "showProducts" FROM public.catalog_settings
      WHERE id = 1 FOR SHARE
    `;
    const parsed = catalogVisibilitySchema.safeParse(rows[0]);
    if (rows.length !== 1 || !parsed.success || !parsed.data.showProducts) throw new CatalogUnavailableError();
  } catch (error) {
    if (isRetryableTransactionError(error)) throw error;
    throw new CatalogUnavailableError();
  }
}
