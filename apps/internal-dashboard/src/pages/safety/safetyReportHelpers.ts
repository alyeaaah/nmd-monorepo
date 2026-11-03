import type {
  SafetyMedicalListQuery,
  SafetyMedicalStatus,
  SafetyPatientGender,
  SafetyReportListQuery,
  SafetyReportStatus,
} from "@repo/shared-schema/v1";

export type SafetyStatusFilter = SafetyReportStatus | "all";
export type SafetyMedicalStatusFilter = SafetyMedicalStatus | "all";

export function safetyReportListQueryFromSearch(
  searchParams: URLSearchParams,
  type: SafetyReportListQuery["type"],
): SafetyReportListQuery {
  const page = Number(searchParams.get("page") ?? "1");
  const pageSize = Number(searchParams.get("pageSize") ?? "20");
  const status = searchParams.get("status") as SafetyReportStatus | null;
  const sortBy = searchParams.get("sortBy") as
    SafetyReportListQuery["sortBy"] | null;
  const sortOrder = searchParams.get("sortOrder") as
    SafetyReportListQuery["sortOrder"] | null;
  const q = searchParams.get("q")?.trim();

  return {
    type,
    page: Number.isFinite(page) && page > 0 ? page : 1,
    pageSize: Number.isFinite(pageSize) && pageSize > 0 ? pageSize : 20,
    sortBy: sortBy ?? "createdAt",
    sortOrder: sortOrder ?? "desc",
    ...(q ? { q } : {}),
    ...(status ? { status } : {}),
  };
}

export function updateSearchParams(
  current: URLSearchParams,
  updates: Record<string, string | undefined>,
) {
  const next = new URLSearchParams(current);
  for (const [key, value] of Object.entries(updates)) {
    if (value === undefined || value === "") next.delete(key);
    else next.set(key, value);
  }
  return next;
}

export function safetyMedicalListQueryFromSearch(
  searchParams: URLSearchParams,
): SafetyMedicalListQuery {
  const page = Number(searchParams.get("page") ?? "1");
  const pageSize = Number(searchParams.get("pageSize") ?? "20");
  const status = searchParams.get("status") as SafetyMedicalStatus | null;
  const sortBy = searchParams.get("sortBy") as
    SafetyMedicalListQuery["sortBy"] | null;
  const sortOrder = searchParams.get("sortOrder") as
    SafetyMedicalListQuery["sortOrder"] | null;
  const q = searchParams.get("q")?.trim();

  return {
    page: Number.isFinite(page) && page > 0 ? page : 1,
    pageSize: Number.isFinite(pageSize) && pageSize > 0 ? pageSize : 20,
    sortBy: sortBy ?? "createdAt",
    sortOrder: sortOrder ?? "desc",
    ...(q ? { q } : {}),
    ...(status ? { status } : {}),
  };
}

export function statusLabel(status: SafetyReportStatus) {
  if (status === "in-progress") return "In Progress";
  if (status === "closed") return "Closed";
  return "New";
}

export function statusColor(status: SafetyReportStatus) {
  if (status === "new") return "blue";
  if (status === "in-progress") return "gold";
  return "default";
}

export const patientGenderOptions: { value: SafetyPatientGender; label: string }[] = [
  { value: "female", label: "Female" },
  { value: "male", label: "Male" },
  { value: "other", label: "Other" },
];

export function patientGenderLabel(gender: SafetyPatientGender | null) {
  return patientGenderOptions.find((option) => option.value === gender)?.label ?? null;
}

export function medicalStatusLabel(status: SafetyMedicalStatus) {
  if (status === "awaiting-response") return "Awaiting Response";
  if (status === "responded") return "Responded";
  if (status === "closed") return "Closed";
  return "New";
}

export function medicalStatusColor(status: SafetyMedicalStatus) {
  if (status === "new") return "blue";
  if (status === "awaiting-response") return "gold";
  if (status === "closed") return "default";
  return "green";
}

export function reportCode(id: string) {
  return `#RPT-${id.padStart(4, "0")}`;
}

export function medicalReportCode(id: string) {
  return `#MIR-${id.padStart(4, "0")}`;
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

export function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

/** "Just now", "5m ago", "3h ago"; older comments show the full date. */
export function formatRelativeTime(value: string, now = Date.now()) {
  const seconds = Math.max(0, Math.round((now - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return formatDateTime(value);
}
