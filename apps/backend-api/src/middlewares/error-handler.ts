import { Request, Response, NextFunction } from "express";

// Kept last in the middleware chain (see server.ts). Any `next(err)` call
// from a router ends up here instead of leaking a raw stack trace to clients.
export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  console.error(err);
  const message = err instanceof Error ? err.message : "Internal server error";
  res.status(500).json({ error: message });
}
