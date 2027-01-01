import { normalizeNewsId, newsArticlePath } from "@repo/shared-schema";
import type { NewsListItemDto } from "@repo/shared-schema";

export const RSS_PAGE_SIZE = 50;

type NewsPage = {
  data: NewsListItemDto[];
  meta: { page: number; pageSize: number; total: number };
};

export function xmlText(value: string): string {
  // XML 1.0 permits TAB, LF, CR, BMP scalar values and valid surrogate pairs.
  const validXml = Array.from(value, (char) => {
    const cp = char.codePointAt(0)!;
    return cp === 0x9 || cp === 0xa || cp === 0xd ||
      (cp >= 0x20 && cp <= 0xd7ff) ||
      (cp >= 0xe000 && cp <= 0xfffd) ||
      (cp >= 0x10000 && cp <= 0x10ffff)
      ? char
      : "\uFFFD";
  }).join("");

  return validXml
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function dateOrThrow(value: string, field: string): Date {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    throw new Error(`Invalid RSS ${field}`);
  }
  return date;
}

export function buildRss(page: NewsPage, siteUrl: URL, siteName: string): string {
  const { data, meta } = page;

  if (
    meta.page !== 1 ||
    meta.pageSize !== RSS_PAGE_SIZE ||
    !Number.isSafeInteger(meta.total) ||
    meta.total < 0 ||
    data.length !== Math.min(meta.total, RSS_PAGE_SIZE)
  ) {
    throw new Error("Incomplete RSS source page");
  }

  const seen = new Set<string>();
  const items = data.map((article) => {
    const id = normalizeNewsId(article.id);
    if (
      !id || id !== article.id || id === "0" ||
      seen.has(id) ||
      article.publicationStatus !== "PUBLISHED" ||
      article.deletedAt !== null
    ) {
      throw new Error("Invalid RSS source item");
    }
    seen.add(id);

    const publishedAt = dateOrThrow(
      article.publishedAt ?? "",
      "publication date",
    );
    const link = new URL(newsArticlePath(article), siteUrl).href;

    return {
      id,
      title: article.title,
      excerpt: article.excerpt,
      link,
      publishedAt,
      createdAt: dateOrThrow(article.createdAt, "creation date"),
    };
  });

  // Match the public API ordering: publication date, creation date, then ID.
  items.sort(
    (a, b) =>
      b.publishedAt.getTime() - a.publishedAt.getTime() ||
      b.createdAt.getTime() - a.createdAt.getTime() ||
      (BigInt(a.id) > BigInt(b.id) ? -1 : BigInt(a.id) < BigInt(b.id) ? 1 : 0),
  );

  const channelLink = xmlText(siteUrl.toString());
  const body = items.map((item) => `    <item>
      <title>${xmlText(item.title)}</title>
      <link>${xmlText(item.link)}</link>
      <guid isPermaLink="false">urn:nmdc-feed:news:${xmlText(item.id)}</guid>
      <pubDate>${item.publishedAt.toUTCString()}</pubDate>
      <description>${xmlText(item.excerpt)}</description>
    </item>`).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${xmlText(siteName)}</title>
    <link>${channelLink}</link>
    <description>Latest published stories from ${xmlText(siteName)}.</description>
${body}
  </channel>
</rss>`;
}
