import { makeEndpoint, parametersBuilder } from "@zodios/core";
import { z } from "zod";
import {
  createGeneralProductRequestSchema,
  dataResponseSchema,
  productCategoryOptionDtoSchema,
  productDtoSchema,
  productListQuerySchema,
  productListResponseSchema,
  publishGeneralProductRequestSchema,
  updateGeneralProductRequestSchema,
} from "@repo/shared-schema";

const productIdSchema = z.string().regex(/^\d+$/, "Expected numeric id");
const productListQueryShape = productListQuerySchema.shape;

const ListProductsApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/products",
  alias: "listProducts",
  parameters: parametersBuilder()
    .addQuery("q", productListQueryShape.q)
    .addQuery("type", productListQueryShape.type)
    .addQuery("categoryId", productListQueryShape.categoryId)
    .addQuery("publicationStatus", productListQueryShape.publicationStatus)
    .addQuery("createdFrom", productListQueryShape.createdFrom)
    .addQuery("isActive", productListQueryShape.isActive)
    .addQuery("page", productListQueryShape.page)
    .addQuery("pageSize", productListQueryShape.pageSize)
    .build(),
  response: productListResponseSchema,
});

const GetProductApi = makeEndpoint({
  method: "get",
  path: "/api/v1/admin/products/:id",
  alias: "getProduct",
  parameters: parametersBuilder().addPath("id", productIdSchema).build(),
  response: dataResponseSchema(productDtoSchema),
});

const CreateProductApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/products/general",
  alias: "createProduct",
  parameters: parametersBuilder().addBody(createGeneralProductRequestSchema).build(),
  response: dataResponseSchema(productDtoSchema),
});

const UpdateProductApi = makeEndpoint({
  method: "put",
  path: "/api/v1/admin/products/general/:id",
  alias: "updateProduct",
  parameters: parametersBuilder()
    .addPath("id", productIdSchema)
    .addBody(updateGeneralProductRequestSchema)
    .build(),
  response: dataResponseSchema(productDtoSchema),
});

const PublishProductApi = makeEndpoint({
  method: "post",
  path: "/api/v1/admin/products/general/:id/publish",
  alias: "publishProduct",
  parameters: parametersBuilder()
    .addPath("id", productIdSchema)
    .addBody(publishGeneralProductRequestSchema)
    .build(),
  response: dataResponseSchema(productDtoSchema),
});

const DeleteProductApi = makeEndpoint({
  method: "delete",
  path: "/api/v1/admin/products/:id",
  alias: "deleteProduct",
  parameters: parametersBuilder().addPath("id", productIdSchema).build(),
  response: dataResponseSchema(productDtoSchema),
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

export const ProductsApiEndpoints = [
  ListProductsApi,
  GetProductApi,
  CreateProductApi,
  UpdateProductApi,
  PublishProductApi,
  DeleteProductApi,
  ListProductCategoryOptionsApi,
] satisfies [
  typeof ListProductsApi,
  typeof GetProductApi,
  typeof CreateProductApi,
  typeof UpdateProductApi,
  typeof PublishProductApi,
  typeof DeleteProductApi,
  typeof ListProductCategoryOptionsApi,
];
