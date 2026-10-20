import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import {
  decideHcpRequestSchema,
  hcpRequestIdSchema,
  hcpRequestListQuerySchema,
} from "@repo/shared-schema";
import { requirePermissions } from "../../../middlewares/require-auth";
import {
  HcpRequestServiceError,
  hcpRequestsService,
  toHcpRequestDto,
} from "./hcp-requests.service";

export const hcpRequestsRouter = Router();

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

function handleError(err: unknown, res: Response, next: NextFunction) {
  if (err instanceof HcpRequestServiceError) {
    return res.status(err.statusCode).json({ error: err.message });
  }
  return next(err);
}

hcpRequestsRouter.get(
  "/",
  requirePermissions("hcp_requests.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = hcpRequestListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);
      const result = await hcpRequestsService.findPage(parsed.data);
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

hcpRequestsRouter.get(
  "/counter",
  requirePermissions("hcp_requests.view"),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const pending = await hcpRequestsService.countPending();
      return res.json({ data: { pending } });
    } catch (err) {
      return handleError(err, res, next);
    }
  },
);

hcpRequestsRouter.get(
  "/:id",
  requirePermissions("hcp_requests.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsedId = hcpRequestIdSchema.safeParse(req.params.id);
      if (!parsedId.success) return validationError(res, parsedId.error.issues);
      const profile = await hcpRequestsService.findById(parsedId.data);
      if (!profile)
        return res.status(404).json({ error: "HCP request not found" });
      return res.json({ data: toHcpRequestDto(profile) });
    } catch (err) {
      return handleError(err, res, next);
    }
  },
);

hcpRequestsRouter.patch(
  "/:id/decision",
  requirePermissions("hcp_requests.update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsedId = hcpRequestIdSchema.safeParse(req.params.id);
      if (!parsedId.success) return validationError(res, parsedId.error.issues);
      const parsed = decideHcpRequestSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);
      const profile = await hcpRequestsService.decide(
        parsedId.data,
        parsed.data,
      );
      return res.json({ data: toHcpRequestDto(profile) });
    } catch (err) {
      return handleError(err, res, next);
    }
  },
);
