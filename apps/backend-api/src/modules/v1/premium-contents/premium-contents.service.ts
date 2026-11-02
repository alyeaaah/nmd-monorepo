import { runInTransaction } from "../../../config/transaction";
import { sanitizeStoredRichText } from "../../../lib/rich-text";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";
import type {
  CreatePremiumContentRequest,
  HcpPremiumContentListQuery,
  PremiumContentDto,
  PremiumContentListItemDto,
  PremiumContentListQuery,
  PublishPremiumContentRequest,
  UpdatePremiumContentRequest,
} from "@repo/shared-schema";

export type PremiumContentModel = Prisma.PremiumContentGetPayload<object>;

const DEFAULT_PREMIUM_CONTENT_LIST_QUERY: PremiumContentListQuery = {
  page: 1,
  pageSize: 20,
  sortBy: "createdAt",
  sortOrder: "desc",
};

const DEFAULT_HCP_PREMIUM_CONTENT_LIST_QUERY: HcpPremiumContentListQuery = {
  page: 1,
  pageSize: 9,
  sort: "newest",
};

export class PremiumContentServiceError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function premiumContentId(id: bigint | number | string | null | undefined) {
  return id == null ? null : id.toString();
}

function parsePremiumContentId(id: string) {
  return BigInt(id);
}

function expectedDate(expectedUpdatedAt?: string) {
  if (!expectedUpdatedAt) return null;
  const date = new Date(expectedUpdatedAt);
  if (Number.isNaN(date.getTime())) {
    throw new PremiumContentServiceError(400, "Invalid expectedUpdatedAt");
  }
  return date;
}

function reviewedDate(value?: string | null) {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new PremiumContentServiceError(400, "Invalid lastReviewed");
  }
  return date;
}

function premiumContentWhere(query: PremiumContentListQuery) {
  return {
    deletedAt: null,
    ...(query.q
      ? { title: { contains: query.q, mode: Prisma.QueryMode.insensitive } }
      : {}),
    ...(query.type !== undefined ? { type: query.type } : {}),
    ...(query.publicationStatus !== undefined
      ? { publicationStatus: query.publicationStatus }
      : {}),
  } satisfies Prisma.PremiumContentWhereInput;
}

function premiumContentOrderBy(query: PremiumContentListQuery) {
  const direction = query.sortOrder ?? "desc";
  if (query.sortBy === "title") {
    return [
      { title: direction },
      { id: "asc" },
    ] satisfies Prisma.PremiumContentOrderByWithRelationInput[];
  }
  if (query.sortBy === "publishedAt") {
    return [
      { publishedAt: direction },
      { createdAt: direction },
      { id: direction },
    ] satisfies Prisma.PremiumContentOrderByWithRelationInput[];
  }
  if (query.sortBy === "updatedAt") {
    return [
      { updatedAt: direction },
      { id: direction },
    ] satisfies Prisma.PremiumContentOrderByWithRelationInput[];
  }
  return [
    { createdAt: direction },
    { id: direction },
  ] satisfies Prisma.PremiumContentOrderByWithRelationInput[];
}

function hcpPremiumContentWhere(query: HcpPremiumContentListQuery) {
  const publishedAt =
    query.year !== undefined
      ? {
          gte: new Date(Date.UTC(query.year, 0, 1)),
          lt: new Date(Date.UTC(query.year + 1, 0, 1)),
        }
      : undefined;

  return {
    deletedAt: null,
    publicationStatus: "PUBLISHED",
    ...(query.q
      ? {
          OR: [
            { title: { contains: query.q, mode: Prisma.QueryMode.insensitive } },
            {
              shortDescription: {
                contains: query.q,
                mode: Prisma.QueryMode.insensitive,
              },
            },
            { source: { contains: query.q, mode: Prisma.QueryMode.insensitive } },
          ],
        }
      : {}),
    ...(query.type !== undefined ? { type: query.type } : {}),
    ...(query.therapeuticArea !== undefined
      ? { source: query.therapeuticArea }
      : {}),
    ...(publishedAt ? { publishedAt } : {}),
  } satisfies Prisma.PremiumContentWhereInput;
}

