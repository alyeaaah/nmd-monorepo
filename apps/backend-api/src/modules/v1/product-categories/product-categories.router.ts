import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { requirePermissions } from "../../../middlewares/require-auth";
import {
  createProductCategorySchema,
  productCategoryIdParamSchema,
  updateProductCategorySchema
} from "./product-categories.schema";
import {
  productCategoriesService,
  toProductCategoryDto
} from "./product-categories.service";

export const productCategoriesRouter = Router();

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

productCategoriesRouter.get("/", requirePermissions("product_categories.view"), async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const categories = await productCategoriesService.findAll();
    return res.json({ data: categories.map(toProductCategoryDto) });
  } catch (err) {
    return next(err);
  }
});

productCategoriesRouter.get("/:id", requirePermissions("product_categories.view"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const category = await findCategoryOr404(req.params.id, res);
    if (!category) return;

    return res.json({ data: toProductCategoryDto(category) });
  } catch (err) {
    return next(err);
  }
});

productCategoriesRouter.post("/", requirePermissions("product_categories.create"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const parsed = createProductCategorySchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error.issues);

    const category = await productCategoriesService.create(parsed.data);
    return res.status(201).json({ data: toProductCategoryDto(category) });
  } catch (err) {
    return next(err);
  }
});

productCategoriesRouter.put("/:id", requirePermissions("product_categories.update"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const category = await findCategoryOr404(req.params.id, res);
    if (!category) return;

    const parsed = updateProductCategorySchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error.issues);

    const updatedCategory = await productCategoriesService.update(category, parsed.data);
    return res.json({ data: toProductCategoryDto(updatedCategory) });
  } catch (err) {
    return next(err);
  }
});

productCategoriesRouter.delete("/:id", requirePermissions("product_categories.delete"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const category = await findCategoryOr404(req.params.id, res);
    if (!category) return;

    const deletedCategory = await productCategoriesService.softDelete(category);
    return res.json({ data: toProductCategoryDto(deletedCategory) });
  } catch (err) {
    return next(err);
  }
});
