import { prisma } from "../config/prisma";
import { deriveNewsExcerpt } from "./news-excerpt";

/**
 * Offline, opt-in backfill; never called from a request handler. Read bodies
 * only in bounded batches. Only a missing excerpt is written; keep immutable
 * revision content, dates, status and identifiers unchanged.
 */
export async function backfillNewsExcerpts(apply: boolean, batchSize = 100) {
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 250) {
    throw new Error("Invalid excerpt backfill batch size");
  }
  const before = await prisma.newsRevision.count({ where: { excerpt: null } });
  if (!apply) return { before, updated: 0, remaining: before };
  let updated = 0;
  while (true) {
    const rows = await prisma.newsRevision.findMany({
      where: { excerpt: null },
      select: { newsId: true, version: true, content: true, metaDescription: true },
      orderBy: [{ newsId: "asc" }, { version: "asc" }],
      take: batchSize,
    });
    if (!rows.length) break;
    let progress = 0;
    for (const row of rows) {
      const excerpt = deriveNewsExcerpt(row.metaDescription, row.content);
      // Atomic compare-and-set: do not replace a concurrently generated
      // excerpt or derive from stale data; never update revision timestamps.
      progress += await prisma.$executeRaw`
        UPDATE public.news_revisions SET excerpt=${excerpt}
        WHERE news_id=${row.newsId} AND version=${row.version}
          AND excerpt IS NULL
          AND content IS NOT DISTINCT FROM ${row.content}
          AND meta_description IS NOT DISTINCT FROM ${row.metaDescription}
      `;
    }
    updated += progress;
    if (progress === 0) {
      // A quiet rollout is recommended. Avoid infinite looping if another
      // process changes every candidate while we are deriving it.
      throw new Error("Excerpt backfill made no progress; stop writers and retry");
    }
  }
  const remaining = await prisma.newsRevision.count({ where: { excerpt: null } });
  return { before, updated, remaining };
}
