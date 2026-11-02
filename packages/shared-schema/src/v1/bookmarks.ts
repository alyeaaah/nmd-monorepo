import { makeApi } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";

export const bookmarkContentTypeSchema = z.enum([
  "NEWS",
  "PREMIUM_CONTENT",
  "JOURNAL",
]);

export const createBookmarkRequestSchema = z.object({
  contentType: bookmarkContentTypeSchema,
  contentId: z.coerce.number().int().positive(),
});

/** Path parameters of DELETE /bookmarks/:contentType/:contentId. */
export const bookmarkContentParamsSchema = createBookmarkRequestSchema;

export const removeBookmarkResultSchema = z.object({
  /** False when there was no active bookmark (the call is idempotent). */
  removed: z.boolean(),
});

export const bookmarkListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  contentType: bookmarkContentTypeSchema.optional(),
  contentIds: z.string().regex(/^\d+(,\d+){0,99}$/).max(2100).optional(),
  sort: z.enum(["newest", "oldest"]).default("newest"),
});

export const bookmarkDtoSchema = z.object({
  id: z.string(),
  userId: z.string().uuid(),
  contentType: bookmarkContentTypeSchema,
  contentId: z.string(),
  /** Title of the bookmarked content (null when it no longer exists). */
  title: z.string().nullable().default(null),
  createdAt: isoDateStringSchema,
  deletedAt: isoDateStringSchema.nullable(),
});

export const bookmarkListResponseSchema = z.object({
  data: z.array(bookmarkDtoSchema),
  meta: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    total: z.number().int().min(0),
  }),
});

export const bookmarkApi = makeApi([
  {
    method: "get",
    path: "/api/v1/bookmarks",
    alias: "listBookmarks",
    parameters: [
      { name: "query", type: "Query", schema: bookmarkListQuerySchema },
    ],
    response: bookmarkListResponseSchema,
  },
  {
    method: "post",
    path: "/api/v1/bookmarks",
    alias: "createBookmark",
    parameters: [
      { name: "body", type: "Body", schema: createBookmarkRequestSchema },
    ],
    response: dataResponseSchema(bookmarkDtoSchema),
  },
  {
    method: "delete",
    path: "/api/v1/bookmarks/:contentType/:contentId",
    alias: "removeBookmark",
    parameters: [
      {
        name: "contentType",
        type: "Path",
        schema: bookmarkContentParamsSchema.shape.contentType,
      },
      {
        name: "contentId",
        type: "Path",
        schema: bookmarkContentParamsSchema.shape.contentId,
      },
    ],
    response: dataResponseSchema(removeBookmarkResultSchema),
  },
]);

export type BookmarkContentType = z.infer<typeof bookmarkContentTypeSchema>;
export type CreateBookmarkRequest = z.infer<
  typeof createBookmarkRequestSchema
>;
export type RemoveBookmarkResult = z.infer<typeof removeBookmarkResultSchema>;
export type BookmarkListQuery = z.infer<typeof bookmarkListQuerySchema>;
export type BookmarkDto = z.infer<typeof bookmarkDtoSchema>;
export type BookmarkListResponse = z.infer<typeof bookmarkListResponseSchema>;
