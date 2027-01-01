import { RESERVED_NEWS_AUTHOR_SLUG, type CreateNewsAuthor, type NewsAuthorDto, type NewsAuthorListQuery, type PublicNewsAuthor, type UpdateNewsAuthor } from "@repo/shared-schema";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";
import { runInTransaction } from "../../../config/transaction";
import { resolveAuthContextForUserId } from "../../../middlewares/require-auth";
import type { SessionClaims } from "../auth/session";

export class NewsAuthorError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

// Explicitly select only editorial profile fields; no link to the users table.
export const authorProfileSelect = {
  id: true, slug: true, displayName: true, bio: true, photoUrl: true, isPublic: true, version: true,
} satisfies Prisma.NewsAuthorProfileSelect;
export type AuthorProfile = Prisma.NewsAuthorProfileGetPayload<{ select: typeof authorProfileSelect }>;

export function staffAuthor(profile: AuthorProfile): NewsAuthorDto {
  return { id: profile.id, slug: profile.slug, displayName: profile.displayName, bio: profile.bio,
    photoUrl: profile.photoUrl, isPublic: profile.isPublic, version: profile.version };
}
export function liveAuthor(profile: AuthorProfile | null): PublicNewsAuthor | undefined {
  if (!profile?.isPublic || profile.slug === RESERVED_NEWS_AUTHOR_SLUG) return undefined;
  return { slug: profile.slug, displayName: profile.displayName, bio: profile.bio, photoUrl: profile.photoUrl };
}

async function requirePublisher(tx: Prisma.TransactionClient, session: SessionClaims) {
  await tx.$queryRaw`SELECT epoch FROM public.authz_state WHERE id=1 FOR SHARE`;
  const auth = await resolveAuthContextForUserId(session.userId, tx);
  if (!session.interactive || !auth?.staffEligible || auth.user.tokenVersion !== session.ver ||
      !["credentials","google"].includes(auth.user.authProvider) || !auth.permissions.includes("news.publish")) {
    throw new NewsAuthorError(403, "An eligible human publishing editor is required");
  }
}

export async function assignPublicAuthor(tx: Prisma.TransactionClient, id: string): Promise<AuthorProfile> {
  // Lock the author row before snapshotting the name. A concurrent rename
  // or deactivation cannot change the selected identity during the save.
  await tx.$queryRaw`SELECT id FROM public.news_author_profiles WHERE id=${id}::uuid FOR SHARE`;
  const author = await tx.newsAuthorProfile.findUnique({ where: { id }, select: authorProfileSelect });
  if (!author || !author.isPublic) throw new NewsAuthorError(409, "Choose an active public author identity");
  return author;
}

export const newsAuthorsService = {
  async list(query: NewsAuthorListQuery) {
    const where: Prisma.NewsAuthorProfileWhereInput = {
      ...(query.status === "public" ? { isPublic: true } : {}),
      ...(query.q ? { OR: [{ displayName: { contains: query.q, mode: "insensitive" } }, { slug: { contains: query.q, mode: "insensitive" } }] } : {}),
    };
    return prisma.$transaction(async tx => {
      const rows = await tx.newsAuthorProfile.findMany({ where, select: authorProfileSelect, orderBy: [{ displayName: "asc" }, { id: "asc" }],
        skip: (query.page-1)*query.pageSize, take: query.pageSize });
      const total = await tx.newsAuthorProfile.count({ where });
      return { data: rows.map(staffAuthor), meta: { page: query.page, pageSize: query.pageSize, total } };
    }, { isolationLevel: "RepeatableRead" });
  },
  async create(input: CreateNewsAuthor, session: SessionClaims): Promise<NewsAuthorDto> {
    return runInTransaction(async tx => {
      await requirePublisher(tx, session);
      // Prisma can explicitly write default fields; use the exact granted
      // insert columns and let Postgres own id/version/timestamps.
      const [profile] = await tx.$queryRaw<AuthorProfile[]>`
        INSERT INTO public.news_author_profiles (slug,display_name,bio,photo_url,is_public)
        VALUES (${input.slug},${input.displayName},${input.bio??null},${input.photoUrl??null},${input.isPublic})
        ON CONFLICT (slug) DO NOTHING
        RETURNING id,slug,display_name AS "displayName",bio,photo_url AS "photoUrl",is_public AS "isPublic",version
      `;
      if (!profile) throw new NewsAuthorError(409, "That author slug is already in use");
      return staffAuthor(profile);
    });
  },
  async update(id: string, input: UpdateNewsAuthor, session: SessionClaims): Promise<NewsAuthorDto> {
    return runInTransaction(async tx => {
      await requirePublisher(tx, session);
      const result = await tx.newsAuthorProfile.updateMany({ where: { id, version: input.expectedVersion },
        data: { displayName: input.displayName, bio: input.bio, photoUrl: input.photoUrl,
          isPublic: input.isPublic, version: { increment: 1 }, updatedAt: new Date() } });
      if (result.count !== 1) throw new NewsAuthorError(409, "Author profile changed; reload before retrying");
      const profile = await tx.newsAuthorProfile.findUnique({ where: { id }, select: authorProfileSelect });
      if (!profile) throw new NewsAuthorError(409, "Author profile changed");
      return staffAuthor(profile);
    });
  },
};
