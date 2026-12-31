import { Prisma } from "../../../generated/prisma/client";

/** Shared by retirement and the admin list filtered by category. The
 * caller binds n = nondeleted story, r = its latest working revision.
 * Superseded revisions (and the legacy news.category_id) are not active
 * assignments. An approved live revision can still reference a section
 * while a newer working revision has moved to another section. */
export function newsCategoryReferencePredicate(categoryId: bigint) {
  return Prisma.sql`(
    r.category_id = ${categoryId}
    OR (n.publication_status::text = 'PUBLISHED' AND EXISTS (
      SELECT 1 FROM public.news_revisions live
      WHERE live.news_id = n.id
        AND live.version = n.live_revision_version
        AND live.status::text = 'APPROVED'
        AND live.category_id = ${categoryId}
    ))
  )`;
}

export async function countNewsCategoryReferences(tx: Prisma.TransactionClient, categoryId: bigint) {
  const [result] = await tx.$queryRaw<{ count: bigint }[]>`
    SELECT count(*) AS count
    FROM public.news n
    JOIN LATERAL (
      SELECT category_id FROM public.news_revisions
      WHERE news_id = n.id ORDER BY version DESC LIMIT 1
    ) r ON true
    WHERE n.deleted_at IS NULL AND ${newsCategoryReferencePredicate(categoryId)}
  `;
  return Number(result.count);
}
