import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import {
  hcpPremiumContentListQuerySchema,
  premiumContentIdParamSchema,
} from "@repo/shared-schema";
import { requirePermissions } from "../../../middlewares/require-auth";
import {
  PremiumContentServiceError,
  premiumContentService,
  toPremiumContentListItemDto,
  toPremiumContentDto,
} from "../premium-contents/premium-contents.service";

export const hcpPremiumContentsRouter = Router();

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

function handlePremiumContentError(
  err: unknown,
  res: Response,
  next: NextFunction,
) {
  if (err instanceof PremiumContentServiceError) {
    return res.status(err.status).json({ error: err.message });
  }

  return next(err);
}

hcpPremiumContentsRouter.get(
  "/",
  requirePermissions("hcp_premium_content.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = hcpPremiumContentListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const { premiumContents, total, therapeuticAreas, years } =
        await premiumContentService.findHcpPage(parsed.data);

      return res.json({
        data: premiumContents.map(toPremiumContentListItemDto),
        meta: {
          page: parsed.data.page,
          pageSize: parsed.data.pageSize,
          total,
        },
        filters: { therapeuticAreas, years },
      });
    } catch (err) {
      return handlePremiumContentError(err, res, next);
    }
  },
);

hcpPremiumContentsRouter.get(
  "/:id",
  requirePermissions("hcp_premium_content.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = premiumContentIdParamSchema.safeParse(req.params.id);
      if (!parsed.success) return validationError(res, parsed.error.issues);
      const content = await premiumContentService.findPublishedById(
        parsed.data,
      );
      if (!content)
        return res.status(404).json({ error: "Premium content not found" });
      return res.json({ data: toPremiumContentDto(content) });
    } catch (err) {
      return handlePremiumContentError(err, res, next);
    }
  },
);
