import { makeEndpoint, parametersBuilder } from "@zodios/core";
import { z } from "zod";
import {
  createProductCategoryRequestSchema,
  dataResponseSchema,
  productCategoryDtoSchema,
  productCategoryListQuerySchema,
  productCategoryListResponseSchema,
  productCategoryOptionDtoSchema,
  updateProductCategoryRequestSchema,
} from "@repo/shared-schema";

const productCategoryIdSchema = z.string().regex(/^\d+$/, "Expected numeric id");
const productCategoryListQueryShape = productCategoryListQuerySchema.shape;

const ListProductCategoriesApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/product-categories",
  alias: "listProductCategories",
  parameters: parametersBuilder()
    .addQuery("q", productCategoryListQueryShape.q)
    .addQuery("status", productCategoryListQueryShape.status)
    .addQuery("page", productCategoryListQueryShape.page)
    .addQuery("pageSize", productCategoryListQueryShape.pageSize)
    .build(),
  response: productCategoryListResponseSchema,
});

const ListProductCategoryOptionsApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/product-categories/options",
  alias: "listProductCategoryOptions",
  parameters: parametersBuilder()
    .addQuery("pageSize", z.coerce.number().int().min(1).max(100).optional())
    .build(),
  response: dataResponseSchema(z.array(productCategoryOptionDtoSchema)),
});

const GetProductCategoryApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/product-categories/:id",
  alias: "getProductCategory",
  parameters: parametersBuilder().addPath("id", productCategoryIdSchema).build(),
  response: dataResponseSchema(productCategoryDtoSchema),
});

const CreateProductCategoryApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/product-categories",
  alias: "createProductCategory",
  parameters: parametersBuilder()
    .addBody(createProductCategoryRequestSchema)
    .build(),
  response: dataResponseSchema(productCategoryDtoSchema),
});

const UpdateProductCategoryApi = makeEndpoint({
  method: "put",
  path: "/api/v1/admin/product-categories/:id",
  alias: "updateProductCategory",
  parameters: parametersBuilder()
    .addPath("id", productCategoryIdSchema)
    .addBody(updateProductCategoryRequestSchema)
    .build(),
  response: dataResponseSchema(productCategoryDtoSchema),
});

const DeleteProductCategoryApi = makeEndpoint({
  method: "delete",
  path: "/api/v1/admin/product-categories/:id",
  alias: "deleteProductCategory",
  parameters: parametersBuilder().addPath("id", productCategoryIdSchema).build(),
  response: dataResponseSchema(productCategoryDtoSchema),
});

export const ProductCategoriesApiEndpoints = [
  ListProductCategoriesApi,
  ListProductCategoryOptionsApi,
  GetProductCategoryApi,
  CreateProductCategoryApi,
  UpdateProductCategoryApi,
  DeleteProductCategoryApi,
] satisfies [
  typeof ListProductCategoriesApi,
  typeof ListProductCategoryOptionsApi,
  typeof GetProductCategoryApi,
  typeof CreateProductCategoryApi,
  typeof UpdateProductCategoryApi,
  typeof DeleteProductCategoryApi,
];
