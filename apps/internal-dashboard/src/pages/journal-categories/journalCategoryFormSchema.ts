import { z } from "zod";
import {
  createJournalCategoryRequestSchema,
  updateJournalCategoryRequestSchema,
  type JournalCategoryDto,
} from "@repo/shared-schema";

export const journalCategoryFormSchema = z.object({
  name: z.string().trim().min(1, "Category Name is required.").max(48),
  description: z
    .string()
    .trim()
    .max(255, "Description must be 255 characters or fewer."),
  status: z.boolean(),
});

export type JournalCategoryFormValues = z.infer<typeof journalCategoryFormSchema>;

export const defaultJournalCategoryFormValues: JournalCategoryFormValues = {
  name: "",
  description: "",
  status: true,
};

export function valuesFromJournalCategory(
  category?: JournalCategoryDto,
): JournalCategoryFormValues {
  if (!category) return defaultJournalCategoryFormValues;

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

export function toCreateJournalCategoryRequest(
  values: JournalCategoryFormValues,
) {
  return createJournalCategoryRequestSchema.parse({
    name: values.name,
    description: normalizeDescription(values.description),
    status: values.status,
  });
}

export function toUpdateJournalCategoryRequest(
  values: JournalCategoryFormValues,
) {
  return updateJournalCategoryRequestSchema.parse({
    name: values.name,
    description: normalizeDescription(values.description),
    status: values.status,
  });
}
