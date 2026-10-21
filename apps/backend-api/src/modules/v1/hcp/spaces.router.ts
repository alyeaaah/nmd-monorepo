import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { hcpSpaceListQuerySchema, spaceIdSchema } from "@repo/shared-schema";
import { requirePermissions } from "../../../middlewares/require-auth";
import { HcpSpaceServiceError, hcpSpacesService } from "./spaces.service";

export const hcpSpacesRouter = Router();

function handleError(error: unknown, res: Response, next: NextFunction) {
  if (error instanceof HcpSpaceServiceError) {
    return res.status(error.statusCode).json({ error: error.message });
  }
  return next(error);
}

hcpSpacesRouter.get(
  "/",
  requirePermissions("spaces.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = hcpSpaceListQuerySchema.safeParse(req.query);
      if (!query.success) {
        return res
          .status(400)
          .json({ error: "Validation failed", issues: query.error.issues });
      }
      const result = await hcpSpacesService.list(
        req.authContext!.user.id,
        query.data,
      );
      return res.json({
        data: result.spaces,
        meta: {
          page: query.data.page,
          pageSize: query.data.pageSize,
          total: result.total,
        },
      });
    } catch (error) {
      return handleError(error, res, next);
    }
  },
);

hcpSpacesRouter.post(
  "/:id/join",
  requirePermissions("spaces.update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = spaceIdSchema.safeParse(req.params.id);
      if (!id.success) {
        return res
          .status(400)
          .json({ error: "Validation failed", issues: id.error.issues });
      }
      const membership = await hcpSpacesService.join(
        req.authContext!.user.id,
        id.data,
      );
      return res.status(201).json({
        data: {
          spaceId: id.data,
          joinStatus: membership.status.toLowerCase(),
        },
      });
    } catch (error) {
      return handleError(error, res, next);
    }
  },
);
