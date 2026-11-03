import type { ProductListItemDto } from "@repo/shared-schema/v1";

export function productHref(product: Pick<ProductListItemDto, "id">) {
  return `/products/${product.id}`;
}

export function dosageFormLabel(value: ProductListItemDto["dosageForm"]) {
  return value?.name ?? "Product";
}

/** Dosage form text and icon for a ProductCard. */
export function dosageFormCardProps(value: ProductListItemDto["dosageForm"]) {
  return {
    form: dosageFormLabel(value),
    formIconUrl: value?.iconUrl ?? null,
  };
}
