import type { BreakingPlacementState, PublicBreakingPlacement, SetBreakingPlacementRequest } from "@repo/shared-schema";
import { prisma } from "../../../config/prisma";
import { runInTransaction } from "../../../config/transaction";
import type { Prisma } from "../../../generated/prisma/client";
import { resolveAuthContextForUserId } from "../../../middlewares/require-auth";
import type { SessionClaims } from "../auth/session";

export class BreakingPlacementError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

type Placement = {
  version: number; newsId: bigint | null; label: string | null;
  startsMs: number | null; expiresMs: number | null; updatedMs: number;
};
const iso = (ms: number) => new Date(ms).toISOString();
function toState(row: Placement): BreakingPlacementState {
  const placement = row.newsId !== null && row.label !== null && row.startsMs !== null && row.expiresMs !== null
    ? { newsId: String(row.newsId), label: row.label, startsAt: iso(row.startsMs), expiresAt: iso(row.expiresMs) }
    : null;
  return { version: row.version, updatedAt: iso(row.updatedMs), placement };
}

async function getState(tx: Prisma.TransactionClient): Promise<BreakingPlacementState> {
  // pg adapter may interpret a non-UTC timestamptz wall clock as UTC.
  // Read and write absolute epoch seconds instead of relying on that mapping.
  const [row] = await tx.$queryRaw<Placement[]>`
    SELECT version, news_id AS "newsId", label,
      (extract(epoch FROM starts_at) * 1000)::double precision AS "startsMs",
      (extract(epoch FROM expires_at) * 1000)::double precision AS "expiresMs",
      (extract(epoch FROM updated_at) * 1000)::double precision AS "updatedMs"
    FROM public.news_breaking_placement WHERE id=1
  `;
  if (!row) throw new BreakingPlacementError(503, "Breaking news placement is not initialized");
  return toState(row);
}

async function requirePublishingEditor(tx: Prisma.TransactionClient, session: SessionClaims) {
  await tx.$queryRaw`SELECT epoch FROM public.authz_state WHERE id = 1 FOR SHARE`;
  const auth = await resolveAuthContextForUserId(session.userId, tx);
  if (!session.interactive || !auth?.staffEligible || auth.user.tokenVersion !== session.ver ||
      !["credentials", "google"].includes(auth.user.authProvider) || !auth.permissions.includes("news.publish")) {
    throw new BreakingPlacementError(403, "An eligible human publishing editor is required");
  }
}

async function databaseNow(tx: Prisma.TransactionClient): Promise<number> {
  const [{ at }] = await tx.$queryRaw<{ at: number }[]>`
    SELECT (extract(epoch FROM clock_timestamp()) * 1000)::double precision AS at
  `;
  return at;
}

/** Clear only this story's selected placement under the existing story lock. */
export async function clearBreakingPlacementForNews(tx: Prisma.TransactionClient, newsId: bigint) {
  await tx.$executeRaw`
    UPDATE public.news_breaking_placement
    SET news_id=NULL, label=NULL, starts_at=NULL, expires_at=NULL,
      version=version+1, updated_at=clock_timestamp()
    WHERE id=1 AND news_id=${newsId}
  `;
}

type PublicPlacementRow = {
  newsId: bigint; label: string; startsMs: number; expiresMs: number; title: string; slug: string | null;
};

/** One MVCC statement checks the persisted placement time and current approved live revision.
 * Optional internal instant exists only for deterministic local contract tests; never exposed over HTTP.
 */
export async function readPublicBreakingPlacement(at?: Date): Promise<PublicBreakingPlacement | null> {
  // Passing a clock is reserved for internal tests. Runtime HTTP always omits it.
  const rows = await prisma.$queryRaw<PublicPlacementRow[]>`
    WITH instant AS MATERIALIZED (SELECT COALESCE(to_timestamp(${at ? at.getTime()/1000 : null}::double precision), clock_timestamp()) AS at)
    SELECT p.news_id AS "newsId", p.label,
      (extract(epoch FROM p.starts_at) * 1000)::double precision AS "startsMs",
      (extract(epoch FROM p.expires_at) * 1000)::double precision AS "expiresMs",
      r.title, n.slug
    FROM public.news_breaking_placement p
    JOIN public.news n ON n.id=p.news_id AND n.deleted_at IS NULL AND n.publication_status::text='PUBLISHED'
    JOIN public.news_revisions r ON r.news_id=n.id AND r.version=n.live_revision_version AND r.status::text='APPROVED'
    CROSS JOIN instant i
    WHERE p.id=1 AND p.starts_at <= i.at AND i.at < p.expires_at
  `;
  const row = rows[0];
  return row ? { newsId: String(row.newsId), label: row.label, startsAt: iso(row.startsMs),
    expiresAt: iso(row.expiresMs), title: row.title, slug: row.slug } : null;
}

export const breakingPlacementService = {
  async get(): Promise<BreakingPlacementState> {
    return prisma.$transaction(getState);
  },
  async set(input: SetBreakingPlacementRequest, session: SessionClaims): Promise<BreakingPlacementState> {
    const newsId = BigInt(input.newsId);
    const startsAt = new Date(input.startsAt), expiresAt = new Date(input.expiresAt);
    if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(expiresAt.getTime()) || startsAt >= expiresAt) {
      throw new BreakingPlacementError(400, "Expiry must follow the start time");
    }
    return runInTransaction(async tx => {
      // Consistent with editorial withdrawal and lead-selection locking order.
      await tx.$queryRaw`SELECT id FROM public.news WHERE id=${newsId} FOR UPDATE`;
      await requirePublishingEditor(tx, session);
      const story = await tx.news.findFirst({
        where: { id: newsId, deletedAt: null, publicationStatus: "PUBLISHED", liveRevision: { is: { status: "APPROVED" } } },
        select: { id: true },
      });
      if (!story) throw new BreakingPlacementError(409, "Breaking placement requires currently published, approved news");
      const now = await databaseNow(tx);
      if (expiresAt.getTime() <= now) throw new BreakingPlacementError(400, "Expiry must be in the future");
      const changed = await tx.$executeRaw`
        UPDATE public.news_breaking_placement
        SET news_id=${newsId}, label=${input.label},
          starts_at=to_timestamp(${startsAt.getTime()/1000}::double precision),
          expires_at=to_timestamp(${expiresAt.getTime()/1000}::double precision),
          updated_at=clock_timestamp(), version=version+1
        WHERE id=1 AND version=${input.expectedVersion}
      `;
      if (changed !== 1) throw new BreakingPlacementError(409, "Breaking placement changed; reload before retrying");
      return getState(tx);
    });
  },
  async clear(expectedVersion: number, session: SessionClaims): Promise<BreakingPlacementState> {
    return runInTransaction(async tx => {
      await requirePublishingEditor(tx, session);
      const changed = await tx.$executeRaw`
        UPDATE public.news_breaking_placement
        SET news_id=NULL, label=NULL, starts_at=NULL, expires_at=NULL,
          updated_at=clock_timestamp(), version=version+1
        WHERE id=1 AND version=${expectedVersion}
      `;
      if (changed !== 1) throw new BreakingPlacementError(409, "Breaking placement changed; reload before retrying");
      return getState(tx);
    });
  },
};

/** Both API and CDN caches must observe the time window on every read.
 * Future UI work must also avoid reusing a cached rendered banner after expiry. */
export function setBreakingNoStore(res: { setHeader(name: string, value: string): unknown }) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("CDN-Cache-Control", "no-store");
  res.setHeader("Vercel-CDN-Cache-Control", "no-store");
}
