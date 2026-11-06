import { useMemo } from "react";
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";
import { ZodiosHooks } from "@zodios/react";
import type {
  SafetyMedicalListQuery,
  SafetyReportListQuery,
} from "@repo/shared-schema/v1";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { SafetyReportsApiEndpoints } from "./endpoints";

export const SafetyReportsApiClient = createAuthenticatedZodiosClient(
  SafetyReportsApiEndpoints,
);
export const SafetyReportsApiHooks = new ZodiosHooks(
  "safety-reports",
  SafetyReportsApiClient,
);

export const safetyReportKeys = {
  lists: () => SafetyReportsApiHooks.getKeyByAlias("listSafetyReports"),
  list: (query: SafetyReportListQuery) =>
    SafetyReportsApiHooks.getKeyByAlias("listSafetyReports", {
      queries: query,
    }),
  detail: (id: string) =>
    SafetyReportsApiHooks.getKeyByAlias("getSafetyReport", { params: { id } }),
  medicalLists: () => SafetyReportsApiHooks.getKeyByAlias("listSafetyMedical"),
  medicalList: (query: SafetyMedicalListQuery) =>
    SafetyReportsApiHooks.getKeyByAlias("listSafetyMedical", {
      queries: query,
    }),
  medicalDetail: (id: string) =>
    SafetyReportsApiHooks.getKeyByAlias("getSafetyMedical", {
      params: { id },
    }),
};

export function normalizeSafetyReportListQuery(
  query: Partial<SafetyReportListQuery> & Pick<SafetyReportListQuery, "type">,
): SafetyReportListQuery {
  return {
    type: query.type,
    page: query.page ?? 1,
    pageSize: query.pageSize ?? 20,
    sortBy: query.sortBy ?? "createdAt",
    sortOrder: query.sortOrder ?? "desc",
    ...(query.q ? { q: query.q } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.createdFrom ? { createdFrom: query.createdFrom } : {}),
  };
}

export function useSafetyReportList(
  query: Partial<SafetyReportListQuery> & Pick<SafetyReportListQuery, "type">,
) {
  const normalizedQuery = useMemo(
    () => normalizeSafetyReportListQuery(query),
    [
      query.page,
      query.pageSize,
      query.q,
      query.sortBy,
      query.sortOrder,
      query.status,
      query.createdFrom,
      query.type,
    ],
  );

  return SafetyReportsApiHooks.useListSafetyReports(
    { queries: normalizedQuery },
    { keepPreviousData: false },
  );
}

/** New (unhandled) reports of one type, for the side menu badge. */
export function useNewSafetyReportCount(
  type: SafetyReportListQuery["type"],
  enabled = true,
) {
  const query = SafetyReportsApiHooks.useListSafetyReports(
    {
      queries: normalizeSafetyReportListQuery({ type, status: "new", pageSize: 1 }),
    },
    {
      enabled,
      refetchOnWindowFocus: true,
      refetchInterval: 60_000,
      staleTime: 30_000,
    },
  );
  return enabled ? (query.data?.meta.total ?? 0) : 0;
}

export function normalizeSafetyMedicalListQuery(
  query: Partial<SafetyMedicalListQuery> = {},
): SafetyMedicalListQuery {
  return {
    page: query.page ?? 1,
    pageSize: query.pageSize ?? 20,
    sortBy: query.sortBy ?? "createdAt",
    sortOrder: query.sortOrder ?? "desc",
    ...(query.q ? { q: query.q } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.createdFrom ? { createdFrom: query.createdFrom } : {}),
  };
}

/** New (unhandled) medical information requests, for the side menu badge. */
export function useNewSafetyMedicalCount(enabled = true) {
  const query = SafetyReportsApiHooks.useListSafetyMedical(
    {
      queries: normalizeSafetyMedicalListQuery({ status: "new", pageSize: 1 }),
    },
    {
      enabled,
      refetchOnWindowFocus: true,
      refetchInterval: 60_000,
      staleTime: 30_000,
    },
  );
  return enabled ? (query.data?.meta.total ?? 0) : 0;
}

