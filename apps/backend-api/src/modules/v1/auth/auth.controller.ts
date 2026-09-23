import type { NextFunction, Request, Response } from "express";
import { authService, AuthError } from "./auth.service";
import {
  forgotPasswordSchema,
  googleAuthSchema,
  loginSchema,
  registerSchema
} from "./auth.schema";

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

function handleAuthError(err: unknown, next: NextFunction, res: Response) {
  if (err instanceof AuthError) {
    return res.status(err.statusCode).json({ error: err.message });
  }

  return next(err);
}

function bearerToken(req: Request) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice("Bearer ".length);
}

export const authController = {
  async register(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const data = await authService.register(parsed.data);
      return res.status(201).json({ data });
    } catch (err) {
      return handleAuthError(err, next, res);
    }
  },

  async login(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const data = await authService.login(parsed.data);
      return res.json({ data });
    } catch (err) {
      return handleAuthError(err, next, res);
    }
  },

  async forgotPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = forgotPasswordSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const data = await authService.forgotPassword(parsed.data);
      return res.json({ data });
    } catch (err) {
      return handleAuthError(err, next, res);
    }
  },

  async googleAuth(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = googleAuthSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const data = await authService.googleAuth(parsed.data);
      return res.json({ data });
    } catch (err) {
      return handleAuthError(err, next, res);
    }
  },

  async me(req: Request, res: Response, next: NextFunction) {
    try {
      const token = bearerToken(req);
      if (!token) return res.status(401).json({ error: "Missing bearer token" });

      const user = await authService.findUserFromToken(token);
      if (!user) return res.status(401).json({ error: "Invalid bearer token" });

      return res.json({ data: user });
    } catch (err) {
      return handleAuthError(err, next, res);
    }
  }
};
