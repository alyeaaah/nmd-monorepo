import { setBreakingPlacementSchema } from "@repo/shared-schema/v1";
import { resolveLocalSchedule } from "../news/scheduleTime";

/** Resolve both wall-clock times without guessing a DST offset. A start in
 * the past is valid for an immediate alert; its expiry must still be future. */
export function resolveBreakingInterval(start: string, expiry: string, zone: string, now = new Date()) {
  const from = resolveLocalSchedule(start, zone, new Date(0));
  if (from.kind !== "unique") return { ok: false as const, message: "Start: " + from.message };
  const to = resolveLocalSchedule(expiry, zone, now);
  if (to.kind !== "unique") return { ok: false as const, message: "Expiry: " + to.message };
  if (Date.parse(from.scheduledFor) >= Date.parse(to.scheduledFor))
    return { ok: false as const, message: "Expiry must follow the start time." };
  return { ok: true as const, startsAt: from.scheduledFor, expiresAt: to.scheduledFor };
}

export function buildBreakingPlacement(newsId: string, label: string, expectedVersion: number, interval: ReturnType<typeof resolveBreakingInterval>) {
  if (!interval.ok) return null;
  const parsed = setBreakingPlacementSchema.safeParse({ newsId, label, expectedVersion, startsAt: interval.startsAt, expiresAt: interval.expiresAt });
  return parsed.success ? parsed.data : null;
}

export function localBreakingTime(value: string, zone: string) {
  try { return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: zone }).format(new Date(value)); }
  catch { return value; }
}