function hcpPremiumContentOrderBy(query: HcpPremiumContentListQuery) {
  if (query.sort === "title") {
    return [
      { title: "asc" },
      { id: "asc" },
    ] satisfies Prisma.PremiumContentOrderByWithRelationInput[];
  }

  const direction = query.sort === "oldest" ? "asc" : "desc";
  return [
    { publishedAt: direction },
    { createdAt: direction },
    { id: direction },
  ] satisfies Prisma.PremiumContentOrderByWithRelationInput[];
}

function premiumContentData(
  input:
    | CreatePremiumContentRequest
    | UpdatePremiumContentRequest
    | PublishPremiumContentRequest,
) {
  const isDraftUpdate = input.publicationStatus === "DRAFT";
  const lastReviewed = reviewedDate(input.lastReviewed);

  return {
    ...(input.type !== undefined ? { type: input.type } : {}),
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.author !== undefined ? { author: input.author } : {}),
    ...(input.thumbnailUrl !== undefined
      ? { thumbnailUrl: input.thumbnailUrl }
      : {}),
    ...(input.thumbnailPublicId !== undefined
      ? { thumbnailPublicId: input.thumbnailPublicId }
      : {}),
    ...(input.content !== undefined ? { content: sanitizeStoredRichText(input.content) } : {}),
    ...(input.information !== undefined
      ? { information: input.information }
      : {}),
    ...(input.videoUrl !== undefined ? { videoUrl: input.videoUrl } : {}),
    ...(input.videoPublicId !== undefined
      ? { videoPublicId: input.videoPublicId }
      : {}),
    ...(input.shortDescription !== undefined
      ? { shortDescription: input.shortDescription }
      : {}),
    ...(input.durationMinutes !== undefined
      ? { durationMinutes: input.durationMinutes }
      : {}),
    ...(input.readingTimeMinutes !== undefined
      ? { readingTimeMinutes: input.readingTimeMinutes }
      : {}),
    ...(input.accessType !== undefined ? { accessType: input.accessType } : {}),
    ...(input.contentOwner !== undefined
      ? { contentOwner: input.contentOwner }
      : {}),
    ...(input.copyrightStatus !== undefined
      ? { copyrightStatus: input.copyrightStatus }
      : {}),
    ...(lastReviewed !== undefined ? { lastReviewed } : {}),
    ...(input.source !== undefined ? { source: input.source } : {}),
    ...(input.publicationStatus !== undefined
      ? { publicationStatus: input.publicationStatus }
      : {}),
    ...(isDraftUpdate ? { publishedAt: null } : {}),
  } satisfies Prisma.PremiumContentUpdateInput;
}

async function atomicPremiumContentUpdate(
  tx: Prisma.TransactionClient,
  premiumContent: PremiumContentModel,
  input: UpdatePremiumContentRequest | PublishPremiumContentRequest,
  data: Prisma.PremiumContentUpdateInput,
) {
  const expected = expectedDate(input.expectedUpdatedAt);
  const nextExpectedMillisecond = expected
    ? new Date(expected.getTime() + 1)
    : null;
  const where = {
    id: premiumContent.id,
    deletedAt: null,
    ...(expected && nextExpectedMillisecond
      ? { updatedAt: { gte: expected, lt: nextExpectedMillisecond } }
      : {}),
  };
  const result = await tx.premiumContent.updateMany({
    where,
    data: { ...data, updatedAt: new Date() },
  });
  if (result.count !== 1) {
    throw new PremiumContentServiceError(
      409,
      "Premium content was modified by another user; reload and retry",
    );
  }
}

async function reloadPremiumContent(
  id: bigint,
  tx: Prisma.TransactionClient | typeof prisma = prisma,
) {
  return tx.premiumContent.findUniqueOrThrow({
    where: { id },
  });
}

function lastReviewedIso(value: Date | null) {
  return value?.toISOString() ?? null;
}

