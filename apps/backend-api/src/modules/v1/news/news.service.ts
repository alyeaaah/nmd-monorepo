import { runInTransaction } from "../../../config/transaction";
import { sanitizeStoredRichText } from "../../../lib/rich-text";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";
import type {
  CreateNewsRequest,
  NewsDto,
  NewsListItemDto,
  NewsListQuery,
  UpdateNewsRequest,
} from "@repo/shared-schema";
import {
  lockNewsCategoryForUpdate,
  newsCategoryId,
  parseNewsCategoryId,
  toNewsCategoryDto,
  toNewsCategoryOptionDto,
} from "../news-categories/news-categories.service";

const revisionInclude = { category: true } satisfies Prisma.NewsRevisionInclude;
type Revision = Prisma.NewsRevisionGetPayload<{ include: typeof revisionInclude }>;
const staffInclude = {
  revisions: { orderBy: { version: "desc" }, take: 1, include: revisionInclude },
} satisfies Prisma.NewsInclude;
const publicInclude = { liveRevision: { include: revisionInclude } } satisfies Prisma.NewsInclude;

export type NewsModel = Prisma.NewsGetPayload<object> & {
  category: Revision["category"];
  revisionVersion?: number;
  gallery: Prisma.JsonValue;
};
export type NewsListRow = NewsModel;

function projectRevision(story: Prisma.NewsGetPayload<object>, revision: Revision, staff = false): NewsModel {
  return {
    ...story,
    category: revision.category,
    categoryId: revision.categoryId,
    title: revision.title,
    author: revision.author,
    thumbnailUrl: revision.thumbnailUrl,
    thumbnailPublicId: revision.thumbnailPublicId,
    content: revision.content,
    metaDescription: revision.metaDescription,
    updatedAt: revision.updatedAt,
    gallery: revision.gallery,
    ...(staff ? { revisionVersion: revision.version } : {}),
  };
}

function workingStory(story: Prisma.NewsGetPayload<{ include: typeof staffInclude }>): NewsModel {
  const revision = story.revisions[0];
  if (!revision) throw new NewsServiceError(409, "News has no working revision");
  return projectRevision(story, revision, true);
}

function publicStory(story: Prisma.NewsGetPayload<{ include: typeof publicInclude }>): NewsModel | null {
  return story.liveRevision?.status === "APPROVED"
    ? projectRevision(story, story.liveRevision)
    : null;
}

const DEFAULT_NEWS_LIST_QUERY: NewsListQuery = {
  page: 1,
  pageSize: 20,
  sortBy: "createdAt",
  sortOrder: "desc",
};

export class NewsServiceError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function newsId(id: bigint | number | string | null | undefined) {
  return id == null ? null : id.toString();
}

function categoryId(id: string | null | undefined) {
  return id ? parseNewsCategoryId(id) : null;
}

async function assertCategoryAssignable(
  tx: Prisma.TransactionClient,
  categoryIdValue: string | null | undefined,
) {
  if (!categoryIdValue) return null;

  const category = await lockNewsCategoryForUpdate(tx, categoryIdValue);
  if (!category || !category.status) {
    throw new NewsServiceError(400, "News category not found");
  }

  return category;
}

function newsWhere(query: NewsListQuery) {
  return {
    deletedAt: null,
    ...(query.q
      ? { title: { contains: query.q, mode: Prisma.QueryMode.insensitive } }
      : {}),
    ...(query.categoryId !== undefined
      ? { categoryId: categoryId(query.categoryId) }
      : {}),
    ...(query.publicationStatus !== undefined
      ? { publicationStatus: query.publicationStatus }
      : {}),
    ...(query.createdFrom
      ? { createdAt: { gte: new Date(query.createdFrom) } }
      : {}),
  } satisfies Prisma.NewsWhereInput;
}

function publicNewsWhere(query: NewsListQuery) {
  const { q, categoryId: category, ...identity } = query;
  return {
    ...newsWhere(identity),
    publicationStatus: "PUBLISHED",
    liveRevision: { is: {
      status: "APPROVED",
      ...(category !== undefined ? { categoryId: categoryId(category) } : {}),
      ...(q ? { OR: [
        { title: { contains: q, mode: "insensitive" } },
        { metaDescription: { contains: q, mode: "insensitive" } },
      ] } : {}),
    } },
  } satisfies Prisma.NewsWhereInput;
}

