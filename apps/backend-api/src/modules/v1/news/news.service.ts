import { runInTransaction } from "../../../config/transaction";
import { sanitizeStoredRichText } from "../../../lib/rich-text";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";
import type {
  CreateNewsRequest,
  NewsDto,
  NewsListItemDto,
  NewsListQuery,
  PublishNewsRequest,
  UpdateNewsRequest,
} from "@repo/shared-schema";
import {
  lockNewsCategoryForUpdate,
  newsCategoryId,
  parseNewsCategoryId,
  toNewsCategoryDto,
  toNewsCategoryOptionDto,
} from "../news-categories/news-categories.service";

const newsInclude = {
  category: true,
} satisfies Prisma.NewsInclude;

export type NewsModel = Prisma.NewsGetPayload<{
  include: typeof newsInclude;
}>;

// List views never need the article body (unbounded TEXT); select exactly what
// toNewsListItemDto reads so list queries stay small.
const newsListSelect = {
  id: true,
  categoryId: true,
  title: true,
  author: true,
  thumbnailUrl: true,
  metaDescription: true,
  content:true,
  slug: true,
  publicationStatus: true,
  publishedAt: true,
  createdAt: true,
  updatedAt: true,
  deletedAt: true,
  category: { select: { id: true, name: true, status: true } },
} satisfies Prisma.NewsSelect;

export type NewsListRow = Prisma.NewsGetPayload<{
  select: typeof newsListSelect;
}>;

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

