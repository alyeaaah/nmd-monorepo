import type { SpaceAccessType, SpaceListQuery } from "@repo/shared-schema";

export function spaceAccessLabel(value: SpaceAccessType) {
  if (value === "request-to-join") return "Request to join";
  if (value === "invitation-only") return "Invitation only";
  return "Open";
}

export function slugifySpaceName(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 180);
}

export function spaceQueryFromSearch(params: URLSearchParams): SpaceListQuery {
  const page = Number(params.get("page"));
  const pageSize = Number(params.get("pageSize"));
  const accessType = params.get("accessType");
  const status = params.get("status");
  const q = params.get("q")?.trim();
  return {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: Number.isInteger(pageSize) && pageSize > 0 ? pageSize : 20,
    ...(q ? { q } : {}),
    ...(accessType === "open" ||
    accessType === "request-to-join" ||
    accessType === "invitation-only"
      ? { accessType }
      : {}),
    ...(status === "active" || status === "inactive" ? { status } : {}),
  };
}

export function updateSpaceSearch(
  current: URLSearchParams,
  changes: Record<string, string | undefined>,
) {
  const next = new URLSearchParams(current);
  Object.entries(changes).forEach(([key, value]) => {
    if (value) next.set(key, value);
    else next.delete(key);
  });
  return next;
}