export function toPremiumContentDto(
  premiumContent: PremiumContentModel,
): PremiumContentDto {
  return {
    id: premiumContentId(premiumContent.id) ?? "",
    type: premiumContent.type,
    title: premiumContent.title,
    slug: premiumContent.slug,
    author: premiumContent.author ?? null,
    thumbnailUrl: premiumContent.thumbnailUrl ?? null,
    thumbnailPublicId: premiumContent.thumbnailPublicId ?? null,
    content: premiumContent.content ?? null,
    information: premiumContent.information ?? null,
    videoUrl: premiumContent.videoUrl ?? null,
    videoPublicId: premiumContent.videoPublicId ?? null,
    shortDescription: premiumContent.shortDescription ?? null,
    durationMinutes: premiumContent.durationMinutes ?? null,
    readingTimeMinutes: premiumContent.readingTimeMinutes ?? null,
    accessType: premiumContent.accessType ?? null,
    contentOwner: premiumContent.contentOwner ?? null,
    copyrightStatus: premiumContent.copyrightStatus ?? null,
    lastReviewed: lastReviewedIso(premiumContent.lastReviewed),
    source: premiumContent.source ?? null,
    publicationStatus: premiumContent.publicationStatus,
    publishedAt: premiumContent.publishedAt?.toISOString() ?? null,
    createdAt: premiumContent.createdAt.toISOString(),
    updatedAt: premiumContent.updatedAt.toISOString(),
    deletedAt: premiumContent.deletedAt?.toISOString() ?? null,
  };
}

export function toPremiumContentListItemDto(
  premiumContent: PremiumContentModel,
): PremiumContentListItemDto {
  const dto = toPremiumContentDto(premiumContent);
  const { content, information, videoUrl, videoPublicId, ...listItem } = dto;
  return listItem;
}