function expectedDate(expectedUpdatedAt?: string) {
  if (!expectedUpdatedAt) return null;
  const date = new Date(expectedUpdatedAt);
  if (Number.isNaN(date.getTime())) {
    throw new NewsServiceError(400, "Invalid expectedUpdatedAt");
  }
  return date;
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
  return {
    ...newsWhere(query),
    publicationStatus: "PUBLISHED",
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

function newsData(input: UpdateNewsRequest | CreateNewsRequest) {
  const isDraftUpdate = input.publicationStatus === "DRAFT";

  return {
    ...(input.categoryId !== undefined
      ? { categoryId: categoryId(input.categoryId) }
      : {}),
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.author !== undefined ? { author: input.author } : {}),
    ...(input.thumbnailUrl !== undefined
      ? { thumbnailUrl: input.thumbnailUrl }
      : {}),
    ...(input.thumbnailPublicId !== undefined
      ? { thumbnailPublicId: input.thumbnailPublicId }
      : {}),
    ...(input.content !== undefined ? { content: sanitizeStoredRichText(input.content) } : {}),
    ...(input.metaDescription !== undefined
      ? { metaDescription: input.metaDescription }
      : {}),
    ...(input.publicationStatus !== undefined
      ? { publicationStatus: input.publicationStatus }
      : {}),
    ...(isDraftUpdate ? { publishedAt: null } : {}),
  } satisfies Prisma.NewsUpdateInput;
}

async function atomicNewsUpdate(
  tx: Prisma.TransactionClient,
  news: NewsModel,
  input: UpdateNewsRequest | PublishNewsRequest,
  data: Prisma.NewsUpdateInput,
) {
  const expected = expectedDate(input.expectedUpdatedAt);
  const nextExpectedMillisecond = expected
    ? new Date(expected.getTime() + 1)
    : null;
  const where = {
    id: news.id,
    deletedAt: null,
    ...(expected && nextExpectedMillisecond
      ? { updatedAt: { gte: expected, lt: nextExpectedMillisecond } }
      : {}),
  };
  const result = await tx.news.updateMany({
    where,
    data: { ...data, updatedAt: new Date() },
  });
  if (result.count !== 1) {
    throw new NewsServiceError(
      409,
      "News was modified by another user; reload and retry",
    );
  }
}

async function reloadNews(
  id: bigint,
  tx: Prisma.TransactionClient | typeof prisma = prisma,
) {
  return tx.news.findUniqueOrThrow({
    where: { id },
    include: newsInclude,
  });
}

export function toNewsDto(news: NewsModel): NewsDto {
  return {
    id: newsId(news.id) ?? "",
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
    const where = newsWhere(normalizedQuery);

    const [news, total] = await Promise.all([
      prisma.news.findMany({
        where,
        select: newsListSelect,
        orderBy: newsOrderBy(normalizedQuery),
        skip: (normalizedQuery.page - 1) * normalizedQuery.pageSize,
        take: normalizedQuery.pageSize,
      }),
      prisma.news.count({ where }),
    ]);
    return { news, total };
  },

  async findPublicPage(
    query: NewsListQuery = DEFAULT_NEWS_LIST_QUERY,
  ): Promise<{ news: NewsListRow[]; total: number }> {
    const normalizedQuery = { ...DEFAULT_NEWS_LIST_QUERY, ...query };
    const where = publicNewsWhere(normalizedQuery);

    const [news, total] = await Promise.all([
      prisma.news.findMany({
        where,
        select: newsListSelect,
        orderBy: newsOrderBy(normalizedQuery),
        skip: (normalizedQuery.page - 1) * normalizedQuery.pageSize,
        take: normalizedQuery.pageSize,
      }),
      prisma.news.count({ where }),
    ]);
    return { news, total };
  },

  findById(id: string): Promise<NewsModel | null> {
    return prisma.news.findFirst({
      where: { id: parseNewsCategoryId(id), deletedAt: null },
      include: newsInclude,
    });
  },

  findPublicById(id: string): Promise<NewsModel | null> {
    return prisma.news.findFirst({
      where: {
        id: parseNewsCategoryId(id),
        deletedAt: null,
        publicationStatus: "PUBLISHED",
      },
      include: newsInclude,
    });
  },

  findPublicBySlug(slug: string): Promise<NewsModel | null> {
    return prisma.news.findFirst({
      where: {
        slug,
        deletedAt: null,
        publicationStatus: "PUBLISHED",
      },
      include: newsInclude,
    });
  },

  async create(input: CreateNewsRequest): Promise<NewsModel> {
    return runInTransaction(
      async (tx) => {
        await assertCategoryAssignable(tx, input.categoryId);
        if (input.publicationStatus === "PUBLISHED") {
          requirePublishReady(input);
        }
        const publicationStatus = input.publicationStatus ?? "DRAFT";
        const slug = await uniqueNewsSlug(tx, input.slug ?? input.title);
        const savedNews = await tx.news.create({
          data: {
            categoryId: categoryId(input.categoryId),
            title: input.title,
            author: input.author ?? null,
            thumbnailUrl: input.thumbnailUrl ?? null,
            thumbnailPublicId: input.thumbnailPublicId ?? null,
            content: sanitizeStoredRichText(input.content ?? null),
            metaDescription: input.metaDescription ?? null,
            slug,
            publicationStatus,
            publishedAt: publicationStatus === "PUBLISHED" ? new Date() : null,
          },
        });

        return reloadNews(savedNews.id, tx);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },

  async update(news: NewsModel, input: UpdateNewsRequest): Promise<NewsModel> {
    return runInTransaction(
      async (tx) => {
        await assertCategoryAssignable(tx, input.categoryId);
        await atomicNewsUpdate(tx, news, input, newsData(input));
        return reloadNews(news.id, tx);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },

  async publish(
    news: NewsModel,
    input: PublishNewsRequest,
  ): Promise<NewsModel> {
    return runInTransaction(
      async (tx) => {
        await assertCategoryAssignable(tx, input.categoryId);
        await atomicNewsUpdate(tx, news, input, {
          ...newsData(input),
          publicationStatus: "PUBLISHED",
          publishedAt: new Date(),
        });
        return reloadNews(news.id, tx);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  },

  softDelete(news: NewsModel): Promise<NewsModel> {
    return prisma.news.update({
      where: { id: news.id },
      data: { deletedAt: new Date() },
      include: newsInclude,
    });
  },
};

function requirePublishReady(input: CreateNewsRequest | PublishNewsRequest) {
  if (
    !input.categoryId ||
    !input.author ||
    !input.thumbnailUrl ||
    !input.content
  ) {
    throw new NewsServiceError(
      400,
      "Published news requires category, author, thumbnail, and content",
    );
  }
}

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
