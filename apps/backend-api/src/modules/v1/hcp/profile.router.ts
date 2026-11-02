import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import {
  submitHcpProfileRequestSchema,
  updateHcpProfileRequestSchema,
} from "@repo/shared-schema";
import { requirePermissions } from "../../../middlewares/require-auth";
import {
  HcpProfileServiceError,
  hcpProfileService,
} from "./profile.service";

export const hcpProfileRouter = Router();

function currentUserId(req: Request) {
  return req.authContext?.user.id;
}

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

function handleHcpProfileError(
  err: unknown,
  res: Response,
  next: NextFunction,
) {
  if (err instanceof HcpProfileServiceError) {
    return res.status(err.status).json({ error: err.message });
  }

  return next(err);
}

hcpProfileRouter.get(
  "/",
  requirePermissions("hcp_profile.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = currentUserId(req);
      if (!userId) return res.status(401).json({ error: "Missing user" });

      const profile = await hcpProfileService.get(userId);
      return res.json({ data: profile });
    } catch (err) {
      return handleHcpProfileError(err, res, next);
    }
  },
);

hcpProfileRouter.put(
  "/",
  requirePermissions("hcp_profile.update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = currentUserId(req);
      if (!userId) return res.status(401).json({ error: "Missing user" });

      const parsed = submitHcpProfileRequestSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const profile = await hcpProfileService.submit(userId, parsed.data);
      return res.json({ data: profile });
    } catch (err) {
      return handleHcpProfileError(err, res, next);
    }
  },
);

hcpProfileRouter.patch(
  "/",
  requirePermissions("hcp_profile.update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = currentUserId(req);
      if (!userId) return res.status(401).json({ error: "Missing user" });

      const parsed = updateHcpProfileRequestSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const profile = await hcpProfileService.update(userId, parsed.data);
      return res.json({ data: profile });
    } catch (err) {
      return handleHcpProfileError(err, res, next);
    }
  },
);
