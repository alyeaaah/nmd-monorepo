import {
  decodeStoredRichText,
  type PublicHcpResourceQuery,
} from "@repo/shared-schema";
import sanitizeHtml from "sanitize-html";
import { prisma } from "../../../config/prisma";
import { htmlToPlainText } from "../../../lib/rich-text";

function previewText(value: string | null): string {
  if (!value) return "";
  const text = htmlToPlainText(
    sanitizeHtml(decodeStoredRichText(value), {
      allowedTags: ["p", "br", "div", "li"],
      allowedAttributes: {},
    }),
  );
  return text.length > 300 ? `${text.slice(0, 299).trimEnd()}…` : text;
}

const publishedWhere = {
  deletedAt: null,
  publicationStatus: "PUBLISHED" as const,
};
const newestFirst = [
  { publishedAt: { sort: "desc" as const, nulls: "last" as const } },
  { id: "desc" as const },
];

export const publicHcpResourcesService = {
  async journals(query: PublicHcpResourceQuery) {
    const [journals, total] = await Promise.all([
      prisma.journal.findMany({
        where: publishedWhere,
        select: {
          id: true,
          title: true,
          evidenceSummary: true,
          authorName: true,
          publisher: true,
          publishedAt: true,
          updatedAt: true,
          category: { select: { name: true, status: true, deletedAt: true } },
        },
        orderBy: newestFirst,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.journal.count({ where: publishedWhere }),
    ]);
    return {
      data: journals.map((journal) => ({
        id: journal.id.toString(),
        title: journal.title,
        category:
          journal.category?.status && !journal.category.deletedAt
            ? journal.category.name
            : null,
        summary: previewText(journal.evidenceSummary),
        author: journal.authorName,
        publisher: journal.publisher,
        year: (journal.publishedAt ?? journal.updatedAt).getUTCFullYear(),
      })),
      meta: { ...query, total },
    };
  },

  async premiumContents(query: PublicHcpResourceQuery) {
    const [contents, total] = await Promise.all([
      prisma.premiumContent.findMany({
        where: publishedWhere,
        select: {
          id: true,
          title: true,
          type: true,
          shortDescription: true,
          content: true,
          thumbnailUrl: true,
          durationMinutes: true,
          readingTimeMinutes: true,
        },
        orderBy: newestFirst,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.premiumContent.count({ where: publishedWhere }),
    ]);
    return {
      data: contents.map((content) => ({
        id: content.id.toString(),
        title: content.title,
        type: content.type,
        // Articles do not have a short description in the CMS. Publish only
        // a bounded plain-text excerpt, never the full body or video URL.
        summary: previewText(
          content.shortDescription ||
            (content.type === "ARTICLE" ? content.content : null),
        ),
        thumbnailUrl: content.thumbnailUrl,
        durationMinutes: content.durationMinutes,
        readingTimeMinutes: content.readingTimeMinutes,
      })),
      meta: { ...query, total },
    };
  },
};
