import type { NextFunction, Request, Response } from "express";
import { authService } from "../modules/v1/auth/auth.service";

function bearerToken(req: Request) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice("Bearer ".length);
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  try {
    const token = bearerToken(req);
    if (!token) return res.status(401).json({ error: "Missing bearer token" });

    const user = await authService.findUserFromToken(token);
    if (!user) return res.status(401).json({ error: "Invalid bearer token" });

    if (!user.roles.includes("admin")) {
      return res.status(403).json({ error: "Admin role required" });
    }

    return next();
  } catch (err) {
    return next(err);
  }
}
