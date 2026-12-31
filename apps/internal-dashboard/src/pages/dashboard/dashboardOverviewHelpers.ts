export const dashboardRangeOptions = [
  { value: "7d", label: "Last 7 days", days: 7 },
  { value: "30d", label: "Last 30 days", days: 30 },
  { value: "90d", label: "Last 90 days", days: 90 },
  { value: "all", label: "All time", days: null },
] as const;

export type DashboardRange = (typeof dashboardRangeOptions)[number]["value"];

export const DEFAULT_DASHBOARD_RANGE: DashboardRange = "30d";

export function isDashboardRange(value: string | null): value is DashboardRange {
  return dashboardRangeOptions.some((option) => option.value === value);
}

/**
 * Start of the selected range as an ISO timestamp (local midnight, so the
 * value is stable for the whole day and works as a query key), or undefined
 * for "All time".
 */
export function dashboardRangeStart(range: DashboardRange, now = new Date()) {
  const days = dashboardRangeOptions.find((option) => option.value === range)?.days;
  if (!days) return undefined;
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));
  return start.toISOString();
}

import type { NewsListQuery } from "@repo/shared-schema/v1";
import type { PermissionCode } from "@repo/shared-schema/v1/permissions";

type QueueFilters = Pick<NewsListQuery, "publicationStatus" | "reviewState" | "sortBy">;
export type NewsroomQueue = {
  key: "drafts" | "review" | "published";
  title: string;
  filters: QueueFilters;
  permission: PermissionCode;
};

const queues: readonly NewsroomQueue[] = [
  { key: "drafts", title: "Drafts", filters: { publicationStatus: "DRAFT", sortBy: "createdAt" }, permission: "news.view" },
  { key: "review", title: "Awaiting review", filters: { reviewState: "SUBMITTED", sortBy: "updatedAt" }, permission: "news.publish" },
  { key: "published", title: "Recent publications", filters: { publicationStatus: "PUBLISHED", sortBy: "publishedAt" }, permission: "news.view" },
];

export function newsroomQueues(can: (permission: PermissionCode) => boolean) {
  return can("news.view") ? queues.filter((queue) => can(queue.permission)) : [];
}

export function queuePreviewQuery(queue: NewsroomQueue, createdFrom?: string): NewsListQuery {
  return { ...queue.filters, page: 1, pageSize: 3, sortOrder: "desc", ...(createdFrom ? { createdFrom } : {}) };
}

export function queueListPath(queue: NewsroomQueue, createdFrom?: string) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(queue.filters)) if (value) params.set(key, value);
  if (createdFrom) params.set("createdFrom", createdFrom);
  return `/news?${params}`;
}
