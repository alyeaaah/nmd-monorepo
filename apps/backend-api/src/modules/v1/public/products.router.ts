import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { catalogNoStore, requireCatalogEnabled } from "../catalog-settings/catalog-availability";
import {
  productIdParamSchema,
  productListQuerySchema,
} from "../products/products.schema";
import {
  productsService,
  toPublicProductDto,
  toPublicProductListItemDto,
} from "../products/products.service";

export const publicProductsRouter = Router();
publicProductsRouter.use(catalogNoStore, requireCatalogEnabled);

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

publicProductsRouter.get(
  "/",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = productListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const { products, total } = await productsService.findPublicPage(
        parsed.data,
      );
      return res.json({
        data: products.map(toPublicProductListItemDto),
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

publicProductsRouter.get(
  "/latest",
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const product = await productsService.findLatestPublic();
      if (!product) return res.status(404).json({ error: "Product not found" });

      return res.json({ data: toPublicProductDto(product) });
    } catch (err) {
      return next(err);
    }
  },
);

publicProductsRouter.get(
  "/:id",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsedId = productIdParamSchema.safeParse(req.params.id);
      if (!parsedId.success) return validationError(res, parsedId.error.issues);

      const product = await productsService.findPublicById(parsedId.data);
      if (!product) return res.status(404).json({ error: "Product not found" });

      return res.json({ data: toPublicProductDto(product) });
    } catch (err) {
      return next(err);
    }
  },
);
