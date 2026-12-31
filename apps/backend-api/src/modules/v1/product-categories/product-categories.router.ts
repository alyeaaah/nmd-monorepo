import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { catalogNoStore, requireCatalogEnabled } from "../catalog-settings/catalog-availability";
import { requirePermissions } from "../../../middlewares/require-auth";
import {
  createProductCategorySchema,
  productCategoryIdParamSchema,
  productCategoryListQuerySchema,
  updateProductCategorySchema,
} from "./product-categories.schema";
import {
  ProductCategoryServiceError,
  productCategoriesService,
  toProductCategoryDto,
  toProductCategoryOptionDto,
} from "./product-categories.service";

export const productCategoriesRouter = Router();
productCategoriesRouter.use(catalogNoStore);

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

async function findCategoryOr404(id: string, res: Response) {
  const parsedId = productCategoryIdParamSchema.safeParse(id);
  if (!parsedId.success) {
    validationError(res, parsedId.error.issues);
    return null;
  }

  const category = await productCategoriesService.findById(parsedId.data);
  if (!category) {
    res.status(404).json({ error: "Product category not found" });
    return null;
  }

  return category;
}

function handleProductCategoryError(
  err: unknown,
  res: Response,
  next: NextFunction,
) {
  if (err instanceof ProductCategoryServiceError) {
    return res.status(err.status).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }

  return next(err);
}

productCategoriesRouter.get(
  "/",
  requirePermissions("product_categories.view"),
  requireCatalogEnabled,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = productCategoryListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const { categories, total } = await productCategoriesService.findPage(
        parsed.data,
      );
      return res.json({
        data: categories.map(toProductCategoryDto),
        meta: {
          page: parsed.data.page,
          pageSize: parsed.data.pageSize,
          total,
        },
      });
    } catch (err) {
      return handleProductCategoryError(err, res, next);
    }
  },
);

productCategoriesRouter.get(
  "/options",
  requirePermissions("product_categories.view"),
  requireCatalogEnabled,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = productCategoryListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const categories = await productCategoriesService.listOptions(
        parsed.data,
      );
      return res.json({ data: categories.map(toProductCategoryOptionDto) });
    } catch (err) {
      return handleProductCategoryError(err, res, next);
    }
  },
);

productCategoriesRouter.get(
  "/:id",
  requirePermissions("product_categories.view"),
  requireCatalogEnabled,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const category = await findCategoryOr404(req.params.id, res);
      if (!category) return;

      return res.json({ data: toProductCategoryDto(category) });
    } catch (err) {
      return handleProductCategoryError(err, res, next);
    }
  },
);

productCategoriesRouter.post(
  "/",
  requirePermissions("product_categories.create"),
  requireCatalogEnabled,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createProductCategorySchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const category = await productCategoriesService.create(parsed.data);
      return res.status(201).json({ data: toProductCategoryDto(category) });
    } catch (err) {
      return handleProductCategoryError(err, res, next);
    }
  },
);

async function updateCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const category = await findCategoryOr404(req.params.id, res);
    if (!category) return;

    const parsed = updateProductCategorySchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error.issues);

    const updatedCategory = await productCategoriesService.update(
      category,
      parsed.data,
    );
    return res.json({ data: toProductCategoryDto(updatedCategory) });
  } catch (err) {
    return handleProductCategoryError(err, res, next);
  }
}

productCategoriesRouter.put(
  "/:id",
  requirePermissions("product_categories.update"),
  requireCatalogEnabled,
  updateCategory,
);
productCategoriesRouter.patch(
  "/:id",
  requirePermissions("product_categories.update"),
  requireCatalogEnabled,
  updateCategory,
);

productCategoriesRouter.delete(
  "/:id",
  requirePermissions("product_categories.delete"),
  requireCatalogEnabled,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const category = await findCategoryOr404(req.params.id, res);
      if (!category) return;

      const deletedCategory =
        await productCategoriesService.softDelete(category);
      return res.json({ data: toProductCategoryDto(deletedCategory) });
    } catch (err) {
      return handleProductCategoryError(err, res, next);
    }
  },
);
