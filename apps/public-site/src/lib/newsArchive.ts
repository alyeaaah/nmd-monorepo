import type { NewsDto, NewsListItemDto } from "@repo/shared-schema/v1";
import { boundNewsExcerpt } from "@repo/shared-schema/v1";
export { newsArticlePath as newsHref } from "@repo/shared-schema/v1";
import { plainTextFromRichText } from "@/lib/richText";

export function formatDate(value: string | null) {
  if (!value) return "Recently";
  return new Intl.DateTimeFormat("en", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export function excerptFromArticle(article: NewsListItemDto | NewsDto) {
  // Paginated responses contain the persisted bounded excerpt, not body
  // markup. The existing single lead/detail contract remains full; bound
  // its fallback locally without altering article detail or SEO rendering.
  const excerpt = "excerpt" in article ? article.excerpt : boundNewsExcerpt(
    plainTextFromRichText(article.metaDescription) || plainTextFromRichText(article.content)
  );
  return excerpt || `Read the latest update from ${article.category?.name ?? "NMDC Feed"}.`;
}

export function paginationPages(currentPage: number, totalPages: number) {
  const start = Math.max(1, Math.min(currentPage - 2, totalPages - 4));
  const end = Math.min(totalPages, start + 4);
  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}

