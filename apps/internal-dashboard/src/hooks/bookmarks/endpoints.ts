import { makeEndpoint, parametersBuilder } from "@zodios/core";
import {
  bookmarkListQuerySchema,
  bookmarkListResponseSchema,
  createBookmarkRequestSchema,
  dataResponseSchema,
  bookmarkDtoSchema,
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

export const BookmarkApiEndpoints = [
  ListBookmarksApi,
  CreateBookmarkApi,
] satisfies [typeof ListBookmarksApi, typeof CreateBookmarkApi];
