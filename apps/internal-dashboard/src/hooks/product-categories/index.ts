import { useMemo } from "react";
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";
import { ZodiosHooks } from "@zodios/react";
import { z } from "zod";
import type { ProductCategoryListQuery } from "@repo/shared-schema";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { useCatalogVisibility } from "../catalog/visibility";
import { ProductCategoriesApiEndpoints } from "./endpoints";

export const productCategoriesKeys = {
  all: [{ api: "product-categories" }] as const,
  lists: () => ProductCategoriesApiHooks.getKeyByAlias("listProductCategories"),
  list: (query: ProductCategoryListQuery) =>
    ProductCategoriesApiHooks.getKeyByAlias("listProductCategories", {
      queries: query,
    }),
  detail: (id: string) =>
    ProductCategoriesApiHooks.getKeyByAlias("getProductCategory", {
      params: { id },
    }),
  options: () =>
    ProductCategoriesApiHooks.getKeyByAlias("listProductCategoryOptions"),
};

export const ProductCategoriesApiClient =
  createAuthenticatedZodiosClient(ProductCategoriesApiEndpoints);
export const ProductCategoriesApiHooks = new ZodiosHooks(
  "product-categories",
  ProductCategoriesApiClient,
);

const productCategoryIdSchema = z.string().regex(/^\d+$/, "Expected numeric id");

export function normalizeProductCategoryListQuery(
  query: Partial<ProductCategoryListQuery> = {},
): ProductCategoryListQuery {
  return {
    page: query.page ?? 1,
    pageSize: query.pageSize ?? 20,
    ...(query.q ? { q: query.q } : {}),
    ...(query.status === undefined ? {} : { status: query.status }),
  };
}

export function useProductCategoryList(
  query: Partial<ProductCategoryListQuery> = {},
) {
  const { visible } = useCatalogVisibility();
  const normalizedQuery = useMemo(
    () => normalizeProductCategoryListQuery(query),
    [query.page, query.pageSize, query.q, query.status],
  );

  return ProductCategoriesApiHooks.useListProductCategories(
    { queries: normalizedQuery },
    { keepPreviousData: false, enabled: visible, retry: false },
  );
}

export function useProductCategoryDetail(id: string | undefined) {
  const { visible } = useCatalogVisibility();
  const parsedId = id ? productCategoryIdSchema.safeParse(id) : undefined;
  const categoryId = parsedId?.success ? parsedId.data : undefined;

  return ProductCategoriesApiHooks.useGetProductCategory(
    { params: { id: categoryId ?? "0" } },
    { enabled: Boolean(categoryId) && visible, retry: false },
  );
}

export function useProductCategoryOptions(pageSize = 100) {
  const { visible } = useCatalogVisibility();
  return ProductCategoriesApiHooks.useListProductCategoryOptions(
    { queries: { pageSize } },
    { staleTime: 0, enabled: visible, retry: false },
  );
}

export function useCreateProductCategory() {
  return ProductCategoriesApiHooks.useCreateProductCategory();
}

export function useUpdateProductCategory(id: string) {
  return ProductCategoriesApiHooks.useUpdateProductCategory({ params: { id } });
}

export function useDeleteProductCategory(id: string) {
  return ProductCategoriesApiHooks.useDeleteProductCategory({ params: { id } });
}

function isProductCategoryQueryPath(queryKey: QueryKey, path: string) {
  const firstKey = queryKey[0];
  return Boolean(
    firstKey &&
      typeof firstKey === "object" &&
      "api" in firstKey &&
      firstKey.api === "product-categories" &&
      "path" in firstKey &&
      firstKey.path === path,
  );
}

export function isProductCategoryListQuery(query: Query) {
  return isProductCategoryQueryPath(query.queryKey, "/api/v1/admin/product-categories");
}

export async function refreshProductCategoryLists(queryClient: QueryClient) {
  await queryClient.invalidateQueries({ predicate: isProductCategoryListQuery });
}

export async function refreshAfterProductCategoryMutation(
  queryClient: QueryClient,
  options: { categoryId?: string; removeDetail?: boolean } = {},
) {
  if (options.categoryId) {
    if (options.removeDetail) {
      queryClient.removeQueries({
        queryKey: productCategoriesKeys.detail(options.categoryId),
      });
    } else {
      await queryClient.invalidateQueries({
        queryKey: productCategoriesKeys.detail(options.categoryId),
      });
    }
  }

  await refreshProductCategoryLists(queryClient);
}
