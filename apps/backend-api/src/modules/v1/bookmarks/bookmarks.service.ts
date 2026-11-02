import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";
import type {
  BookmarkContentType,
  BookmarkDto,
  BookmarkListQuery,
  CreateBookmarkRequest,
} from "@repo/shared-schema";

type BookmarkModel = Prisma.BookmarkGetPayload<object>;

const DEFAULT_BOOKMARK_LIST_QUERY: BookmarkListQuery = {
  page: 1,
  pageSize: 20,
  sort: "newest",
};

export class BookmarkServiceError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function bookmarkId(id: bigint | number | string | null | undefined) {
  return id == null ? null : id.toString();
}

function contentId(value: number) {
  return BigInt(value);
}

function bookmarkWhere(userId: string, query: BookmarkListQuery) {
  return {
    userId,
    deletedAt: null,
    ...(query.contentIds ? { contentId: { in: query.contentIds.split(",").map(BigInt) } } : {}),
    ...(query.contentType ? { contentType: query.contentType } : {}),
  } satisfies Prisma.BookmarkWhereInput;
}

function bookmarkOrderBy(query: BookmarkListQuery) {
  const direction = query.sort === "oldest" ? "asc" : "desc";
  return [
    { createdAt: direction },
    { id: direction },
  ] satisfies Prisma.BookmarkOrderByWithRelationInput[];
}

async function ensureBookmarkableContent(input: CreateBookmarkRequest) {
  const id = contentId(input.contentId);

  if (input.contentType === "NEWS") {
    const count = await prisma.news.count({
      where: {
        id,
        deletedAt: null,
        publicationStatus: "PUBLISHED",
      },
    });
    return count > 0;
  }

  if (input.contentType === "JOURNAL") {
    const count = await prisma.journal.count({
      where: {
        id,
        deletedAt: null,
        publicationStatus: "PUBLISHED",
      },
    });
    return count > 0;
  }

  const count = await prisma.premiumContent.count({
    where: {
      id,
      deletedAt: null,
      publicationStatus: "PUBLISHED",
    },
  });
  return count > 0;
}

export function bookmarkTitleKey(contentType: string, id: bigint | number | string) {
  return `${contentType}:${id.toString()}`;
}

/** One query per content type present on the page (at most three). */
async function bookmarkTitles(bookmarks: BookmarkModel[]) {
  const idsByType = new Map<string, bigint[]>();
  for (const bookmark of bookmarks) {
    const ids = idsByType.get(bookmark.contentType) ?? [];
    ids.push(BigInt(bookmark.contentId));
    idsByType.set(bookmark.contentType, ids);
  }
  const titles = new Map<string, string>();
  const add = (type: string, rows: { id: bigint; title: string }[]) =>
    rows.forEach((row) => titles.set(bookmarkTitleKey(type, row.id), row.title));
  await Promise.all(
    [...idsByType].map(async ([type, ids]) => {
      const where = { id: { in: ids }, deletedAt: null };
      const select = { id: true, title: true } as const;
      if (type === "JOURNAL") add(type, await prisma.journal.findMany({ where, select }));
      else if (type === "PREMIUM_CONTENT") add(type, await prisma.premiumContent.findMany({ where, select }));
      else if (type === "NEWS") add(type, await prisma.news.findMany({ where, select }));
    }),
  );
  return titles;
}

export function toBookmarkDto(bookmark: BookmarkModel, title: string | null = null): BookmarkDto {
  return {
    title,
    id: bookmarkId(bookmark.id) ?? "",
    userId: bookmark.userId,
    contentType: bookmark.contentType as BookmarkContentType,
    contentId: bookmarkId(bookmark.contentId) ?? "",
    createdAt: bookmark.createdAt.toISOString(),
    deletedAt: bookmark.deletedAt?.toISOString() ?? null,
  };
}

export const bookmarkService = {
  async findPage(
    userId: string,
    query: BookmarkListQuery = DEFAULT_BOOKMARK_LIST_QUERY,
  ): Promise<{ bookmarks: BookmarkModel[]; total: number; titles: Map<string, string> }> {
    const normalizedQuery = {
      ...DEFAULT_BOOKMARK_LIST_QUERY,
      ...query,
    };
    const where = bookmarkWhere(userId, normalizedQuery);

    const [bookmarks, total] = await Promise.all([
      prisma.bookmark.findMany({
        where,
        orderBy: bookmarkOrderBy(normalizedQuery),
        skip: (normalizedQuery.page - 1) * normalizedQuery.pageSize,
        take: normalizedQuery.pageSize,
      }),
      prisma.bookmark.count({ where }),
    ]);

    return { bookmarks, total, titles: await bookmarkTitles(bookmarks) };
  },

  async create(
    userId: string,
    input: CreateBookmarkRequest,
  ): Promise<BookmarkModel> {
    const exists = await ensureBookmarkableContent(input);
    if (!exists) {
      throw new BookmarkServiceError(404, "Bookmark content not found");
    }

    const activeBookmark = await prisma.bookmark.findFirst({
      where: {
        userId,
        contentType: input.contentType,
        contentId: contentId(input.contentId),
        deletedAt: null,
      },
    });
    if (activeBookmark) return activeBookmark;

    try {
      return await prisma.bookmark.create({
        data: {
          userId,
          contentType: input.contentType,
          contentId: contentId(input.contentId),
        },
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        const bookmark = await prisma.bookmark.findFirst({
          where: {
            userId,
            contentType: input.contentType,
            contentId: contentId(input.contentId),
            deletedAt: null,
          },
        });
        if (bookmark) return bookmark;
      }

      throw err;
    }
  },

  /**
   * Soft-deletes the user's active bookmark. Idempotent: returns false when
   * nothing was bookmarked. Re-bookmarking later creates a new row (the
   * unique index only covers rows where deleted_at is null).
   */
  async remove(userId: string, input: CreateBookmarkRequest): Promise<boolean> {
    const result = await prisma.bookmark.updateMany({
      where: {
        userId,
        contentType: input.contentType,
        contentId: contentId(input.contentId),
        deletedAt: null,
      },
      data: { deletedAt: new Date() },
    });
    return result.count > 0;
  },
};