export const premiumContentService = {
  async findPage(
    query: PremiumContentListQuery = DEFAULT_PREMIUM_CONTENT_LIST_QUERY,
  ): Promise<{ premiumContents: PremiumContentModel[]; total: number }> {
    const normalizedQuery = {
      ...DEFAULT_PREMIUM_CONTENT_LIST_QUERY,
      ...query,
    };
    const where = premiumContentWhere(normalizedQuery);

    const [premiumContents, total] = await Promise.all([
      prisma.premiumContent.findMany({
        where,
        orderBy: premiumContentOrderBy(normalizedQuery),
        skip: (normalizedQuery.page - 1) * normalizedQuery.pageSize,
        take: normalizedQuery.pageSize,
      }),
      prisma.premiumContent.count({ where }),
    ]);
    return { premiumContents, total };
  },

  async findHcpPage(
    query: HcpPremiumContentListQuery = DEFAULT_HCP_PREMIUM_CONTENT_LIST_QUERY,
  ): Promise<{
    premiumContents: PremiumContentModel[];
    total: number;
    therapeuticAreas: string[];
    years: number[];
  }> {
    const normalizedQuery = {
      ...DEFAULT_HCP_PREMIUM_CONTENT_LIST_QUERY,
      ...query,
    };
    const where = hcpPremiumContentWhere(normalizedQuery);
    const publishedWhere = {
      deletedAt: null,
      publicationStatus: "PUBLISHED",
    } satisfies Prisma.PremiumContentWhereInput;

    const [premiumContents, total, filterRows] = await Promise.all([
      prisma.premiumContent.findMany({
        where,
        orderBy: hcpPremiumContentOrderBy(normalizedQuery),
        skip: (normalizedQuery.page - 1) * normalizedQuery.pageSize,
        take: normalizedQuery.pageSize,
      }),
      prisma.premiumContent.count({ where }),
      prisma.premiumContent.findMany({
        where: publishedWhere,
        select: { source: true, publishedAt: true },
      }),
    ]);

    const therapeuticAreas = Array.from(
      new Set(
        filterRows
          .map((row) => row.source)
          .filter((source): source is string => Boolean(source)),
      ),
    ).sort((a, b) => a.localeCompare(b));
    const years = Array.from(
      new Set(
        filterRows
          .map((row) => row.publishedAt?.getUTCFullYear())
          .filter((year): year is number => Boolean(year)),
      ),
    ).sort((a, b) => b - a);

    return { premiumContents, total, therapeuticAreas, years };
  },

  findPublishedById(id: string): Promise<PremiumContentModel | null> {
    return prisma.premiumContent.findFirst({
      where: {
        id: parsePremiumContentId(id),
        deletedAt: null,
        publicationStatus: "PUBLISHED",
      },
    });
  },

  findById(id: string): Promise<PremiumContentModel | null> {
    return prisma.premiumContent.findFirst({
      where: { id: parsePremiumContentId(id), deletedAt: null },
    });
  },

  async create(input: CreatePremiumContentRequest): Promise<PremiumContentModel> {
    return runInTransaction(
      async (tx) => {
        if (input.publicationStatus === "PUBLISHED") {
          requirePublishReady(input);
        }
        const publicationStatus = input.publicationStatus ?? "DRAFT";
        const savedPremiumContent = await tx.premiumContent.create({
          data: {
            type: input.type,
            title: input.title,
            slug: await uniquePremiumContentSlug(tx, input.title, new Date()),
            author: input.author ?? null,
            thumbnailUrl: input.thumbnailUrl ?? null,
            thumbnailPublicId: input.thumbnailPublicId ?? null,
            content: sanitizeStoredRichText(input.content ?? null),
            information: input.information ?? null,
            videoUrl: input.videoUrl ?? null,
            videoPublicId: input.videoPublicId ?? null,
            shortDescription: input.shortDescription ?? null,
            durationMinutes: input.durationMinutes ?? null,
            readingTimeMinutes: input.readingTimeMinutes ?? null,
            accessType: input.accessType ?? null,
            contentOwner: input.contentOwner ?? null,
            copyrightStatus: input.copyrightStatus ?? null,
            lastReviewed: reviewedDate(input.lastReviewed) ?? null,
            source: input.source ?? null,
            publicationStatus,
            publishedAt: publicationStatus === "PUBLISHED" ? new Date() : null,
          },
        });

        return reloadPremiumContent(savedPremiumContent.id, tx);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },

  async update(
    premiumContent: PremiumContentModel,
    input: UpdatePremiumContentRequest,
  ): Promise<PremiumContentModel> {
    return runInTransaction(
      async (tx) => {
        await atomicPremiumContentUpdate(
          tx,
          premiumContent,
          input,
          premiumContentData(input),
        );
        return reloadPremiumContent(premiumContent.id, tx);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },

  async publish(
    premiumContent: PremiumContentModel,
    input: PublishPremiumContentRequest,
  ): Promise<PremiumContentModel> {
    return runInTransaction(
      async (tx) => {
        requirePublishReady(input);
        await atomicPremiumContentUpdate(tx, premiumContent, input, {
          ...premiumContentData(input),
          publicationStatus: "PUBLISHED",
          publishedAt: new Date(),
        });
        return reloadPremiumContent(premiumContent.id, tx);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },

  softDelete(premiumContent: PremiumContentModel): Promise<PremiumContentModel> {
    return prisma.premiumContent.update({
      where: { id: premiumContent.id },
      data: { deletedAt: new Date() },
    });
  },
};

function requirePublishReady(
  input: CreatePremiumContentRequest | PublishPremiumContentRequest,
) {
  const commonReady =
    !!input.thumbnailUrl &&
    !!input.accessType &&
    !!input.contentOwner &&
    !!input.copyrightStatus &&
    !!input.lastReviewed &&
    !!input.source;
  const typeReady =
    input.type === "VIDEO"
      ? !!input.videoUrl && !!input.shortDescription && !!input.durationMinutes
      : !!input.content && !!input.readingTimeMinutes;

  if (!commonReady || !typeReady) {
    throw new PremiumContentServiceError(
      400,
      "Published premium content requires media, access, ownership, review, source, and content details",
    );
  }
}

const MAX_SLUG_TITLE_LENGTH = 200;

/** `My Title: Part 2` -> `my-title-part-2` (ASCII, lowercase, hyphenated). */
export function slugifyTitle(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_TITLE_LENGTH)
    .replace(/-+$/g, "");
}

/**
 * Share slug `<title>-<unix-seconds>`, generated once at creation and kept on
 * title edits so shared links never break. The unique index
 * `uq_premium_contents_slug` is the real guarantee; the suffix loop only
 * avoids a 409 for the same title created twice in one second.
 */
export async function uniquePremiumContentSlug(
  tx: Prisma.TransactionClient,
  title: string,
  createdAt: Date,
): Promise<string> {
  const base = `${slugifyTitle(title) || "content"}-${Math.floor(createdAt.getTime() / 1000)}`;
  const taken = new Set(
    (
      await tx.premiumContent.findMany({
        where: { slug: { startsWith: base } },
        select: { slug: true },
      })
    ).map((row) => row.slug),
  );
  if (!taken.has(base)) return base;
  for (let suffix = 2; ; suffix += 1) {
    const candidate = `${base}-${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
}
