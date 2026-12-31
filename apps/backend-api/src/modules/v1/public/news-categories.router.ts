import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { newsCategorySlugParamSchema } from "@repo/shared-schema";
import { newsCategoryListQuerySchema } from "../news-categories/news-categories.schema";
import {
  newsCategoriesService,
  toNewsCategoryDto,
} from "../news-categories/news-categories.service";

export const publicNewsCategoriesRouter = Router();

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

publicNewsCategoriesRouter.get(
  "/",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = newsCategoryListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const { categories, total } =
        await newsCategoriesService.findPublicPage(parsed.data);
      return res.json({
        data: categories.map(toNewsCategoryDto),
        meta: {
          page: parsed.data.page,
          pageSize: parsed.data.pageSize,
          total,
        },
      });
    } catch (err) {
      return next(err);
    }
  },
);

publicNewsCategoriesRouter.get("/:slug", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = newsCategorySlugParamSchema.safeParse(req.params.slug);
    if (!parsed.success) return res.status(404).json({ error: "News category not found" });
    const category = await newsCategoriesService.findPublicBySlug(parsed.data);
    if (!category) return res.status(404).json({ error: "News category not found" });
    return res.json({ data: toNewsCategoryDto(category) });
  } catch (err) {
    return next(err);
  }
});
