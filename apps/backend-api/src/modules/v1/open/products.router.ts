import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { catalogNoStore, requireCatalogEnabled } from "../catalog-settings/catalog-availability";
import { openProductListQuerySchema } from "@repo/shared-schema";
import { requirePermissions } from "../../../middlewares/require-auth";
import { openProductsService } from "./products.service";

export const openProductsRouter = Router();
openProductsRouter.use(catalogNoStore);

openProductsRouter.get(
  "/",
  requirePermissions("products.view"),
  requireCatalogEnabled,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = openProductListQuerySchema.safeParse(req.query);
      if (!query.success) {
        return res.status(400).json({
          error: "Validation failed",
          issues: query.error.issues,
        });
      }

      const result = await openProductsService.findPage(query.data);
      return res.json({
        data: result.products,
        meta: {
          page: query.data.page,
          pageSize: query.data.pageSize,
          total: result.total,
        },
      });
    } catch (error) {
      return next(error);
    }
  },
);
