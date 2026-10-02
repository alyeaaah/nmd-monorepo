import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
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
