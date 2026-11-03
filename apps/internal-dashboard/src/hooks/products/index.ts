import { useMemo } from "react";
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";
import { ZodiosHooks } from "@zodios/react";
import type { ProductListQuery } from "@repo/shared-schema/v1";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { ProductsApiEndpoints } from "./endpoints";

export const ProductsApiClient =
  createAuthenticatedZodiosClient(ProductsApiEndpoints);
export const ProductsApiHooks = new ZodiosHooks("products", ProductsApiClient);

export const productsKeys = {
  all: [{ api: "products" }] as const,
  lists: () => ProductsApiHooks.getKeyByAlias("listProducts"),
  list: (query: ProductListQuery) =>
    ProductsApiHooks.getKeyByAlias("listProducts", { queries: query }),
  detail: (id: string) =>
    ProductsApiHooks.getKeyByAlias("getProduct", { params: { id } }),
  categoryOptions: () =>
    ProductsApiHooks.getKeyByAlias("listProductCategoryOptions"),
};

export function normalizeProductListQuery(
  query: Partial<ProductListQuery> = {},
): ProductListQuery {
  return {
    page: query.page ?? 1,
    pageSize: query.pageSize ?? 20,
    type: query.type?.length ? query.type : ["internal"],
    ...(query.q ? { q: query.q } : {}),
    ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    ...(query.publicationStatus
      ? { publicationStatus: query.publicationStatus }
      : {}),
    ...(query.isActive === undefined ? {} : { isActive: query.isActive }),
    ...(query.createdFrom ? { createdFrom: query.createdFrom } : {}),
  };
}

export function useProductList(query: Partial<ProductListQuery> = {}) {
  const normalizedQuery = useMemo(
    () => normalizeProductListQuery(query),
    [
      query.page,
      query.pageSize,
      query.q,
      query.categoryId,
      query.publicationStatus,
      query.isActive,
      query.createdFrom,
      query.type?.join(","),
    ],
  );

  return ProductsApiHooks.useListProducts(
    { queries: normalizedQuery },
    {
      keepPreviousData: false,
    },
  );
}

export function useProductDetail(id?: string) {
  return ProductsApiHooks.useGetProduct(
    { params: { id: id ?? "0" } },
    { enabled: Boolean(id) },
  );
}

export function useProductCategoryOptions(pageSize = 100) {
  return ProductsApiHooks.useListProductCategoryOptions(
    { queries: { pageSize } },
    { staleTime: 1000 * 60 * 5 },
  );
}

export function useCreateProduct() {
  return ProductsApiHooks.useCreateProduct();
}

export function useUpdateProduct(id: string) {
  return ProductsApiHooks.useUpdateProduct({ params: { id } });
}

export function usePublishProduct(id: string) {
  return ProductsApiHooks.usePublishProduct({ params: { id } });
}

export function useDeleteProduct(id: string) {
  return ProductsApiHooks.useDeleteProduct({ params: { id } });
}

function isProductQueryPath(queryKey: QueryKey, path: string) {
  const firstKey = queryKey[0];
  return Boolean(
    firstKey &&
    typeof firstKey === "object" &&
    "api" in firstKey &&
    firstKey.api === "products" &&
    "path" in firstKey &&
    firstKey.path === path,
  );
}

export function isProductListQuery(query: Query) {
  return isProductQueryPath(query.queryKey, "/api/v1/admin/products");
}

export async function refreshProductLists(queryClient: QueryClient) {
  await queryClient.invalidateQueries({ predicate: isProductListQuery });
}

export async function refreshAfterProductMutation(
  queryClient: QueryClient,
  options: { productId?: string; removeDetail?: boolean } = {},
) {
  if (options.productId) {
    if (options.removeDetail) {
      queryClient.removeQueries({
        queryKey: productsKeys.detail(options.productId),
      });
    } else {
      await queryClient.invalidateQueries({
        queryKey: productsKeys.detail(options.productId),
      });
    }
  }

  await refreshProductLists(queryClient);
}
