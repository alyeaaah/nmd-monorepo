import { newsArticlePath, publicBreakingPlacementSchema, type PublicBreakingPlacement } from "@repo/shared-schema/v1";

export function activeBreakingPlacement(input: unknown, now: number): PublicBreakingPlacement | null {
  if (!Number.isFinite(now)) return null;
  const parsed = publicBreakingPlacementSchema.safeParse(input);
  if (!parsed.success) return null;
  const entry = parsed.data;
  const start = Date.parse(entry.startsAt), expiry = Date.parse(entry.expiresAt);
  return Number.isFinite(start) && Number.isFinite(expiry) && start <= now && now < expiry ? entry : null;
}

export function breakingStoryHref(entry: PublicBreakingPlacement) {
  return newsArticlePath({ id: entry.newsId, slug: entry.slug });
}

/** HTTP Date has second precision. Be conservative about response age; never
 * extend a server-confirmed alert beyond its expiry due to transit or skew. */
export function breakingDeadline(entry: PublicBreakingPlacement, wallNow: number, monotonicNow: number, dateHeader: string | null, rttMs: number) {
  const date = dateHeader ? Date.parse(dateHeader) : NaN;
  const latest = Math.max(wallNow, Number.isFinite(date) ? date + 1000 + Math.max(0, rttMs) : wallNow);
  return monotonicNow + Math.max(0, Date.parse(entry.expiresAt) - latest);
}