export function useSafetyMedicalList(
  query: Partial<SafetyMedicalListQuery> = {},
) {
  const normalizedQuery = useMemo(
    () => normalizeSafetyMedicalListQuery(query),
    [
      query.page,
      query.pageSize,
      query.q,
      query.sortBy,
      query.sortOrder,
      query.status,
      query.createdFrom,
    ],
  );

  return SafetyReportsApiHooks.useListSafetyMedical(
    { queries: normalizedQuery },
    { keepPreviousData: false },
  );
}

export function useSafetyMedicalDetail(id?: string) {
  return SafetyReportsApiHooks.useGetSafetyMedical(
    { params: { id: id ?? "0" } },
    { enabled: Boolean(id) },
  );
}

export function useSendSafetyMedicalResponse(id: string) {
  return SafetyReportsApiHooks.useSendSafetyMedicalResponse({
    params: { id },
  });
}

export function useCloseSafetyMedical(id: string) {
  return SafetyReportsApiHooks.useCloseSafetyMedical({ params: { id } });
}

export function useSafetyReportDetail(id?: string) {
  return SafetyReportsApiHooks.useGetSafetyReport(
    { params: { id: id ?? "0" } },
    { enabled: Boolean(id) },
  );
}

export function useUpdateSafetyReport(id: string) {
  return SafetyReportsApiHooks.useUpdateSafetyReport({ params: { id } });
}

export function useChangeSafetyReportStatus(id: string) {
  return SafetyReportsApiHooks.useChangeSafetyReportStatus({ params: { id } });
}

/** Adds a comment under one status-history entry; returns the updated report. */
export async function createSafetyReportLogComment(
  id: string,
  logId: string,
  body: string,
) {
  return SafetyReportsApiClient.createSafetyReportLogComment(
    { body },
    { params: { id, logId } },
  );
}

/** Short-lived (5 min) download link for a privately stored attachment. */
export async function createSafetyAttachmentDownload(
  id: string,
  attachmentId: string,
) {
  const response = await SafetyReportsApiClient.createSafetyAttachmentDownload(
    undefined,
    {
      params: { id, attachmentId },
    },
  );
  return response.data;
}

function isSafetyReportQueryPath(queryKey: QueryKey, path: string) {
  const firstKey = queryKey[0];
  return Boolean(
    firstKey &&
    typeof firstKey === "object" &&
    "api" in firstKey &&
    firstKey.api === "safety-reports" &&
    "path" in firstKey &&
    firstKey.path === path,
  );
}

export function isSafetyReportListQuery(query: Query) {
  return isSafetyReportQueryPath(
    query.queryKey,
    "/api/v1/admin/safety/reports",
  );
}

export function isSafetyMedicalListQuery(query: Query) {
  return isSafetyReportQueryPath(
    query.queryKey,
    "/api/v1/admin/safety/medical-information",
  );
}

export async function refreshSafetyReportLists(queryClient: QueryClient) {
  await queryClient.invalidateQueries({ predicate: isSafetyReportListQuery });
}

export async function refreshSafetyMedicalLists(queryClient: QueryClient) {
  await queryClient.invalidateQueries({ predicate: isSafetyMedicalListQuery });
}

export async function refreshAfterSafetyReportMutation(
  queryClient: QueryClient,
  reportId?: string,
) {
  if (reportId) {
    await queryClient.invalidateQueries({
      queryKey: safetyReportKeys.detail(reportId),
    });
  }

  await refreshSafetyReportLists(queryClient);
}

/** Short-lived (5 min) link for a private file an HCP attached to a reply. */
export async function createSafetyMedicalAttachmentDownload(
  id: string,
  attachmentId: string,
) {
  const response =
    await SafetyReportsApiClient.createSafetyMedicalAttachmentDownload(
      undefined,
      {
        params: { id, attachmentId },
      },
    );
  return response.data;
}
