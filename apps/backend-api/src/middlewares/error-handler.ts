import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { Prisma } from "../generated/prisma/client";
import { catalogUnavailableResponse } from "@repo/shared-schema";
import { CatalogUnavailableError } from "../modules/v1/catalog-settings/catalog-availability";
import { isRetryableTransactionError } from "../config/transaction";

type HttpErrorShape = { status: number; body: Record<string, unknown>; headers?: Record<string, string> };

function knownError(err: unknown): HttpErrorShape | null {
  if (err instanceof CatalogUnavailableError) return { status: 404, body: catalogUnavailableResponse, headers: { "Cache-Control": "no-store" } };
  if (isRetryableTransactionError(err)) {
    return {
      status: 409,
      body: { error: "The record was changed concurrently. Please retry." },
      headers: { "Retry-After": "1" },
    };
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case "P2002":
        return { status: 409, body: { error: "A record with these values already exists" } };
      case "P2003":
        return { status: 409, body: { error: "The record is referenced by or references missing data" } };
      case "P2025":
        return { status: 404, body: { error: "Not found" } };
    }
  }
  if (err instanceof ZodError) {
    return { status: 400, body: { error: "Validation failed", issues: err.issues } };
  }
  const type = (err as { type?: unknown } | null)?.type;
  if (type === "entity.parse.failed") {
    return { status: 400, body: { error: "Malformed JSON body" } };
  }
  if (type === "entity.too.large") {
    return { status: 413, body: { error: "Request body too large" } };
  }
  return null;
}

// Kept last in the middleware chain. Never echoes internal error messages
// (Prisma/pg messages contain table, column and constraint names).
export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
) {
  const known = knownError(err);
  if (known) {
    for (const [key, value] of Object.entries(known.headers ?? {})) res.setHeader(key, value);
    return res.status(known.status).json(known.body);
  }

  const errorId = randomUUID();
  // Database error messages/stacks can contain query/input values, including
  // private editorial review feedback. Keep these requests out of raw logs.
  const privateEditorial = /^\/api\/v1\/admin\/news(?:\/|$|\?)/.test(req.originalUrl);
  const privateContact = /^\/api\/v1\/(?:public\/contact|internal\/contact-delivery|admin\/contact-delivery)(?:\/|$|\?)/.test(req.originalUrl);
  const privateSearch = /^\/api\/v1\/public\/news(?:\?|$)/.test(req.originalUrl) && req.originalUrl.includes("?");
  const redactDetails = privateEditorial || privateContact || privateSearch;
  console.error(
    JSON.stringify({
      level: "error",
      errorId,
      method: req.method,
      path: privateContact ? "contact-delivery" : privateEditorial || privateSearch ? req.originalUrl.split("?")[0] : req.originalUrl,
      name: err instanceof Error ? err.name : typeof err,
      message: privateContact ? "Contact request failed" : privateEditorial ? "Editorial request failed" : privateSearch ? "Public news request failed" : err instanceof Error ? err.message : String(err),
      stack: !redactDetails && err instanceof Error ? err.stack : undefined,
    }),
  );
  return res.status(500).json({ error: "Internal server error", errorId });
}
