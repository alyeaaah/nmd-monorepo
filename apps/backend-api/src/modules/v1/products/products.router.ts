import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { requirePermissions } from "../../../middlewares/require-auth";
import {
  createProductSchema,
  productIdParamSchema,
  publishProductSchema,
  updateProductSchema,
} from "./products.schema";
import { productsService, toProductDto } from "./products.service";

export const productsRouter = Router();

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

async function findProductOr404(id: string, res: Response) {
  const parsedId = productIdParamSchema.safeParse(id);
  if (!parsedId.success) {
    validationError(res, parsedId.error.issues);
    return null;
  }

  const product = await productsService.findById(parsedId.data);
  if (!product) {
    res.status(404).json({ error: "Product not found" });
    return null;
  }

  return product;
}

function handleProductError(err: unknown, res: Response, next: NextFunction) {
  if (err instanceof Error && err.message === "Product category not found") {
    return res.status(400).json({ error: err.message });
  }

  return next(err);
}

productsRouter.get(
  "/",
  requirePermissions("products.view"),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const products = await productsService.findAll();
      return res.json({ data: products.map(toProductDto) });
    } catch (err) {
      return next(err);
    }
  },
);

productsRouter.get(
  "/:id",
  requirePermissions("products.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const product = await findProductOr404(req.params.id, res);
      if (!product) return;

      return res.json({ data: toProductDto(product) });
    } catch (err) {
      return next(err);
    }
  },
);

productsRouter.post(
  "/",
  requirePermissions("products.create"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createProductSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const product = await productsService.create(parsed.data);
      return res.status(201).json({ data: toProductDto(product) });
    } catch (err) {
      return handleProductError(err, res, next);
    }
  },
);

productsRouter.put(
  "/:id",
  requirePermissions("products.update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const product = await findProductOr404(req.params.id, res);
      if (!product) return;

      const parsed = updateProductSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const updatedProduct = await productsService.update(product, parsed.data);
      return res.json({ data: toProductDto(updatedProduct) });
    } catch (err) {
      return handleProductError(err, res, next);
    }
  },
);

productsRouter.post(
  "/:id/publish",
  requirePermissions("products.update"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const product = await findProductOr404(req.params.id, res);
      if (!product) return;

      const parsed = publishProductSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const publishedProduct = await productsService.publish(
        product,
        parsed.data,
      );
      return res.json({ data: toProductDto(publishedProduct) });
    } catch (err) {
      return handleProductError(err, res, next);
    }
  },
);

productsRouter.delete(
  "/:id",
  requirePermissions("products.delete"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const product = await findProductOr404(req.params.id, res);
      if (!product) return;

      const deletedProduct = await productsService.softDelete(product);
      return res.json({ data: toProductDto(deletedProduct) });
    } catch (err) {
      return next(err);
    }
  },
);
