import { makeApi, parametersBuilder } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema } from "../common";
import { hcpSpaceListItemDtoSchema, spaceIdSchema } from "./spaces";
import {
  postCommentDtoSchema,
  postCommentInputSchema,
  postCommentListResponseSchema,
  postIdSchema,
  postListResponseSchema,
  postPageQuerySchema,
} from "./posts";

export const hcpSpaceDetailDtoSchema = hcpSpaceListItemDtoSchema.extend({
  canReadPosts: z.boolean(),
  canInteract: z.boolean(),
});
export const hcpSpacePostQuerySchema = z.object({
  postId: postIdSchema.optional(),
  sort: z.enum(["latest", "trending"]).default("latest"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(30).default(10),
});
const query = hcpSpacePostQuerySchema.shape;
const page = postPageQuerySchema.shape;
const postParams = () =>
  parametersBuilder()
    .addPath("id", spaceIdSchema)
    .addPath("postId", postIdSchema);
export const hcpSpaceFeedApi = makeApi([
  {
    method: "get",
    path: "/api/v1/hcp/spaces/:id",
    alias: "getHcpSpace",
    parameters: parametersBuilder().addPath("id", spaceIdSchema).build(),
    response: dataResponseSchema(hcpSpaceDetailDtoSchema),
  },
  {
    method: "get",
    path: "/api/v1/hcp/spaces/:id/posts",
    alias: "listHcpSpacePosts",
    parameters: parametersBuilder()
      .addPath("id", spaceIdSchema)
      .addQuery("postId", query.postId)
      .addQuery("sort", query.sort)
      .addQuery("page", query.page)
      .addQuery("pageSize", query.pageSize)
      .build(),
    response: postListResponseSchema,
  },
  {
    method: "put",
    path: "/api/v1/hcp/spaces/:id/posts/:postId/like",
    alias: "likeHcpSpacePost",
    parameters: postParams().build(),
    response: dataResponseSchema(z.object({ liked: z.literal(true) })),
  },
  {
    method: "delete",
    path: "/api/v1/hcp/spaces/:id/posts/:postId/like",
    alias: "unlikeHcpSpacePost",
    parameters: postParams().build(),
    response: dataResponseSchema(z.object({ liked: z.literal(false) })),
  },
  {
    method: "get",
    path: "/api/v1/hcp/spaces/:id/posts/:postId/comments",
    alias: "listHcpSpacePostComments",
    parameters: postParams()
      .addQuery("page", page.page)
      .addQuery("pageSize", page.pageSize)
      .build(),
    response: postCommentListResponseSchema,
  },
  {
    method: "post",
    path: "/api/v1/hcp/spaces/:id/posts/:postId/comments",
    alias: "createHcpSpacePostComment",
    parameters: postParams().addBody(postCommentInputSchema).build(),
    response: dataResponseSchema(postCommentDtoSchema),
  },
]);
export type HcpSpaceDetailDto = z.infer<typeof hcpSpaceDetailDtoSchema>;
export type HcpSpacePostQuery = z.infer<typeof hcpSpacePostQuerySchema>;
