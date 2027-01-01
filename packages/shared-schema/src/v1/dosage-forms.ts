import { catalogApiNotFoundSchema } from "./catalog-settings";
import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";

/** Icons are small glyphs shown next to the name: at most 128x128 px. */
export const DOSAGE_FORM_ICON_MAX_DIMENSION = 128;
export const DOSAGE_FORM_NAME_MAX_LENGTH = 100;

export const dosageFormIdParamSchema = z.string().uuid();

export const createDosageFormRequestSchema = z
  .object({
    name: z.string().trim().min(1).max(DOSAGE_FORM_NAME_MAX_LENGTH),
    iconUrl: z.string().trim().url(),
    iconPublicId: z.string().trim().min(1).max(255).nullable().optional(),
  })
  .strict();

/** What a product carries about its dosage form. */
export const dosageFormSummaryDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  /** Null only for forms seeded before icons existed (Tablet, Syrup). */
  iconUrl: z.string().nullable(),
});

export const dosageFormDtoSchema = dosageFormSummaryDtoSchema.extend({
  iconPublicId: z.string().nullable(),
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
});

export const dosageFormApi = makeApi([
  {
    method: "get",
    path: "/api/v1/admin/dosage-forms",
    alias: "listDosageForms",
    description: "All dosage forms, sorted by name (no pagination).",
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: dataResponseSchema(z.array(dosageFormDtoSchema)),
  },
  {
    method: "post",
    path: "/api/v1/admin/dosage-forms",
    alias: "createDosageForm",
    parameters: [
      { name: "body", type: "Body", schema: createDosageFormRequestSchema },
    ],
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: dataResponseSchema(dosageFormDtoSchema),
  },
  {
    method: "delete",
    path: "/api/v1/admin/dosage-forms/:id",
    alias: "deleteDosageForm",
    parameters: [
      { name: "id", type: "Path", schema: dosageFormIdParamSchema },
    ],
    errors: [{ status: 404, schema: catalogApiNotFoundSchema }],
    response: dataResponseSchema(dosageFormDtoSchema),
  },
]);

export type CreateDosageFormRequest = z.infer<
  typeof createDosageFormRequestSchema
>;
export type DosageFormSummaryDto = z.infer<typeof dosageFormSummaryDtoSchema>;
export type DosageFormDto = z.infer<typeof dosageFormDtoSchema>;
