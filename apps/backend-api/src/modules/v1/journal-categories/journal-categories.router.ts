import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { requirePermissions } from "../../../middlewares/require-auth";
import {
  createJournalCategorySchema,
  journalCategoryIdParamSchema,
  journalCategoryListQuerySchema,
  updateJournalCategorySchema,
} from "./journal-categories.schema";
import {
  JournalCategoryServiceError,
  journalCategoriesService,
  toJournalCategoryDto,
  toJournalCategoryOptionDto,
} from "./journal-categories.service";

export const journalCategoriesRouter = Router();

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

async function findCategoryOr404(id: string, res: Response) {
  const parsedId = journalCategoryIdParamSchema.safeParse(id);
  if (!parsedId.success) {
    validationError(res, parsedId.error.issues);
    return null;
  }

  const category = await journalCategoriesService.findById(parsedId.data);
  if (!category) {
    res.status(404).json({ error: "Journal category not found" });
    return null;
  }

  return category;
}

function handleJournalCategoryError(
  err: unknown,
  res: Response,
  next: NextFunction,
) {
  if (err instanceof JournalCategoryServiceError) {
    return res.status(err.status).json({ error: err.message });
  }

  return next(err);
}

function canAccessCategoryOptions(req: Request) {
  const permissions = new Set(req.authContext?.permissions ?? []);
  return (
    permissions.has("journals.create") || permissions.has("journals.update")
  );
}

journalCategoriesRouter.get(
  "/",
  requirePermissions("journal_categories.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = journalCategoryListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const { categories, total } = await journalCategoriesService.findPage(
        parsed.data,
      );
      return res.json({
        data: categories.map(toJournalCategoryDto),
        meta: {
          page: parsed.data.page,
          pageSize: parsed.data.pageSize,
          total,
        },
      });
    } catch (err) {
      return handleJournalCategoryError(err, res, next);
    }
  },
);

journalCategoriesRouter.get(
  "/options",
  requirePermissions("journals.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!canAccessCategoryOptions(req)) {
        return res.status(403).json({ error: "Insufficient permissions" });
      }

      const parsed = journalCategoryListQuerySchema.safeParse(req.query);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const categories = await journalCategoriesService.listOptions(
        parsed.data,
      );
      return res.json({ data: categories.map(toJournalCategoryOptionDto) });
    } catch (err) {
      return handleJournalCategoryError(err, res, next);
    }
  },
);

journalCategoriesRouter.get(
  "/:id",
  requirePermissions("journal_categories.view"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const category = await findCategoryOr404(req.params.id, res);
      if (!category) return;

      return res.json({ data: toJournalCategoryDto(category) });
    } catch (err) {
      return handleJournalCategoryError(err, res, next);
    }
  },
);

journalCategoriesRouter.post(
  "/",
  requirePermissions("journal_categories.create"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createJournalCategorySchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const category = await journalCategoriesService.create(parsed.data);
      return res.status(201).json({ data: toJournalCategoryDto(category) });
    } catch (err) {
      return handleJournalCategoryError(err, res, next);
    }
  },
);

async function updateCategory(req: Request, res: Response, next: NextFunction) {
  try {
    const category = await findCategoryOr404(req.params.id, res);
    if (!category) return;

    const parsed = updateJournalCategorySchema.safeParse(req.body);
    if (!parsed.success) return validationError(res, parsed.error.issues);

    const updatedCategory = await journalCategoriesService.update(
      category,
      parsed.data,
    );
    return res.json({ data: toJournalCategoryDto(updatedCategory) });
  } catch (err) {
    return handleJournalCategoryError(err, res, next);
  }
}

journalCategoriesRouter.put(
  "/:id",
  requirePermissions("journal_categories.update"),
  updateCategory,
);
journalCategoriesRouter.patch(
  "/:id",
  requirePermissions("journal_categories.update"),
  updateCategory,
);

journalCategoriesRouter.delete(
  "/:id",
  requirePermissions("journal_categories.delete"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const category = await findCategoryOr404(req.params.id, res);
      if (!category) return;

      const deletedCategory =
        await journalCategoriesService.softDelete(category);
      return res.json({ data: toJournalCategoryDto(deletedCategory) });
    } catch (err) {
      return handleJournalCategoryError(err, res, next);
    }
  },
);
