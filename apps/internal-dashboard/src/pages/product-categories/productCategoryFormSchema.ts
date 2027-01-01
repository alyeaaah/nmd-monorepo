import { z } from "zod";
import {
  createProductCategoryRequestSchema,
  updateProductCategoryRequestSchema,
  type ProductCategoryDto,
} from "@repo/shared-schema";

export const productCategoryFormSchema = z.object({
  name: z.string().trim().min(1, "Category Name is required.").max(48),
  description: z
    .string()
    .trim()
    .max(255, "Description must be 255 characters or fewer."),
  status: z.boolean(),
});

export type ProductCategoryFormValues = z.infer<typeof productCategoryFormSchema>;

export const defaultProductCategoryFormValues: ProductCategoryFormValues = {
  name: "",
  description: "",
  status: true,
};

export function valuesFromProductCategory(
  category?: ProductCategoryDto,
): ProductCategoryFormValues {
  if (!category) return defaultProductCategoryFormValues;

  return {
    name: category.name,
    description: category.description ?? "",
    status: category.status,
  };
}

function normalizeDescription(description: string) {
  const trimmed = description.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function toCreateProductCategoryRequest(values: ProductCategoryFormValues) {
  return createProductCategoryRequestSchema.parse({
    name: values.name,
    description: normalizeDescription(values.description),
    status: values.status,
  });
}

export function toUpdateProductCategoryRequest(values: ProductCategoryFormValues, expectedUpdatedAt: string) {
  return updateProductCategoryRequestSchema.parse({
    expectedUpdatedAt,
    name: values.name,
    description: normalizeDescription(values.description),
    status: values.status,
  });
}
