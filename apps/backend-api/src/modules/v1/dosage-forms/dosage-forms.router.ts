import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { catalogNoStore, requireCatalogEnabled } from "../catalog-settings/catalog-availability";
import {
  createDosageFormRequestSchema,
  dosageFormIdParamSchema,
} from "@repo/shared-schema";
import { requireAnyPermissions } from "../../../middlewares/require-auth";
import {
  DosageFormServiceError,
  dosageFormsService,
  toDosageFormDto,
} from "./dosage-forms.service";

export const dosageFormsRouter = Router();
dosageFormsRouter.use(catalogNoStore);

// Dosage forms are picked and managed from the product form, so anyone who
// can create or edit a product may add or remove one.
const canManage = requireAnyPermissions("products.create", "products.update");

function validationError(res: Response, issues: unknown) {
  return res.status(400).json({ error: "Validation failed", issues });
}

function handleDosageFormError(
  err: unknown,
  res: Response,
  next: NextFunction,
) {
  if (err instanceof DosageFormServiceError) {
    return res.status(err.status).json({ error: err.message });
  }
  return next(err);
}

dosageFormsRouter.get(
  "/",
  requireAnyPermissions("products.view", "products.create", "products.update"),
  requireCatalogEnabled,
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const dosageForms = await dosageFormsService.list();
      return res.json({ data: dosageForms.map(toDosageFormDto) });
    } catch (err) {
      return handleDosageFormError(err, res, next);
    }
  },
);

dosageFormsRouter.post(
  "/",
  canManage,
  requireCatalogEnabled,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const parsed = createDosageFormRequestSchema.safeParse(req.body);
      if (!parsed.success) return validationError(res, parsed.error.issues);

      const dosageForm = await dosageFormsService.create(parsed.data);
      return res.status(201).json({ data: toDosageFormDto(dosageForm) });
    } catch (err) {
      return handleDosageFormError(err, res, next);
    }
  },
);

dosageFormsRouter.delete(
  "/:id",
  canManage,
  requireCatalogEnabled,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const id = dosageFormIdParamSchema.safeParse(req.params.id);
      if (!id.success) return validationError(res, id.error.issues);

      const dosageForm = await dosageFormsService.findById(id.data);
      if (!dosageForm) {
        return res.status(404).json({ error: "Dosage form not found" });
      }

      const deleted = await dosageFormsService.softDelete(dosageForm);
      return res.json({ data: toDosageFormDto(deleted) });
    } catch (err) {
      return handleDosageFormError(err, res, next);
    }
  },
);
