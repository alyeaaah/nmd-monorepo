import type {
  HcpRequestListQuery,
  HcpRequestStatus,
} from "@repo/shared-schema";

export function nmdRequestQueryFromSearch(
  searchParams: URLSearchParams,
): HcpRequestListQuery {
  const page = Number(searchParams.get("page"));
  const status = searchParams.get("status");
  const q = searchParams.get("q")?.trim();

  return {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    pageSize: 20,
    ...(q ? { q } : {}),
    ...(status === "pending" || status === "verified" || status === "rejected"
      ? { status }
      : {}),
  };
}

export function updateHcpRequestSearch(
  searchParams: URLSearchParams,
  changes: Record<string, string | undefined>,
) {
  const next = new URLSearchParams(searchParams);
  Object.entries(changes).forEach(([key, value]) => {
    if (value) next.set(key, value);
    else next.delete(key);
  });
  return next;
}

export function nmdRequestStatusLabel(status: HcpRequestStatus) {
  if (status === "verified") return "Approved";
  if (status === "rejected") return "Rejected";
  return "Pending";
}

export function nmdRequestStatusColor(status: HcpRequestStatus) {
  if (status === "verified") return "green";
  if (status === "rejected") return "red";
  return "gold";
}

export function formatHcpRequestDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}
