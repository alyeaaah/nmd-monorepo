import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import {
  submitHcpProfileRequestSchema,
  updateHcpProfileRequestSchema,
} from "@repo/shared-schema";
import { requirePermissions } from "../../../middlewares/require-auth";
import {
  HcpProfileServiceError,
  nmdProfileService,
} from "./profile.service";

export const nmdProfileRouter = Router();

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

nmdProfileRouter.get(
  "/",
  requirePermissions("nmd_profile.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = currentUserId(req);
      if (!userId) return res.status(401).json({ error: "Missing user" });

      const profile = await nmdProfileService.get(userId);
      return res.json({ data: profile });
    } catch (err) {
      return handleHcpProfileError(err, res, next);
    }
  },
);

nmdProfileRouter.put(
  "/",
  requirePermissions("nmd_profile.update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = currentUserId(req);
      if (!userId) return res.status(401).json({ error: "Missing user" });

      const parsed = submitHcpProfileRequestSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const profile = await nmdProfileService.submit(userId, parsed.data);
      return res.json({ data: profile });
    } catch (err) {
      return handleHcpProfileError(err, res, next);
    }
  },
);

nmdProfileRouter.patch(
  "/",
  requirePermissions("nmd_profile.update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = currentUserId(req);
      if (!userId) return res.status(401).json({ error: "Missing user" });

      const parsed = updateHcpProfileRequestSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const profile = await nmdProfileService.update(userId, parsed.data);
      return res.json({ data: profile });
    } catch (err) {
      return handleHcpProfileError(err, res, next);
    }
  },
);
