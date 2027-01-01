import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { catalogNoStore, requireCatalogEnabled } from "../catalog-settings/catalog-availability";
import { createGeneralProductRequestSchema, updateGeneralProductRequestSchema, publishGeneralProductRequestSchema } from "@repo/shared-schema";
import { generalProductsService } from "./general-products.service";
import { requirePermissions } from "../../../middlewares/require-auth";
import {
  attachProductImageRequestSchema,
  createProductSchema,
  productIdParamSchema,
  productListQuerySchema,
  publishProductSchema,
  updateProductSchema,
} from "./products.schema";
import {
  ProductServiceError,
  productsService,
  toProductDto,
  toProductListItemDto,
} from "./products.service";

export const productsRouter = Router();
productsRouter.use(catalogNoStore);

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
  if (err instanceof ProductServiceError) {
    return res.status(err.status).json({ error: err.message });
  }

  return next(err);
}

productsRouter.get(
  "/",
  requirePermissions("products.view"),
  requireCatalogEnabled,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = productListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const { products, total } = await productsService.findPage(parsed.data);
      return res.json({
        data: products.map(toProductListItemDto),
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

productsRouter.get(
  "/:id",
  requirePermissions("products.view"),
  requireCatalogEnabled,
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

// Separate explicit general writes. Never reinterpret historical clinical
// rows or let the legacy dashboard publish an eligible general product.
productsRouter.post("/general", requirePermissions("products.create"), requireCatalogEnabled, async(req,res,next)=>{
  try{
    const parsed=createGeneralProductRequestSchema.safeParse(req.body);
    if(!parsed.success)return validationError(res,parsed.error.issues);
    const row=await generalProductsService.create(parsed.data,req.authContext!.user.id);
    return res.status(201).json({data:toProductDto(row)});
  }catch(err){return handleProductError(err,res,next);}
});
productsRouter.put("/general/:id", requirePermissions("products.update"), requireCatalogEnabled, async(req,res,next)=>{
  try{
    const id=productIdParamSchema.safeParse(req.params.id),parsed=updateGeneralProductRequestSchema.safeParse(req.body);
    if(!id.success)return validationError(res,id.error.issues);
    if(!parsed.success)return validationError(res,parsed.error.issues);
    const row=await generalProductsService.update(id.data,parsed.data,req.authContext!.user.id);
    return res.json({data:toProductDto(row)});
  }catch(err){return handleProductError(err,res,next);}
});
productsRouter.post("/general/:id/publish", requirePermissions("products.update"), requireCatalogEnabled, async(req,res,next)=>{
  try{
    const id=productIdParamSchema.safeParse(req.params.id),parsed=publishGeneralProductRequestSchema.safeParse(req.body);
    if(!id.success)return validationError(res,id.error.issues);
    if(!parsed.success)return validationError(res,parsed.error.issues);
    const row=await generalProductsService.publish(id.data,parsed.data,req.authContext!.user.id);
    return res.json({data:toProductDto(row)});
  }catch(err){return handleProductError(err,res,next);}
});

productsRouter.post(
  "/",
  requirePermissions("products.create"),
  requireCatalogEnabled,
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
  requireCatalogEnabled,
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
  requireCatalogEnabled,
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

productsRouter.post(
  "/:id/images",
  requirePermissions("products.update"),
  requireCatalogEnabled,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const product = await findProductOr404(req.params.id, res);
      if (!product) return;

      const parsed = attachProductImageRequestSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const updatedProduct = await productsService.attachImage(
        product,
        parsed.data,
      );
      return res.status(201).json({ data: toProductDto(updatedProduct) });
    } catch (err) {
      return handleProductError(err, res, next);
    }
  },
);

productsRouter.delete(
  "/:id",
  requirePermissions("products.delete"),
  requireCatalogEnabled,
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
