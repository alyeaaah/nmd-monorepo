import { z } from "zod";
import {
  createNewsCategoryRequestSchema,
  updateNewsCategoryRequestSchema,
  type NewsCategoryDto,
} from "@repo/shared-schema";

export const newsCategoryFormSchema = z.object({
  name: z.string().trim().min(1, "Category Name is required.").max(48),
  description: z
    .string()
    .trim()
    .max(255, "Description must be 255 characters or fewer."),
  status: z.boolean(),
});

export type NewsCategoryFormValues = z.infer<typeof newsCategoryFormSchema>;

export const defaultNewsCategoryFormValues: NewsCategoryFormValues = {
  name: "",
  description: "",
  status: true,
};

export function valuesFromNewsCategory(
  category?: NewsCategoryDto,
): NewsCategoryFormValues {
  if (!category) return defaultNewsCategoryFormValues;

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

export function toCreateNewsCategoryRequest(values: NewsCategoryFormValues) {
  return createNewsCategoryRequestSchema.parse({
    name: values.name,
    description: normalizeDescription(values.description),
    status: values.status,
  });
}

export function toUpdateNewsCategoryRequest(values: NewsCategoryFormValues) {
  return updateNewsCategoryRequestSchema.parse({
    name: values.name,
    description: normalizeDescription(values.description),
    status: values.status,
  });
}