function newsOrderBy(query: NewsListQuery) {
  const direction = query.sortOrder ?? "desc";
  if (query.sortBy === "title") {
    return [
      { title: direction },
      { id: "asc" },
    ] satisfies Prisma.NewsOrderByWithRelationInput[];
  }
  if (query.sortBy === "publishedAt") {
    return [
      { publishedAt: direction },
      { createdAt: direction },
      { id: direction },
    ] satisfies Prisma.NewsOrderByWithRelationInput[];
  }
  if (query.sortBy === "updatedAt") {
    return [
      { updatedAt: direction },
      { id: direction },
    ] satisfies Prisma.NewsOrderByWithRelationInput[];
  }
  return [
    { createdAt: direction },
    { id: direction },
  ] satisfies Prisma.NewsOrderByWithRelationInput[];
}

async function lockWorkingStory(tx: Prisma.TransactionClient, id: bigint, version?: number) {
  await tx.$queryRaw`SELECT id FROM public.news WHERE id = ${id} FOR UPDATE`;
  const story = await tx.news.findFirst({ where: { id, deletedAt: null }, include: staffInclude });
  if (!story || version === undefined || story.revisions[0]?.version !== version) {
    throw new NewsServiceError(409, "News changed; reload the working revision and retry");
  }
  return workingStory(story);
}

export function toNewsDto(news: NewsModel): NewsDto {
  return {
    id: newsId(news.id) ?? "",
    ...(news.revisionVersion !== undefined ? { revisionVersion: news.revisionVersion } : {}),
    categoryId: newsCategoryId(news.categoryId),
    category: news.category ? toNewsCategoryDto(news.category) : null,
    title: news.title,
    author: news.author ?? null,
    thumbnailUrl: news.thumbnailUrl ?? null,
    thumbnailPublicId: news.thumbnailPublicId ?? null,
    content: news.content ?? null,
    metaDescription: news.metaDescription ?? null,
    slug: news.slug ?? null,
    publicationStatus: news.publicationStatus,
    publishedAt: news.publishedAt?.toISOString() ?? null,
    createdAt: news.createdAt.toISOString(),
    updatedAt: news.updatedAt.toISOString(),
    deletedAt: news.deletedAt?.toISOString() ?? null,
  };
}

export function toNewsListItemDto(news: NewsListRow): NewsListItemDto {
  return {
    id: newsId(news.id) ?? "",
    ...(news.revisionVersion !== undefined ? { revisionVersion: news.revisionVersion } : {}),
    categoryId: newsCategoryId(news.categoryId),
    category: news.category ? toNewsCategoryOptionDto(news.category) : null,
    title: news.title,
    author: news.author ?? null,
    content: news.content ?? null,
    thumbnailUrl: news.thumbnailUrl ?? null,
    metaDescription: news.metaDescription ?? null,
    slug: news.slug ?? null,
    publicationStatus: news.publicationStatus,
    publishedAt: news.publishedAt?.toISOString() ?? null,
    createdAt: news.createdAt.toISOString(),
    updatedAt: news.updatedAt.toISOString(),
    deletedAt: news.deletedAt?.toISOString() ?? null,
  };
}

