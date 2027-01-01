import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { catalogNoStore, requireCatalogEnabled } from "../catalog-settings/catalog-availability";
import { productCategoryListQuerySchema } from "../product-categories/product-categories.schema";
import {
  productCategoriesService,
} from "../product-categories/product-categories.service";

export const publicProductCategoriesRouter = Router();
publicProductCategoriesRouter.use(catalogNoStore, requireCatalogEnabled);

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

publicProductCategoriesRouter.get(
  "/",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = productCategoryListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const { categories, total } =
        await productCategoriesService.findPublicPage(parsed.data);
      return res.json({
        data: categories.map(category => ({id:category.id.toString(),name:category.name})),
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
