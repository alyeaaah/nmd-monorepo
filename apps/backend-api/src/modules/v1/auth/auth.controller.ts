import type { NextFunction, Request, Response } from "express";
import { authService, AuthError } from "./auth.service";
import { resolveAuthContext } from "../../../middlewares/require-auth";
import { toAuthUser, type AuthSession } from "./auth.models";
import { env } from "../../../config/env";
import {
  clearSessionCookies,
  describeMissingSession,
  setSessionCookies,
} from "./session";
import {
  acceptStaffInvitationSchema,
  forgotPasswordSchema,
  googleAuthSchema,
  loginSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  validateResetTokenSchema,
  validateStaffInvitationSchema,
  verifyEmailSchema,
} from "./auth.schema";

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

function sendSession(res: Response, session: AuthSession) {
  setSessionCookies(res, session.token);
  return res.json({ data: { user: session.user } });
}

function handleAuthError(err: unknown, next: NextFunction, res: Response) {
  if (err instanceof AuthError) {
    if (err.retryAfterSeconds !== undefined) {
      res.setHeader("Retry-After", String(err.retryAfterSeconds));
    }
    return res.status(err.statusCode).json({
      error: err.message,
      ...(err.retryAfterSeconds !== undefined
        ? { retryAfterSeconds: err.retryAfterSeconds }
        : {}),
    });
  }

  return next(err);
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

      return sendSession(res, await authService.login(parsed.data));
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

  async resetPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = resetPasswordSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const data = await authService.resetPassword(parsed.data);
      return res.json({ data });
    } catch (err) {
      return handleAuthError(err, next, res);
    }
  },

  async validateResetToken(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = validateResetTokenSchema.safeParse(req.body);
      // A malformed token can never match; answer like an unknown one.
      if (!parsed.success) return res.json({ data: { valid: false } });

      const data = await authService.validateResetToken(parsed.data);
      return res.json({ data });
    } catch (err) {
      return handleAuthError(err, next, res);
    }
  },

  async verifyEmail(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = verifyEmailSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const data = await authService.verifyEmail(parsed.data);
      return res.json({ data });
    } catch (err) {
      return handleAuthError(err, next, res);
    }
  },

  async resendVerification(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = resendVerificationSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const data = await authService.resendVerification(parsed.data);
      return res.json({ data });
    } catch (err) {
      return handleAuthError(err, next, res);
    }
  },

  async acceptStaffInvitation(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = acceptStaffInvitationSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      return sendSession(res, await authService.acceptStaffInvitation(parsed.data));
    } catch (err) {
      return handleAuthError(err, next, res);
    }
  },

  async validateStaffInvitation(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = validateStaffInvitationSchema.safeParse(req.body);
      // A malformed token can never match; answer like an unknown one.
      if (!parsed.success) {
        return res.json({ data: { valid: false, email: null, requiresPassword: false } });
      }

      const data = await authService.validateStaffInvitation(parsed.data);
      return res.json({ data });
    } catch (err) {
      return handleAuthError(err, next, res);
    }
  },

  async googleAuth(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = googleAuthSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      return sendSession(res, await authService.googleAuth(parsed.data));
    } catch (err) {
      return handleAuthError(err, next, res);
    }
  },

  logout(_req: Request, res: Response) {
    clearSessionCookies(res);
    return res.status(204).end();
  },

  async me(req: Request, res: Response, next: NextFunction) {
    res.set("Cache-Control", "no-store");
    try {
      const context = await resolveAuthContext(req);
      if (!context) {
        // Expired/revoked session: drop the (domain-scoped) cookies server-side
        // so frontends stop treating the visitor as signed in.
        const reason =
          env.NODE_ENV === "production" ? undefined : describeMissingSession(req);
        clearSessionCookies(res);
        return res
          .status(401)
          .json({ error: "Invalid or missing session", ...(reason ? { reason } : {}) });
      }

      return res.json({ data: toAuthUser(context.user, context.permissions, context) });
    } catch (err) {
      return handleAuthError(err, next, res);
    }
  },
};