export const newsService = {
  async findPage(
    query: NewsListQuery = DEFAULT_NEWS_LIST_QUERY,
  ): Promise<{ news: NewsListRow[]; total: number }> {
    const normalizedQuery = { ...DEFAULT_NEWS_LIST_QUERY, ...query };
    const { q, categoryId: category, publicationStatus, createdFrom, sortBy } = normalizedQuery;
    const filters = [Prisma.sql`n.deleted_at IS NULL`];
    if (q) filters.push(Prisma.sql`strpos(lower(r.title), lower(${q})) > 0`);
    if (category !== undefined) filters.push(Prisma.sql`r.category_id = ${categoryId(category)}`);
    if (publicationStatus) filters.push(Prisma.sql`n.publication_status::text = ${publicationStatus}`);
    if (createdFrom) filters.push(Prisma.sql`n.created_at >= ${new Date(createdFrom)}`);
    const direction = normalizedQuery.sortOrder === "asc" ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    const sort = sortBy === "title" ? Prisma.sql`r.title` :
      sortBy === "updatedAt" ? Prisma.sql`r.updated_at` :
      sortBy === "publishedAt" ? Prisma.sql`n.published_at` : Prisma.sql`n.created_at`;
    return prisma.$transaction(async (tx) => {
      const offset = (normalizedQuery.page - 1) * normalizedQuery.pageSize;
      const [{ ids, total }] = await tx.$queryRaw<{ ids: bigint[]; total: bigint }[]>`
        WITH matching AS (
          SELECT n.id, ${sort} AS sort_value FROM public.news n
          JOIN LATERAL (
            SELECT title, category_id, updated_at FROM public.news_revisions
            WHERE news_id = n.id ORDER BY version DESC LIMIT 1
          ) r ON true
          WHERE ${Prisma.join(filters, " AND ")}
        )
        SELECT ARRAY(SELECT id FROM matching ORDER BY sort_value ${direction}, id ASC
          LIMIT ${normalizedQuery.pageSize} OFFSET ${offset}) AS ids,
          (SELECT count(*) FROM matching) AS total
      `;
      const rows = await tx.news.findMany({ where: { id: { in: ids } }, include: staffInclude });
      const byId = new Map(rows.map(row => [row.id, workingStory(row)]));
      return { news: ids.map(id => byId.get(id)!), total: Number(total) };
    }, { isolationLevel: "RepeatableRead" });
  },

  async findPublicPage(
    query: NewsListQuery = DEFAULT_NEWS_LIST_QUERY,
  ): Promise<{ news: NewsListRow[]; total: number }> {
    const normalizedQuery = { ...DEFAULT_NEWS_LIST_QUERY, ...query };
    const where = publicNewsWhere(normalizedQuery);

    const [news, total] = await prisma.$transaction([
      prisma.news.findMany({
        where,
        include: publicInclude,
        orderBy: normalizedQuery.sortBy === "title"
          ? [{ liveRevision: { title: normalizedQuery.sortOrder } }, { id: "asc" }]
          : normalizedQuery.sortBy === "updatedAt"
            ? [{ liveRevision: { updatedAt: normalizedQuery.sortOrder } }, { id: "asc" }]
            : newsOrderBy(normalizedQuery),
        skip: (normalizedQuery.page - 1) * normalizedQuery.pageSize,
        take: normalizedQuery.pageSize,
      }),
      prisma.news.count({ where }),
    ], { isolationLevel: "RepeatableRead" });
    return { news: news.map(publicStory).filter((story) => story !== null), total };
  },

  async findById(id: string): Promise<NewsModel | null> {
    const story = await prisma.news.findFirst({
      where: { id: parseNewsCategoryId(id), deletedAt: null },
      include: staffInclude,
    });
    return story ? workingStory(story) : null;
  },

  async findPublicById(id: string): Promise<NewsModel | null> {
    const story = await prisma.news.findFirst({
      where: { ...publicNewsWhere(DEFAULT_NEWS_LIST_QUERY), id: parseNewsCategoryId(id) },
      include: publicInclude,
    });
    return story ? publicStory(story) : null;
  },

  async findPublicBySlug(slug: string): Promise<NewsModel | null> {
    const story = await prisma.news.findFirst({
      where: { ...publicNewsWhere(DEFAULT_NEWS_LIST_QUERY), slug },
      include: publicInclude,
    });
    return story ? publicStory(story) : null;
  },

  async create(input: CreateNewsRequest, authorUserId?: string): Promise<NewsModel> {
    if (input.publicationStatus === "PUBLISHED") {
      throw new NewsServiceError(403, "Publication requires human review");
    }
    return runInTransaction(
      async (tx) => {
        await assertCategoryAssignable(tx, input.categoryId);
        const slug = await uniqueNewsSlug(tx, input.slug ?? input.title);
        const content = {
          title: input.title,
          author: input.author ?? null,
          thumbnailUrl: input.thumbnailUrl ?? null,
          thumbnailPublicId: input.thumbnailPublicId ?? null,
          content: sanitizeStoredRichText(input.content ?? null),
          metaDescription: input.metaDescription ?? null,
        };
        const category = categoryId(input.categoryId);
        const story = await tx.news.create({
          data: {
            ...content,
            categoryId: category,
            slug,
            revisions: { create: {
              ...content, version: 1, authorUserId, categoryId: category,
            } },
          },
          include: staffInclude,
        });
        return workingStory(story);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },

  async update(news: NewsModel, input: UpdateNewsRequest, canPublish = false, authorUserId?: string): Promise<NewsModel> {
    if (input.publicationStatus === "PUBLISHED") {
      throw new NewsServiceError(403, "Publication requires human review");
    }
    const withdrawal = input.publicationStatus === "DRAFT";
    if (withdrawal && news.publicationStatus === "PUBLISHED" && !canPublish) {
      throw new NewsServiceError(403, "Publication permission required");
    }
    return runInTransaction(async (tx) => {
      const current = await lockWorkingStory(tx, news.id, input.expectedRevisionVersion);
      if (current.publicationStatus !== news.publicationStatus) {
        throw new NewsServiceError(409, "Publication changed; reload and retry");
      }
      const withdrawLive = withdrawal && current.publicationStatus === "PUBLISHED";
      if (withdrawLive) {
        if (Object.keys(input).some(key => !["publicationStatus", "expectedRevisionVersion"].includes(key))) {
          throw new NewsServiceError(403, "Withdraw without editing public content");
        }
      }
      await assertCategoryAssignable(tx, input.categoryId);
      const revision = await tx.newsRevision.create({
        data: {
          newsId: news.id,
          version: current.revisionVersion! + 1,
          gallery: Array.isArray(current.gallery) ? current.gallery : [],
          authorUserId,
          categoryId: input.categoryId === undefined ? current.categoryId : categoryId(input.categoryId),
          title: input.title ?? current.title,
          author: input.author === undefined ? current.author : input.author,
          thumbnailUrl: input.thumbnailUrl === undefined ? current.thumbnailUrl : input.thumbnailUrl,
          thumbnailPublicId: input.thumbnailPublicId === undefined ? current.thumbnailPublicId : input.thumbnailPublicId,
          content: input.content === undefined ? current.content : sanitizeStoredRichText(input.content),
          metaDescription: input.metaDescription === undefined ? current.metaDescription : input.metaDescription,
        },
        include: revisionInclude,
      });
      if (withdrawLive) {
        const withdrawn = await tx.news.update({
          where: { id: news.id },
          data: { publicationStatus: "DRAFT", liveRevisionVersion: null },
        });
        return projectRevision(withdrawn, revision, true);
      }
      return projectRevision(current, revision, true);
    });
  },

  async softDelete(news: NewsModel, canPublish = false, expectedVersion?: number): Promise<NewsModel> {
    if (news.publicationStatus === "PUBLISHED" && !canPublish) {
      throw new NewsServiceError(403, "Publication permission required");
    }
    return runInTransaction(async (tx) => {
      const current = await lockWorkingStory(tx, news.id, expectedVersion);
      if (current.publicationStatus !== news.publicationStatus) {
        throw new NewsServiceError(409, "Publication changed; reload and retry");
      }
      const story = await tx.news.update({
        where: { id: news.id },
        data: { deletedAt: new Date(), liveRevisionVersion: null },
        include: staffInclude,
      });
      return workingStory(story);
    });
  },
};

const MAX_SLUG_LENGTH = 180;

export function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, "");
}

/**
 * Readable, unique slug among live articles: `my-title`, then `my-title-2`, …
 * The partial unique index `uq_news_slug_live` is the real guarantee; a
 * concurrent insert of the same slug surfaces as P2002 -> 409.
 */
async function uniqueNewsSlug(
  tx: Prisma.TransactionClient,
  source: string,
): Promise<string> {
  const base = slugify(source) || "article";
  const taken = await tx.news.findMany({
    where: { deletedAt: null, slug: { startsWith: base } },
    select: { slug: true },
  });
  const used = new Set(taken.map((row) => row.slug));
  if (!used.has(base)) return base;
  for (let suffix = 2; ; suffix += 1) {
    const candidate = `${base}-${suffix}`;
    if (!used.has(candidate)) return candidate;
  }
}
