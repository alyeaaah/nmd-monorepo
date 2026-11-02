import { makeEndpoint, parametersBuilder } from "@zodios/core";
import {
  bookmarkContentParamsSchema,
  bookmarkListQuerySchema,
  bookmarkListResponseSchema,
  createBookmarkRequestSchema,
  dataResponseSchema,
  bookmarkDtoSchema,
  removeBookmarkResultSchema,
} from "@repo/shared-schema";

const bookmarkListQueryShape = bookmarkListQuerySchema.shape;

const ListBookmarksApi = makeEndpoint({
  method: "get",
  path: "/api/v1/bookmarks",
  alias: "listBookmarks",
  parameters: parametersBuilder()
    .addQuery("contentType", bookmarkListQueryShape.contentType)
    .addQuery("contentIds", bookmarkListQueryShape.contentIds)
    .addQuery("sort", bookmarkListQueryShape.sort)
    .addQuery("page", bookmarkListQueryShape.page)
    .addQuery("pageSize", bookmarkListQueryShape.pageSize)
    .build(),
  response: bookmarkListResponseSchema,
});

const CreateBookmarkApi = makeEndpoint({
  method: "post",
  path: "/api/v1/bookmarks",
  alias: "createBookmark",
  parameters: parametersBuilder().addBody(createBookmarkRequestSchema).build(),
  response: dataResponseSchema(bookmarkDtoSchema),
});

const RemoveBookmarkApi = makeEndpoint({
  method: "delete",
  path: "/api/v1/bookmarks/:contentType/:contentId",
  alias: "removeBookmark",
  parameters: parametersBuilder()
    .addPath("contentType", bookmarkContentParamsSchema.shape.contentType)
    .addPath("contentId", bookmarkContentParamsSchema.shape.contentId)
    .build(),
  response: dataResponseSchema(removeBookmarkResultSchema),
});

export const BookmarkApiEndpoints = [
  ListBookmarksApi,
  CreateBookmarkApi,
  RemoveBookmarkApi,
] satisfies [
  typeof ListBookmarksApi,
  typeof CreateBookmarkApi,
  typeof RemoveBookmarkApi,
];
