import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import {
  decideHcpRequestSchema,
  nmdRequestIdSchema,
  nmdRequestListQuerySchema,
} from "@repo/shared-schema";
import { requirePermissions } from "../../../middlewares/require-auth";
import {
  HcpRequestServiceError,
  nmdRequestsService,
  toHcpRequestDto,
} from "./nmd-requests.service";

export const nmdRequestsRouter = Router();

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

function handleError(err: unknown, res: Response, next: NextFunction) {
  if (err instanceof HcpRequestServiceError) {
    return res.status(err.statusCode).json({ error: err.message });
  }
  return next(err);
}

nmdRequestsRouter.get(
  "/",
  requirePermissions("nmd_requests.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = nmdRequestListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);
      const result = await nmdRequestsService.findPage(parsed.data);
      return res.json({
        data: result.requests,
        meta: {
          page: parsed.data.page,
          pageSize: parsed.data.pageSize,
          total: result.total,
        },
        summary: result.summary,
      });
    } catch (err) {
      return handleError(err, res, next);
    }
  },
);

nmdRequestsRouter.get(
  "/counter",
  requirePermissions("nmd_requests.view"),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const pending = await nmdRequestsService.countPending();
      return res.json({ data: { pending } });
    } catch (err) {
      return handleError(err, res, next);
    }
  },
);

nmdRequestsRouter.get(
  "/:id",
  requirePermissions("nmd_requests.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsedId = nmdRequestIdSchema.safeParse(req.params.id);
      if (!parsedId.success) return validationError(res, parsedId.error.issues);
      const profile = await nmdRequestsService.findById(parsedId.data);
      if (!profile)
        return res.status(404).json({ error: "NMD request not found" });
      return res.json({ data: toHcpRequestDto(profile) });
    } catch (err) {
      return handleError(err, res, next);
    }
  },
);

nmdRequestsRouter.patch(
  "/:id/decision",
  requirePermissions("nmd_requests.update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsedId = nmdRequestIdSchema.safeParse(req.params.id);
      if (!parsedId.success) return validationError(res, parsedId.error.issues);
      const parsed = decideHcpRequestSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);
      const profile = await nmdRequestsService.decide(
        parsedId.data,
        parsed.data,
      );
      return res.json({ data: toHcpRequestDto(profile) });
    } catch (err) {
      return handleError(err, res, next);
    }
  },
);
