import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { requirePermissions } from "../../../middlewares/require-auth";
import {
  createNewsCategorySchema,
  newsCategoryIdParamSchema,
  newsCategoryListQuerySchema,
  updateNewsCategorySchema,
} from "./news-categories.schema";
import {
  NewsCategoryServiceError,
  newsCategoriesService,
  toNewsCategoryDto,
  toNewsCategoryOptionDto,
} from "./news-categories.service";

export const newsCategoriesRouter = Router();

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

async function findCategoryOr404(id: string, res: Response) {
  const parsedId = newsCategoryIdParamSchema.safeParse(id);
  if (!parsedId.success) {
    validationError(res, parsedId.error.issues);
    return null;
  }

  const category = await newsCategoriesService.findById(parsedId.data);
  if (!category) {
    res.status(404).json({ error: "News category not found" });
    return null;
  }

  return category;
}

function handleNewsCategoryError(
  err: unknown,
  res: Response,
  next: NextFunction,
) {
  if (err instanceof NewsCategoryServiceError) {
    return res.status(err.status).json({ error: err.message });
  }

  return next(err);
}

function canAccessCategoryOptions(req: Request) {
  const permissions = new Set(req.authContext?.permissions ?? []);
  return (
    permissions.has("news.create") || permissions.has("news.update")
  );
}

newsCategoriesRouter.get(
  "/",
  requirePermissions("news_categories.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = newsCategoryListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const { categories, total } = await newsCategoriesService.findPage(
        parsed.data,
      );
      return res.json({
        data: categories.map(toNewsCategoryDto),
        meta: {
          page: parsed.data.page,
          pageSize: parsed.data.pageSize,
          total,
        },
      });
    } catch (err) {
      return handleNewsCategoryError(err, res, next);
    }
  },
);

newsCategoriesRouter.get(
  "/options",
  requirePermissions("news.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!canAccessCategoryOptions(req)) {
        return res.status(403).json({ error: "Insufficient permissions" });
      }

      const parsed = newsCategoryListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const categories = await newsCategoriesService.listOptions(
        parsed.data,
      );
      return res.json({ data: categories.map(toNewsCategoryOptionDto) });
    } catch (err) {
      return handleNewsCategoryError(err, res, next);
    }
  },
);

newsCategoriesRouter.get(
  "/:id",
  requirePermissions("news_categories.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const category = await findCategoryOr404(req.params.id, res);
      if (!category) return;

      return res.json({ data: toNewsCategoryDto(category) });
    } catch (err) {
      return handleNewsCategoryError(err, res, next);
    }
  },
);

newsCategoriesRouter.post(
  "/",
  requirePermissions("news_categories.create"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createNewsCategorySchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const category = await newsCategoriesService.create(parsed.data);
      return res.status(201).json({ data: toNewsCategoryDto(category) });
    } catch (err) {
      return handleNewsCategoryError(err, res, next);
    }
  },
);

async function updateCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const category = await findCategoryOr404(req.params.id, res);
    if (!category) return;

    const parsed = updateNewsCategorySchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error.issues);

    const updatedCategory = await newsCategoriesService.update(
      category,
      parsed.data,
    );
    return res.json({ data: toNewsCategoryDto(updatedCategory) });
  } catch (err) {
    return handleNewsCategoryError(err, res, next);
  }
}

newsCategoriesRouter.put(
  "/:id",
  requirePermissions("news_categories.update"),
  updateCategory,
);
newsCategoriesRouter.patch(
  "/:id",
  requirePermissions("news_categories.update"),
  updateCategory,
);

newsCategoriesRouter.delete(
  "/:id",
  requirePermissions("news_categories.delete"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const category = await findCategoryOr404(req.params.id, res);
      if (!category) return;

      const deletedCategory =
        await newsCategoriesService.softDelete(category);
      return res.json({ data: toNewsCategoryDto(deletedCategory) });
    } catch (err) {
      return handleNewsCategoryError(err, res, next);
    }
  },
);
