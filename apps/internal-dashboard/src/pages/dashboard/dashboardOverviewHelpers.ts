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

/** Newest first across several lists, e.g. side effects + quality issues. */
export function newestFirst<T extends { createdAt: string }>(
  lists: T[][],
  limit: number,
) {
  return lists
    .flat()
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, limit);
}
