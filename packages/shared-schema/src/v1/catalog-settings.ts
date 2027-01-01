import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema } from "../common";

/** Same response for a hidden catalog or unavailable setting. */
export const catalogUnavailableResponseSchema = z.object({
  error: z.literal("Catalog unavailable"),
  code: z.literal("CATALOG_UNAVAILABLE"),
}).strict();
export const catalogUnavailableResponse = catalogUnavailableResponseSchema.parse({
  error: "Catalog unavailable", code: "CATALOG_UNAVAILABLE",
});

export const catalogApiNotFoundSchema = z.union([catalogUnavailableResponseSchema, z.object({ error: z.string(), code: z.never().optional() })]);

export const catalogVisibilitySchema = z.object({ showProducts: z.boolean() }).strict();
export const catalogSettingsUpdateSchema = catalogVisibilitySchema;
export const catalogSettingsUpdateResultSchema = catalogVisibilitySchema.extend({
  publicCacheRefresh: z.enum(["revalidated", "failed", "not_configured"]),
}).strict();
export const catalogVisibilityResponseSchema = dataResponseSchema(catalogVisibilitySchema);
export const catalogSettingsApi = makeApi([
  {
    method: "get",
    path: "/api/v1/admin/catalog-settings",
    alias: "getCatalogSettings",
    response: catalogVisibilityResponseSchema,
  },
  {
    method: "put",
    path: "/api/v1/admin/catalog-settings",
    alias: "updateCatalogSettings",
    parameters: [{ name: "body", type: "Body", schema: catalogSettingsUpdateSchema }],
    response: dataResponseSchema(catalogSettingsUpdateResultSchema),
  },
]);
