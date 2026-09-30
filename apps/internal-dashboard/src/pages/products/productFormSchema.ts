import { z } from "zod";
import {
  createProductRequestSchema,
  dosageFormSchema,
  productCategoryIdParamSchema,
  updateProductRequestSchema,
} from "@repo/shared-schema/v1";
import type { ProductDto } from "@repo/shared-schema/v1";

/**
 * Friendly display labels for the dosage form contract values.
 * The backend contract uses `tablet` / `syrup`; the form exposes them
 * with human-readable labels without leaking machine values.
 */
export const dosageFormLabels: Record<
  z.infer<typeof dosageFormSchema>,
  string
> = {
  tablet: "Tablet",
  syrup: "Syrup",
};

export const dosageFormOptions = (
  Object.keys(dosageFormLabels) as Array<z.infer<typeof dosageFormSchema>>
).map((value) => ({
  value,
  label: dosageFormLabels[value],
}));

/**
 * Form-level representation of the "basic information / details" section.
 *
 * The form deliberately keeps empty optional strings as `null` (instead of
 * empty strings) so incomplete drafts remain distinguishable from published
 * required fields. Values are trimmed and empty strings are normalized to
 * `null` before they reach the DTO mapping.
 */
function nullishText(value: unknown) {
  if (typeof value === "string" && value.trim() === "") return null;
  return value;
}

export const productFormSchema = z.object({
  name: z.string().trim().min(1, "Product Name is required.").max(255),
  categoryId: productCategoryIdParamSchema
    .nullable()
    .optional()
    .transform((value) => value ?? null),
  dosageForm: dosageFormSchema.nullable().optional(),
  isActive: z.boolean(),
  indication: z
    .preprocess(nullishText, z.string().trim().nullable().optional())
    .transform((value) => value ?? null),
  composition: z
    .preprocess(nullishText, z.string().trim().nullable().optional())
    .transform((value) => value ?? null),
  package: z
    .preprocess(nullishText, z.string().trim().max(255).nullable().optional())
    .transform((value) => value ?? null),
  flavour: z
    .preprocess(nullishText, z.string().trim().max(100).nullable().optional())
    .transform((value) => value ?? null),
  atcClassification: z
    .preprocess(nullishText, z.string().trim().max(50).nullable().optional())
    .transform((value) => value ?? null),
});

export type ProductFormValues = z.infer<typeof productFormSchema>;

export const defaultProductFormValues: ProductFormValues = {
  name: "",
  categoryId: null,
  dosageForm: null,
  isActive: true,
  indication: null,
  composition: null,
  package: null,
  flavour: null,
  atcClassification: null,
};

export function valuesFromProduct(product?: ProductDto): ProductFormValues {
  if (!product) return defaultProductFormValues;

  return {
    name: product.name,
    categoryId: product.categoryId ?? null,
    dosageForm: product.dosageForm ?? null,
    isActive: product.isActive,
    indication: product.indication ?? null,
    composition: product.composition ?? null,
    package: product.package ?? null,
    flavour: product.flavour ?? null,
    atcClassification: product.atcClassification ?? null,
  };
}

export function toCreateProductRequest(values: ProductFormValues) {
  const normalized = productFormSchema.parse(values);
  return createProductRequestSchema.parse({
    name: normalized.name,
    categoryId: normalized.categoryId ?? undefined,
    dosageForm: normalized.dosageForm ?? undefined,
    isActive: normalized.isActive,
    indication: normalized.indication ?? undefined,
    composition: normalized.composition ?? undefined,
    package: normalized.package ?? undefined,
    flavour: normalized.flavour ?? undefined,
    atcClassification: normalized.atcClassification ?? undefined,
  });
}

export function toUpdateProductRequest(values: ProductFormValues) {
  const normalized = productFormSchema.parse(values);
  return updateProductRequestSchema.parse({
    name: normalized.name,
    categoryId: normalized.categoryId ?? undefined,
    dosageForm: normalized.dosageForm ?? undefined,
    isActive: normalized.isActive,
    indication: normalized.indication ?? undefined,
    composition: normalized.composition ?? undefined,
    package: normalized.package ?? undefined,
    flavour: normalized.flavour ?? undefined,
    atcClassification: normalized.atcClassification ?? undefined,
  });
}
