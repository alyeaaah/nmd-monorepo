import { makeApi, parametersBuilder } from "@zodios/core";
import { z } from "zod";
import { dataResponseSchema, isoDateStringSchema } from "../common";

export const postIdSchema = z.string().uuid();
export const postAttachmentInputSchema = z
  .object({
    type: z.enum(["IMAGE", "PDF"]),
    url: z
      .string()
      .url()
      .refine((url) => url.startsWith("https://"), "Use an HTTPS file URL"),
    publicId: z.string().trim().min(1).max(255),
    fileName: z.string().trim().min(1).max(255),
    mimeType: z.enum(["image/png", "image/jpeg", "application/pdf"]),
    sizeBytes: z
      .number()
      .int()
      .positive()
      .max(5 * 1024 * 1024),
    sortOrder: z.number().int().min(0).max(19),
  })
  .superRefine((file, ctx) => {
    if ((file.type === "PDF") !== (file.mimeType === "application/pdf")) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["mimeType"],
        message: "File type does not match attachment category",
      });
    }
  });
export const postInputSchema = z.object({
  spaceIds: z
    .array(postIdSchema)
    .min(1)
    .max(100)
    .refine(
      (ids) => new Set(ids).size === ids.length,
      "Choose each space only once",
    ),
  title: z.string().trim().min(1).max(255),
  caption: z.string().trim().min(1).max(20000),
  attachments: z.array(postAttachmentInputSchema).max(20).default([]),
});
export const postListQuerySchema = z
  .object({
    q: z.string().trim().max(160).optional(),
    spaceId: postIdSchema.optional(),
    postId: postIdSchema.optional(),
    from: z.string().datetime({ offset: true }).optional(),
    to: z.string().datetime({ offset: true }).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(30).default(10),
  })
  .refine((q) => !q.from || !q.to || new Date(q.from) <= new Date(q.to), {
    message: "End date must follow start date",
    path: ["to"],
  });
export const postPageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export const postSpaceQuerySchema = postPageQuerySchema.extend({
  q: z.string().trim().max(160).optional(),
});
export const postCommentInputSchema = z.object({
  body: z.string().trim().min(1).max(3000),
});
export const postAuthorSchema = z
  .object({
    id: postIdSchema,
    name: z.string(),
    avatarUrl: z.string().nullable(),
  })
  .nullable();
export const postSpaceSchema = z.object({
  id: postIdSchema,
  name: z.string(),
  slug: z.string(),
});
export const postCommentDtoSchema = z.object({
  id: postIdSchema,
  postId: postIdSchema,
  body: z.string(),
  author: postAuthorSchema,
  createdAt: isoDateStringSchema,
});
export const postDtoSchema = z.object({
  id: postIdSchema,
  title: z.string(),
  caption: z.string(),
  author: postAuthorSchema,
  createdAt: isoDateStringSchema,
  updatedAt: isoDateStringSchema,
  spaces: z.array(postSpaceSchema),
  attachments: z.array(
    postAttachmentInputSchema
      .innerType()
      .extend({ id: postIdSchema, publicId: z.string().nullable() }),
  ),
  likeCount: z.number().int().nonnegative(),
  commentCount: z.number().int().nonnegative(),
  likedByMe: z.boolean(),
});
const metaSchema = z.object({
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int().nonnegative(),
});
export const postListResponseSchema = z.object({
  data: z.array(postDtoSchema),
  meta: metaSchema,
});
export const postCommentListResponseSchema = z.object({
  data: z.array(postCommentDtoSchema),
  meta: metaSchema,
});
export const postSpaceListResponseSchema = z.object({
  data: z.array(postSpaceSchema),
  meta: metaSchema,
});
const list = postListQuerySchema.innerType().shape;
const page = postPageQuerySchema.shape;
const deletedResponse = dataResponseSchema(
  z.object({ id: postIdSchema, deleted: z.literal(true) }),
);
export const postsApi = makeApi([
  {
    method: "get",
    path: "/api/v1/admin/posts",
    alias: "listPosts",
    parameters: parametersBuilder()
      .addQuery("q", list.q)
      .addQuery("spaceId", list.spaceId)
      .addQuery("postId", list.postId)
      .addQuery("from", list.from)
      .addQuery("to", list.to)
      .addQuery("page", list.page)
      .addQuery("pageSize", list.pageSize)
      .build(),
    response: postListResponseSchema,
  },
  {
    method: "get",
    path: "/api/v1/admin/posts/spaces",
    alias: "listPostSpaces",
    parameters: parametersBuilder()
      .addQuery("q", postSpaceQuerySchema.shape.q)
      .addQuery("page", page.page)
      .addQuery("pageSize", page.pageSize)
      .build(),
    response: postSpaceListResponseSchema,
  },
  {
    method: "post",
    path: "/api/v1/admin/posts",
    alias: "createPost",
    parameters: parametersBuilder().addBody(postInputSchema).build(),
    response: dataResponseSchema(postDtoSchema),
  },
  {
    method: "delete",
    path: "/api/v1/admin/posts/:id",
    alias: "deletePost",
    parameters: parametersBuilder().addPath("id", postIdSchema).build(),
    response: deletedResponse,
  },
  {
    method: "put",
    path: "/api/v1/admin/posts/:id/like",
    alias: "likePost",
    parameters: parametersBuilder().addPath("id", postIdSchema).build(),
    response: dataResponseSchema(z.object({ liked: z.literal(true) })),
  },
  {
    method: "delete",
    path: "/api/v1/admin/posts/:id/like",
    alias: "unlikePost",
    parameters: parametersBuilder().addPath("id", postIdSchema).build(),
    response: dataResponseSchema(z.object({ liked: z.literal(false) })),
  },
  {
    method: "get",
    path: "/api/v1/admin/posts/:id/comments",
    alias: "listPostComments",
    parameters: parametersBuilder()
      .addPath("id", postIdSchema)
      .addQuery("page", page.page)
      .addQuery("pageSize", page.pageSize)
      .build(),
    response: postCommentListResponseSchema,
  },
  {
    method: "post",
    path: "/api/v1/admin/posts/:id/comments",
    alias: "createPostComment",
    parameters: parametersBuilder()
      .addPath("id", postIdSchema)
      .addBody(postCommentInputSchema)
      .build(),
    response: dataResponseSchema(postCommentDtoSchema),
  },
  {
    method: "delete",
    path: "/api/v1/admin/posts/:id/comments/:commentId",
    alias: "deletePostComment",
    parameters: parametersBuilder()
      .addPath("id", postIdSchema)
      .addPath("commentId", postIdSchema)
      .build(),
    response: deletedResponse,
  },
]);
export type PostInput = z.infer<typeof postInputSchema>;
export type PostAttachmentInput = z.infer<typeof postAttachmentInputSchema>;
export type PostListQuery = z.infer<typeof postListQuerySchema>;
export type PostPageQuery = z.infer<typeof postPageQuerySchema>;
export type PostDto = z.infer<typeof postDtoSchema>;
export type PostCommentDto = z.infer<typeof postCommentDtoSchema>;
