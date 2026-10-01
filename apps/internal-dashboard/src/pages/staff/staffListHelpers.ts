import type { StaffListQuery, StaffUserDto } from "@repo/shared-schema/v1/users";

export type StaffStatusFilter = "all" | StaffUserDto["staffStatus"];

export function staffListQueryFromSearch(searchParams: URLSearchParams): Partial<StaffListQuery> {
  const page = Number(searchParams.get("page") ?? "1");
  const pageSize = Number(searchParams.get("pageSize") ?? "20");
  const q = searchParams.get("q")?.trim();
  const status = searchParams.get("status");
  const role = searchParams.get("role")?.trim();

  return {
    page: Number.isFinite(page) && page > 0 ? page : 1,
    pageSize: Number.isFinite(pageSize) && pageSize > 0 ? pageSize : 20,
    ...(q ? { q } : {}),
    ...(status === "Waiting" || status === "Active" || status === "Inactive"
      ? { status }
      : {}),
    ...(role ? { role } : {})
  };
}

export function updateSearchParams(
  searchParams: URLSearchParams,
  changes: Record<string, string | undefined>
): URLSearchParams {
  const next = new URLSearchParams(searchParams);
  Object.entries(changes).forEach(([key, value]) => {
    if (value === undefined || value === "") {
      next.delete(key);
    } else {
      next.set(key, value);
    }
  });
  return next;
}

export function statusColor(status: StaffUserDto["staffStatus"]) {
  if (status === "Active") return "success";
  if (status === "Waiting") return "processing";
  return "default";
}

export function formatScope(staff: StaffUserDto) {
  if (staff.scopeSummary.type === "all") return "All Space";
  return staff.scopeSummary.spaceScopeIds.length
    ? `${staff.scopeSummary.spaceScopeIds.length} selected`
    : "No spaces assigned";
}

export function formatMfa(staff: StaffUserDto) {
  if (!staff.mfa.required) return "Not required";
  return staff.mfa.enrolled ? "Enabled" : "Required";
}
