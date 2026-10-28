import type { ProductListItemDto } from "@repo/shared-schema/v1";

export function productHref(product: Pick<ProductListItemDto, "id">) {
  return `/products/${product.id}`;
}

export function dosageFormLabel(value: ProductListItemDto["dosageForm"]) {
  if (value === "tablet") return "Tablet";
  if (value === "syrup") return "Syrup";
  return "Product";
}
