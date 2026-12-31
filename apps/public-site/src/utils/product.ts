import type { PublicProductListItemDto } from "@repo/shared-schema/v1";

export function productHref(product: Pick<PublicProductListItemDto, "id">) {
  return `/products/${product.id}`;
}
