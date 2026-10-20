import type { NextFunction, Request, Response } from "express";
import { resolveAuthContext } from "./require-auth";
import { ADMIN_ROLE_NAME, SUPER_ADMIN_ROLE_NAME } from "../modules/v1/roles/roles.service";

export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    const context = await resolveAuthContext(req);
    if (!context) return res.status(401).json({ error: "Invalid or missing bearer token" });

    if (
      !context.roleNames.includes(ADMIN_ROLE_NAME) &&
      !context.roleNames.includes(SUPER_ADMIN_ROLE_NAME)
    ) {
      return res.status(403).json({ error: "Admin role required" });
    }

    return next();
  } catch (err) {
    return next(err);
  }
}

export async function requireSuperAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const context = await resolveAuthContext(req);
    if (!context) {
      return res.status(401).json({ error: "Invalid or missing bearer token" });
    }

    if (!context.roleNames.includes(SUPER_ADMIN_ROLE_NAME)) {
      return res.status(403).json({ error: "Superadmin role required" });
    }

    return next();
  } catch (err) {
    return next(err);
  }
}
