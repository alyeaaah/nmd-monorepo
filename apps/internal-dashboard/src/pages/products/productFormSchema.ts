import { z } from "zod";
import {
  createGeneralProductRequestSchema,
  updateGeneralProductRequestSchema,
  publishGeneralProductRequestSchema,
  generalProductImageSchema,
  productCategoryIdParamSchema,
  decodeStoredRichText,
  type ProductDto,
} from "@repo/shared-schema";

export const MAX_IMAGES = 5;
const imageCardSchema = generalProductImageSchema.extend({
  key: z.string().min(1),
  id: z.string().nullable(),
  isPrimary: z.boolean(),
  sortOrder: z.number().int().min(0).max(MAX_IMAGES - 1),
});
export const productFormSchema = z.object({
  name: z.string().trim().min(1, "Product name is required.").max(255),
  categoryId: productCategoryIdParamSchema.nullable(),
  description: z.string().max(20000, "Description is too long."),
  isActive: z.boolean(),
  images: z.array(imageCardSchema).max(MAX_IMAGES),
}).superRefine(({ images }, ctx) => {
  const urls = new Set<string>(), ids = new Set<string>();
  images.forEach((image, index) => {
    if (!image.id && !image.receipt) {
      ctx.addIssue({ code: "custom", path: ["images", index], message: "Finalize the upload before saving." });
    }
    if (urls.has(image.imageUrl) || ids.has(image.publicId)) {
      ctx.addIssue({ code: "custom", path: ["images", index], message: "Duplicate product image." });
    }
    urls.add(image.imageUrl); ids.add(image.publicId);
  });
  if (images.filter(image => image.isPrimary).length > 1) {
    ctx.addIssue({ code: "custom", path: ["images"], message: "Choose only one primary image." });
  }
});
export type ProductFormValues = z.infer<typeof productFormSchema>;
export type ImageCard = ProductFormValues["images"][number];
export const defaultProductFormValues: ProductFormValues = {
  name: "", categoryId: null, description: "", isActive: true, images: [],
};

/** Load sanitized stored rich text without re-encoding or silently dropping
 * a previously saved plain-text description. */
export function richTextFromStored(value: string | null | undefined): string {
  if (!value) return "";
  const decoded = decodeStoredRichText(value);
  if (/<[a-z][^>]*>/i.test(decoded)) return decoded;
  const escape = (s: string) => s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  return decoded.split(/\r?\n/).map(line => "<p>"+escape(line)+"</p>").join("");
}

export function valuesFromProduct(product?: ProductDto): ProductFormValues {
  if (!product) return { ...defaultProductFormValues, images: [] };
  return {
    name: product.name,
    categoryId: product.categoryId ?? null,
    description: richTextFromStored(product.description),
    isActive: product.isActive,
    images: [...product.images].sort((a,b)=>a.sortOrder-b.sortOrder).map((image, index)=>({
      key: image.id, id: image.id, imageUrl: image.imageUrl ?? "", publicId: image.publicId ?? "",
      isPrimary: image.isPrimary, sortOrder: index,
    })),
  };
}

export function newImageCard(asset: { url:string; publicId:string; productImageReceipt?:string }, sortOrder: number): ImageCard {
  if (!asset.productImageReceipt) throw new Error("The upload did not return a verified product image receipt. Please retry.");
  return imageCardSchema.parse({
    key: crypto.randomUUID(), id: null, imageUrl: asset.url, publicId: asset.publicId,
    receipt: asset.productImageReceipt, sortOrder, isPrimary: sortOrder === 0,
  });
}

function descriptionValue(value: string) {
  // General descriptions exclude inline images server-side. Quill stores
  // ordinary spaces as &nbsp;; normalize them before sending.
  const formatted = value.replace(/&nbsp;/g," ").trim();
  return formatted.replace(/<[^>]*>/g,"").trim() ? formatted : null;
}
function imagePayload(images: ImageCard[]) {
  return images.map((image, sortOrder) => ({
    imageUrl: image.imageUrl, publicId: image.publicId, isPrimary: image.isPrimary, sortOrder,
    ...(image.id === null ? { receipt: image.receipt } : {}),
  }));
}
export function sameProductForm(a: ProductFormValues, b: ProductFormValues) {
  const comparable = (v: ProductFormValues) => ({
    name: v.name.trim(), categoryId: v.categoryId, description: descriptionValue(v.description),
    isActive: v.isActive, images: imagePayload(v.images),
  });
  return JSON.stringify(comparable(a)) === JSON.stringify(comparable(b));
}
function generalPayload(values: ProductFormValues) {
  const v = productFormSchema.parse(values);
  return { name: v.name, categoryId: v.categoryId, description: descriptionValue(v.description), isActive: v.isActive, images: imagePayload(v.images) };
}
export function toCreateProductRequest(values: ProductFormValues) {
  return createGeneralProductRequestSchema.parse(generalPayload(values));
}
function changedPayload(values: ProductFormValues, baseline?: ProductFormValues) {
  const next = generalPayload(values);
  if (!baseline) return next;
  // Keep omitted fields omitted; notably, unchanged image collections should
  // not be rewritten and an unchanged historical assignment stays intact.
  const prior = {
    name: baseline.name.trim(), categoryId: baseline.categoryId,
    description: descriptionValue(baseline.description), isActive: baseline.isActive,
    images: imagePayload(baseline.images),
  };
  return Object.fromEntries(Object.entries(next).filter(([key, value]) =>
    JSON.stringify(value) !== JSON.stringify(prior[key as keyof typeof prior])));
}
export function toUpdateProductRequest(values: ProductFormValues, expectedUpdatedAt: string, baseline?: ProductFormValues) {
  return updateGeneralProductRequestSchema.parse({ ...changedPayload(values, baseline), expectedUpdatedAt });
}
export function toPublishProductRequest(values: ProductFormValues, expectedUpdatedAt: string, baseline?: ProductFormValues) {
  return publishGeneralProductRequestSchema.parse({ ...changedPayload(values, baseline), expectedUpdatedAt });
}

export function assessPublishReadiness(values: ProductFormValues, activeCategoryIds?: Set<string>) {
  const result = productFormSchema.safeParse(values);
  const missing = result.success ? [] : result.error.issues.map(issue => issue.message);
  if (!values.categoryId || (activeCategoryIds && !activeCategoryIds.has(values.categoryId))) missing.push("Choose an active product category.");
  // Client-side guidance only; the server performs final sanitized validation.
  const text = values.description.replace(/<[^>]*>|&[a-z0-9#]+;/gi," ");
  if (!/[\p{L}\p{N}]/u.test(text)) missing.push("A meaningful description is required.");
  if (!values.images.length) missing.push("At least one finalized product image is required.");
  if (!values.isActive) missing.push("Activate the product before publishing.");
  return { ready: missing.length === 0, missing: [...new Set(missing)].slice(0,8) };
}
