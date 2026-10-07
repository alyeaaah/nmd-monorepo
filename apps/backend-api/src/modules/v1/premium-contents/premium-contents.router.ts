import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { requirePermissions } from "../../../middlewares/require-auth";
import {
  createPremiumContentSchema,
  premiumContentIdParamSchema,
  premiumContentListQuerySchema,
  publishPremiumContentSchema,
  updatePremiumContentSchema,
} from "./premium-contents.schema";
import {
  PremiumContentServiceError,
  premiumContentService,
  toPremiumContentDto,
  toPremiumContentListItemDto,
} from "./premium-contents.service";

export const premiumContentsRouter = Router();

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

async function findPremiumContentOr404(id: string, res: Response) {
  const parsedId = premiumContentIdParamSchema.safeParse(id);
  if (!parsedId.success) {
    validationError(res, parsedId.error.issues);
    return null;
  }

  const premiumContent = await premiumContentService.findById(parsedId.data);
  if (!premiumContent) {
    res.status(404).json({ error: "Premium content not found" });
    return null;
  }

  return premiumContent;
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

premiumContentsRouter.get(
  "/",
  requirePermissions("premium_content.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = premiumContentListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const { premiumContents, total } =
        await premiumContentService.findPage(parsed.data);
      return res.json({
        data: premiumContents.map(toPremiumContentListItemDto),
        meta: {
          page: parsed.data.page,
          pageSize: parsed.data.pageSize,
          total,
        },
      });
    } catch (err) {
      return handlePremiumContentError(err, res, next);
    }
  },
);

premiumContentsRouter.get(
  "/:id",
  requirePermissions("premium_content.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const premiumContent = await findPremiumContentOr404(req.params.id, res);
      if (!premiumContent) return;

      return res.json({ data: toPremiumContentDto(premiumContent) });
    } catch (err) {
      return handlePremiumContentError(err, res, next);
    }
  },
);

premiumContentsRouter.post(
  "/",
  requirePermissions("premium_content.create"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createPremiumContentSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const premiumContent = await premiumContentService.create(parsed.data);
      return res.status(201).json({ data: toPremiumContentDto(premiumContent) });
    } catch (err) {
      return handlePremiumContentError(err, res, next);
    }
  },
);

async function updatePremiumContent(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const premiumContent = await findPremiumContentOr404(req.params.id, res);
    if (!premiumContent) return;

    const parsed = updatePremiumContentSchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error.issues);

    const updatedPremiumContent = await premiumContentService.update(
      premiumContent,
      parsed.data,
    );
    return res.json({ data: toPremiumContentDto(updatedPremiumContent) });
  } catch (err) {
    return handlePremiumContentError(err, res, next);
  }
}

premiumContentsRouter.put(
  "/:id",
  requirePermissions("premium_content.update"),
  updatePremiumContent,
);
premiumContentsRouter.patch(
  "/:id",
  requirePermissions("premium_content.update"),
  updatePremiumContent,
);

premiumContentsRouter.post(
  "/:id/publish",
  requirePermissions("premium_content.update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const premiumContent = await findPremiumContentOr404(req.params.id, res);
      if (!premiumContent) return;

      const parsed = publishPremiumContentSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const publishedPremiumContent = await premiumContentService.publish(
        premiumContent,
        parsed.data,
      );
      return res.json({ data: toPremiumContentDto(publishedPremiumContent) });
    } catch (err) {
      return handlePremiumContentError(err, res, next);
    }
  },
);

premiumContentsRouter.delete(
  "/:id",
  requirePermissions("premium_content.delete"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const premiumContent = await findPremiumContentOr404(req.params.id, res);
      if (!premiumContent) return;

      const deletedPremiumContent =
        await premiumContentService.softDelete(premiumContent);
      return res.json({ data: toPremiumContentDto(deletedPremiumContent) });
    } catch (err) {
      return handlePremiumContentError(err, res, next);
    }
  },
);
