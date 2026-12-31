import type { NewsListItemDto } from "@repo/shared-schema/v1";
import { plainTextFromRichText } from "@/lib/richText";

export function newsHref(article: Pick<NewsListItemDto, "slug" | "id">) {
  return `/news/${article.slug ?? article.id}`;
}

export function formatDate(value: string | null) {
  if (!value) return "Recently";
  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function excerptFromArticle(article: NewsListItemDto) {
  // The CMS meta description is the card excerpt (QA #42); the generic line
  // is only a fallback for articles saved without one.
  return (
    plainTextFromRichText(article.metaDescription) || plainTextFromRichText(article.content) ||
    `Read the latest update from ${article.category?.name ?? "NMDC Feed"}.`
  );
}

export function paginationPages(currentPage: number, totalPages: number) {
  const start = Math.max(1, Math.min(currentPage - 2, totalPages - 4));
  const end = Math.min(totalPages, start + 4);
  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}

