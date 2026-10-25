import { runInTransaction } from "../../../config/transaction";
import type {
  PostInput,
  PostListQuery,
  PostPageQuery,
} from "@repo/shared-schema";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";

export class PostServiceError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}
const authorSelect = { id: true, name: true, avatarUrl: true } as const;
export function postInclude(userId: string, spaceWhere?: Prisma.SpaceWhereInput) {
  return {
    createdBy: { select: authorSelect },
    spaces: {
      where: { space: spaceWhere ?? { deletedAt: null } },
      include: { space: { select: { id: true, name: true, slug: true } } },
      orderBy: { spaceId: "asc" as const },
    },
    attachments: {
      orderBy: [{ sortOrder: "asc" as const }, { id: "asc" as const }],
    },
    likes: { where: { userId }, select: { userId: true } },
    _count: {
      select: { likes: true, comments: { where: { deletedAt: null } } },
    },
  } satisfies Prisma.SpacePostInclude;
}
type PostRecord = Prisma.SpacePostGetPayload<{
  include: ReturnType<typeof postInclude>;
}>;
export function toPostDto(post: PostRecord) {
  return {
    id: post.id,
    title: post.title,
    caption: post.caption,
    author: post.createdBy,
    createdAt: post.createdAt.toISOString(),
    updatedAt: post.updatedAt.toISOString(),
    spaces: post.spaces.map(({ space }) => space),
    attachments: post.attachments.map(
      ({
        id,
        type,
        url,
        publicId,
        fileName,
        mimeType,
        sizeBytes,
        sortOrder,
      }) => ({
        id,
        type,
        url,
        publicId,
        fileName,
        mimeType,
        sizeBytes,
        sortOrder,
      }),
    ),
    likeCount: post._count.likes,
    commentCount: post._count.comments,
    likedByMe: post.likes.length > 0,
  };
}
const commentInclude = { user: { select: authorSelect } } as const;
type CommentRecord = Prisma.SpacePostCommentGetPayload<{
  include: typeof commentInclude;
}>;
function toCommentDto(comment: CommentRecord) {
  return {
    id: comment.id,
    postId: comment.postId,
    body: comment.body,
    author: comment.user,
    createdAt: comment.createdAt.toISOString(),
  };
}
export function postWhere(query: PostListQuery): Prisma.SpacePostWhereInput {
  return {
    deletedAt: null,
    ...(query.postId ? { id: query.postId } : {}),
    ...(query.spaceId
      ? {
          spaces: {
            some: { spaceId: query.spaceId, space: { deletedAt: null } },
          },
        }
      : {}),
    ...(query.from || query.to
      ? {
          createdAt: {
            ...(query.from ? { gte: new Date(query.from) } : {}),
            ...(query.to ? { lte: new Date(query.to) } : {}),
          },
        }
      : {}),
    ...(query.q
      ? {
          OR: [
            { title: { contains: query.q, mode: "insensitive" } },
            { caption: { contains: query.q, mode: "insensitive" } },
            {
              spaces: {
                some: {
                  space: {
                    deletedAt: null,
                    OR: [
                      { name: { contains: query.q, mode: "insensitive" } },
                      { slug: { contains: query.q, mode: "insensitive" } },
                    ],
                  },
                },
              },
            },
          ],
        }
      : {}),
  };
}
async function activePost(id: string, db: Prisma.TransactionClient = prisma) {
  const post = await db.spacePost.findFirst({
    where: { id, deletedAt: null },
    select: { id: true },
  });
  if (!post) throw new PostServiceError(404, "Post not found");
  return post;
}

export const postsService = {
  async list(query: PostListQuery, userId: string) {
    const where = postWhere(query);
    const [posts, total] = await prisma.$transaction([
      prisma.spacePost.findMany({
        where,
        include: postInclude(userId),
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.spacePost.count({ where }),
    ]);
    return {
      data: posts.map(toPostDto),
      meta: { page: query.page, pageSize: query.pageSize, total },
    };
  },
  async spaces(query: PostPageQuery & { q?: string }) {
    const where: Prisma.SpaceWhereInput = {
      deletedAt: null,
      status: "ACTIVE",
      ...(query.q
        ? {
            OR: [
              { name: { contains: query.q, mode: "insensitive" } },
              { slug: { contains: query.q, mode: "insensitive" } },
            ],
          }
        : {}),
    };
    const [data, total] = await prisma.$transaction([
      prisma.space.findMany({
        where,
        select: { id: true, name: true, slug: true },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.space.count({ where }),
    ]);
    return {
      data,
      meta: { page: query.page, pageSize: query.pageSize, total },
    };
  },
  async create(input: PostInput, userId: string) {
    return runInTransaction(async (tx) => {
      const spaces = await tx.space.count({
        where: {
          id: { in: input.spaceIds },
          deletedAt: null,
          status: "ACTIVE",
        },
      });
      if (spaces !== input.spaceIds.length)
        throw new PostServiceError(400, "Select existing, active spaces");
      const post = await tx.spacePost.create({
        data: {
          title: input.title,
          caption: input.caption,
          createdById: userId,
          spaces: { create: input.spaceIds.map((spaceId) => ({ spaceId })) },
          attachments: { create: input.attachments },
        },
        include: postInclude(userId),
      });
      return toPostDto(post);
    });
  },
  async remove(id: string) {
    const result = await prisma.spacePost.updateMany({
      where: { id, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (!result.count) throw new PostServiceError(404, "Post not found");
    return { id, deleted: true as const };
  },
  async like(id: string, userId: string, liked: boolean) {
    return runInTransaction(async (tx) => {
      await activePost(id, tx);
      if (liked)
        await tx.spacePostLike.createMany({
          data: [{ postId: id, userId }],
          skipDuplicates: true,
        });
      else await tx.spacePostLike.deleteMany({ where: { postId: id, userId } });
      return { liked };
    });
  },
  async comments(id: string, query: PostPageQuery) {
    await activePost(id);
    const where = { postId: id, deletedAt: null };
    const [comments, total] = await prisma.$transaction([
      prisma.spacePostComment.findMany({
        where,
        include: commentInclude,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.spacePostComment.count({ where }),
    ]);
    return {
      data: comments.map(toCommentDto),
      meta: { page: query.page, pageSize: query.pageSize, total },
    };
  },
  async comment(id: string, body: string, userId: string) {
    return runInTransaction(async (tx) => {
      await activePost(id, tx);
      return toCommentDto(
        await tx.spacePostComment.create({
          data: { postId: id, userId, body },
          include: commentInclude,
        }),
      );
    });
  },
  async removeComment(id: string, commentId: string, actorId: string) {
    return runInTransaction(async (tx) => {
      await activePost(id, tx);
      const result = await tx.spacePostComment.updateMany({
        where: { id: commentId, postId: id, deletedAt: null },
        data: { deletedAt: new Date(), deletedById: actorId },
      });
      if (!result.count) throw new PostServiceError(404, "Comment not found");
      return { id: commentId, deleted: true as const };
    });
  },
};
