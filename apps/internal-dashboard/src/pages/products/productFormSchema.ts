import { z } from "zod";
import {
  createProductRequestSchema,
  dosageFormSchema,
  productCategoryIdParamSchema,
  productTypeSchema,
  publishProductRequestSchema,
  updateProductRequestSchema,
  warningStatusSchema,
  type ProductDto,
} from "@repo/shared-schema";

export const MAX_DOSAGES = 5;
export const MAX_WARNINGS = 6;
export const MAX_IMAGES = 5;
export const INITIAL_DOSAGE_CARDS = 2;
export const INITIAL_WARNING_CARDS = 4;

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

export const productTypeLabels: Record<
  z.infer<typeof productTypeSchema>,
  string
> = {
  internal: "Internal",
  external: "External",
};

export const productTypeOptions = (
  Object.keys(productTypeLabels) as Array<z.infer<typeof productTypeSchema>>
).map((value) => ({
  value,
  label: productTypeLabels[value],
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

/**
 * A client-side stable key is attached to every dosage/warning card so React
 * can key each field-array row without reusing another card's value or error
 * state. The backend `id` is preserved when present (round-trip), otherwise a
 * fresh uuid is generated at hydration time.
 */
export function newCardKey(): string {
  return crypto.randomUUID();
}

const dosageCardSchema = z.object({
  key: z.string().min(1),
  id: z.string().uuid().nullable().optional(),
  labelTitle: z
    .preprocess(nullishText, z.string().trim().max(100).nullable().optional())
    .transform((value) => value ?? null),
  description: z
    .preprocess(nullishText, z.string().trim().nullable().optional())
    .transform((value) => value ?? null),
});

const warningCardSchema = z.object({
  key: z.string().min(1),
  id: z.string().min(1).nullable().optional(),
  labelTitle: z
    .preprocess(nullishText, z.string().trim().max(100).nullable().optional())
    .transform((value) => value ?? null),
  status: warningStatusSchema.nullable().optional(),
  description: z
    .preprocess(nullishText, z.string().trim().nullable().optional())
    .transform((value) => value ?? null),
});

/**
 * A confirmed image reference. Each image card holds the resolved Cloudinary
 * URL from a successful media upload. `id` is the backend image id when the
 * card was hydrated from an existing product (round-trip); a freshly uploaded
 * image has `id: null` until the product is saved.
 */
const imageCardSchema = z.object({
  key: z.string().min(1),
  id: z.string().nullable().optional(),
  imageUrl: z.string().trim().min(1),
  publicId: z.string().trim().min(1).nullable().optional(),
  isPrimary: z.boolean(),
  sortOrder: z.number().int().min(0),
});

export const productFormSchema = z.object({
  name: z.string().trim().min(1, "Product Name is required.").max(255),
  type: productTypeSchema,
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
  dosages: z.array(dosageCardSchema).max(MAX_DOSAGES),
  warnings: z.array(warningCardSchema).max(MAX_WARNINGS),
  images: z.array(imageCardSchema).max(MAX_IMAGES),
});

/**
 * Publish-intent variant of the form schema. The backend independently
 * validates persisted publish state (`publishProductRequestSchema`), but the
 * client mirrors it so "Save & Publish" is gated before submission and the
 * button can be disabled while the form is incomplete.
 */
export const productPublishFormSchema = productFormSchema.extend({
  categoryId: productCategoryIdParamSchema
    .refine((value) => Boolean(value), "Category is required to publish.")
    .transform((value) => value ?? null),
  dosageForm: dosageFormSchema.refine(
    (value) => Boolean(value),
    "Dosage Form is required to publish.",
  ),
  indication: z
    .string()
    .trim()
    .min(1, "Indication is required to publish.")
    .max(10000),
  composition: z
    .string()
    .trim()
    .min(1, "Composition is required to publish.")
    .max(10000),
  package: z.string().trim().min(1, "Package is required to publish.").max(255),
  atcClassification: z
    .string()
    .trim()
    .min(1, "ATC Classification is required to publish.")
    .max(50),
  dosages: z
    .array(
      dosageCardSchema.extend({
        labelTitle: z
          .string()
          .trim()
          .min(1, "Label Title is required to publish.")
          .max(100),
        description: z
          .string()
          .trim()
          .min(1, "Description is required to publish."),
      }),
    )
    .min(1, "At least one dosage is required to publish.")
    .max(MAX_DOSAGES),
  images: z
    .array(
      imageCardSchema.extend({
        imageUrl: z.string().trim().min(1, "Image URL is required to publish."),
      }),
    )
    .min(1, "At least one image is required to publish.")
    .max(MAX_IMAGES)
    .refine(
      (images) => images.some((image) => image.isPrimary),
      "Published products require a primary image.",
    ),
  warnings: z.array(
    warningCardSchema.extend({
      labelTitle: z
        .string()
        .trim()
        .min(1, "Label Title is required to publish.")
        .max(100),
      status: warningStatusSchema.refine(
        (value) => Boolean(value),
        "Status is required to publish.",
      ),
      description: z
        .string()
        .trim()
        .min(1, "Description is required to publish."),
    }),
  ),
});

export type ProductPublishFormValues = z.infer<typeof productPublishFormSchema>;

export type ProductFormValues = z.infer<typeof productFormSchema>;
export type DosageCard = ProductFormValues["dosages"][number];
export type WarningCard = ProductFormValues["warnings"][number];
export type ImageCard = ProductFormValues["images"][number];

export function emptyDosageCard(): DosageCard {
  return { key: newCardKey(), id: null, labelTitle: null, description: null };
}

export function emptyWarningCard(): WarningCard {
  return {
    key: newCardKey(),
    id: null,
    labelTitle: null,
    status: null,
    description: null,
  };
}

export function emptyImageCard(
  imageUrl: string,
  sortOrder: number,
  publicId?: string | null,
): ImageCard {
  return {
    key: newCardKey(),
    id: null,
    imageUrl,
    publicId: publicId ?? null,
    isPrimary: false,
    sortOrder,
  };
}

export const defaultProductFormValues: ProductFormValues = {
  name: "",
  type: "internal",
  categoryId: null,
  dosageForm: null,
  isActive: true,
  indication: null,
  composition: null,
  package: null,
  flavour: null,
  atcClassification: null,
  dosages: Array.from({ length: INITIAL_DOSAGE_CARDS }, emptyDosageCard),
  warnings: Array.from({ length: INITIAL_WARNING_CARDS }, emptyWarningCard),
  images: [],
};

function dosageCardFromDto(dosage: ProductDto["dosages"][number]): DosageCard {
  return {
    key: dosage.id,
    id: dosage.id,
    labelTitle: dosage.labelTitle,
    description: dosage.description,
  };
}

function warningCardFromDto(
  warning: ProductDto["warnings"][number],
): WarningCard {
  return {
    key: warning.id,
    id: warning.id,
    labelTitle: warning.labelTitle,
    status: warning.status,
    description: warning.description,
  };
}

function imageCardFromDto(image: ProductDto["images"][number]): ImageCard {
  return {
    key: image.id,
    id: image.id,
    imageUrl: image.imageUrl ?? "",
    publicId: image.publicId ?? null,
    isPrimary: image.isPrimary,
    sortOrder: image.sortOrder,
  };
}

export function valuesFromProduct(product?: ProductDto): ProductFormValues {
  if (!product) return defaultProductFormValues;

  return {
    name: product.name,
    type: product.type,
    categoryId: product.categoryId ?? null,
    dosageForm: product.dosageForm ?? null,
    isActive: product.isActive,
    indication: product.indication ?? null,
    composition: product.composition ?? null,
    package: product.package ?? null,
    flavour: product.flavour ?? null,
    atcClassification: product.atcClassification ?? null,
    dosages: product.dosages.map(dosageCardFromDto),
    warnings: product.warnings.map(warningCardFromDto),
    images: product.images.map(imageCardFromDto),
  };
}

export function toCreateProductRequest(
  values: ProductFormValues,
  publicationStatus: "DRAFT" | "PUBLISHED" = "DRAFT",
) {
  const normalized = productFormSchema.parse(values);
  return createProductRequestSchema.parse({
    name: normalized.name,
    type: normalized.type,
    categoryId: normalized.categoryId ?? undefined,
    dosageForm: normalized.dosageForm ?? undefined,
    isActive: normalized.isActive,
    publicationStatus,
    indication: normalized.indication ?? undefined,
    composition: normalized.composition ?? undefined,
    package: normalized.package ?? undefined,
    flavour: normalized.flavour ?? undefined,
    atcClassification: normalized.atcClassification ?? undefined,
    dosages: normalized.dosages.map((dosage) => ({
      id: dosage.id ?? undefined,
      labelTitle: dosage.labelTitle ?? undefined,
      description: dosage.description ?? undefined,
    })),
    warnings: normalized.warnings.map((warning) => ({
      labelTitle: warning.labelTitle ?? undefined,
      status: warning.status ?? undefined,
      description: warning.description ?? undefined,
    })),
    images: normalized.images.map((image) => ({
      imageUrl: image.imageUrl,
      publicId: image.publicId ?? undefined,
      isPrimary: image.isPrimary,
      sortOrder: image.sortOrder,
    })),
  });
}

export function toUpdateProductRequest(
  values: ProductFormValues,
  options: { expectedUpdatedAt?: string } = {},
) {
  const normalized = productFormSchema.parse(values);
  return updateProductRequestSchema.parse({
    name: normalized.name,
    type: normalized.type,
    categoryId: normalized.categoryId ?? undefined,
    dosageForm: normalized.dosageForm ?? undefined,
    isActive: normalized.isActive,
    indication: normalized.indication ?? undefined,
    composition: normalized.composition ?? undefined,
    package: normalized.package ?? undefined,
    flavour: normalized.flavour ?? undefined,
    atcClassification: normalized.atcClassification ?? undefined,
    dosages: normalized.dosages.map((dosage) => ({
      id: dosage.id ?? undefined,
      labelTitle: dosage.labelTitle ?? undefined,
      description: dosage.description ?? undefined,
    })),
    warnings: normalized.warnings.map((warning) => ({
      labelTitle: warning.labelTitle ?? undefined,
      status: warning.status ?? undefined,
      description: warning.description ?? undefined,
    })),
    images: normalized.images.map((image) => ({
      imageUrl: image.imageUrl,
      publicId: image.publicId ?? undefined,
      isPrimary: image.isPrimary,
      sortOrder: image.sortOrder,
    })),
    ...(options.expectedUpdatedAt
      ? { expectedUpdatedAt: options.expectedUpdatedAt }
      : {}),
  });
}

/**
 * Map the form into the strict publish contract (`POST /:id/publish`).
 * The publish schema requires complete category/dosage/details and at least
 * one primary image, so the caller must confirm `isPublishReady` first.
 */
export function toPublishProductRequest(
  values: ProductFormValues,
  options: { expectedUpdatedAt?: string } = {},
) {
  const normalized = productPublishFormSchema.parse(values);
  return publishProductRequestSchema.parse({
    name: normalized.name,
    type: normalized.type,
    categoryId: normalized.categoryId ?? undefined,
    dosageForm: normalized.dosageForm,
    isActive: normalized.isActive,
    indication: normalized.indication,
    composition: normalized.composition,
    package: normalized.package,
    flavour: normalized.flavour ?? undefined,
    atcClassification: normalized.atcClassification,
    dosages: normalized.dosages.map((dosage) => ({
      id: dosage.id ?? undefined,
      labelTitle: dosage.labelTitle,
      description: dosage.description,
    })),
    warnings: normalized.warnings.map((warning) => ({
      labelTitle: warning.labelTitle,
      status: warning.status,
      description: warning.description,
    })),
    images: normalized.images.map((image) => ({
      imageUrl: image.imageUrl,
      publicId: image.publicId ?? undefined,
      isPrimary: image.isPrimary,
      sortOrder: image.sortOrder,
    })),
    ...(options.expectedUpdatedAt
      ? { expectedUpdatedAt: options.expectedUpdatedAt }
      : {}),
  });
}

export type PublishReadiness = {
  ready: boolean;
  missing: string[];
};

/**
 * Assess whether the current form values satisfy the publish contract without
 * throwing. Used to gate the "Save & Publish" button (disabled while
 * incomplete) and to summarize what is missing for the user. Mirrors the
 * server-side publish validation; the server remains authoritative.
 */
export function assessPublishReadiness(
  values: ProductFormValues,
): PublishReadiness {
  const result = productPublishFormSchema.safeParse(values);
  if (result.success) return { ready: true, missing: [] };

  const missing = result.error.issues
    .map((issue) => {
      const path = issue.path.join(".");
      return path ? `${path}: ${issue.message}` : issue.message;
    })
    .slice(0, 8);

  return { ready: false, missing };
}
