import type { HcpSpacePostQuery, PostPageQuery } from "@repo/shared-schema";
import { prisma } from "../../../config/prisma";
import { Prisma } from "../../../generated/prisma/client";
import { postInclude, postsService, toPostDto } from "../posts/posts.service";
import { HcpSpaceServiceError, hcpSpacesService } from "./spaces.service";

// This predicate is also applied to post tags so a cross-space post cannot reveal private space names.
export function readableSpaceWhere(userId: string): Prisma.SpaceWhereInput {
  return {
    status: "ACTIVE",
    deletedAt: null,
    OR: [
      { accessType: "OPEN" },
      { memberships: { some: { userId, status: "ACTIVE" } } },
    ],
  };
}
async function requireRead(userId: string, spaceId: string, interact = false) {
  const space = await hcpSpacesService.get(userId, spaceId);
  if (!space.canReadPosts)
    throw new HcpSpaceServiceError(403, "Join this space to read its posts");
  if (interact && !space.canInteract)
    throw new HcpSpaceServiceError(
      403,
      "Join this space to like or comment on posts",
    );
  return space;
}
async function requirePost(
  userId: string,
  spaceId: string,
  postId: string,
  interact = false,
) {
  await requireRead(userId, spaceId, interact);
  const post = await prisma.spacePost.findFirst({
    where: { id: postId, deletedAt: null, spaces: { some: { spaceId } } },
    select: { id: true },
  });
  if (!post)
    throw new HcpSpaceServiceError(404, "Post not found in this space");
}
export const hcpSpacePostsService = {
  async list(userId: string, spaceId: string, query: HcpSpacePostQuery) {
    await requireRead(userId, spaceId);
    const where: Prisma.SpacePostWhereInput = {
      deletedAt: null,
      spaces: { some: { spaceId } },
      ...(query.postId ? { id: query.postId } : {}),
    };
    const include = postInclude(userId, readableSpaceWhere(userId));
    const orderBy: Prisma.SpacePostOrderByWithRelationInput[] =
      query.sort === "trending"
        ? [{ likes: { _count: "desc" } }, { createdAt: "desc" }, { id: "desc" }]
        : [{ createdAt: "desc" }, { id: "desc" }];
    const [posts, total] = await prisma.$transaction([
      prisma.spacePost.findMany({
        where,
        include,
        orderBy,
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
  async like(userId: string, spaceId: string, postId: string, liked: boolean) {
    await requirePost(userId, spaceId, postId, true);
    return postsService.like(postId, userId, liked);
  },
  async comments(
    userId: string,
    spaceId: string,
    postId: string,
    query: PostPageQuery,
  ) {
    await requirePost(userId, spaceId, postId);
    return postsService.comments(postId, query);
  },
  async comment(userId: string, spaceId: string, postId: string, body: string) {
    await requirePost(userId, spaceId, postId, true);
    return postsService.comment(postId, body, userId);
  },
};
