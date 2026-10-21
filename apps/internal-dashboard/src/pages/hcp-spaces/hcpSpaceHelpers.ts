import type { HcpSpaceListQuery } from "@repo/shared-schema";

export function hcpSpaceListQueryFromSearch(
  params: URLSearchParams,
): HcpSpaceListQuery {
  const page = Number(params.get("page"));
  const accessType = params.get("accessType");
  const joinStatus = params.get("joinStatus");
  return {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: 9,
    ...(params.get("q")?.trim() ? { q: params.get("q")!.trim() } : {}),
    ...(accessType === "open" ||
    accessType === "request-to-join" ||
    accessType === "invitation-only"
      ? { accessType }
      : {}),
    ...(joinStatus === "not-joined" ||
    joinStatus === "invited" ||
    joinStatus === "pending" ||
    joinStatus === "active" ||
    joinStatus === "rejected"
      ? { joinStatus }
      : {}),
  };
}

export function updateHcpSpaceSearch(
  params: URLSearchParams,
  updates: Record<string, string | undefined>,
) {
  const next = new URLSearchParams(params);
  Object.entries(updates).forEach(([key, value]) => {
    if (value) next.set(key, value);
    else next.delete(key);
  });
  return next;
}

export function hcpSpaceReturnPath(value: string | null) {
  return value && /^\/hcp\/spaces(?:\?[^#]*)?$/.test(value)
    ? value
    : "/hcp/spaces";
}
