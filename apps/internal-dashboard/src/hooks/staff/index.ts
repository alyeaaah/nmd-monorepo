import { useMemo } from "react";
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";
import { ZodiosHooks } from "@zodios/react";
import type { StaffListQuery, StaffRoleOptionsQuery } from "@repo/shared-schema/v1/users";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { StaffApiEndpoints } from "./endpoints";

export const StaffApiClient = createAuthenticatedZodiosClient(StaffApiEndpoints);
export const StaffApiHooks = new ZodiosHooks("staff", StaffApiClient);

export const staffKeys = {
  all: [{ api: "staff" }] as const,
  lists: () => StaffApiHooks.getKeyByAlias("listStaff"),
  list: (query: StaffListQuery) =>
    StaffApiHooks.getKeyByAlias("listStaff", { queries: query }),
  detail: (id: string) => StaffApiHooks.getKeyByAlias("getStaff", { params: { id } }),
  roleOptions: (query: StaffRoleOptionsQuery) =>
    StaffApiHooks.getKeyByAlias("listStaffRoleOptions", { queries: query })
};

export function normalizeStaffListQuery(query: Partial<StaffListQuery> = {}): StaffListQuery {
  return {
    page: query.page ?? 1,
    pageSize: query.pageSize ?? 20,
    ...(query.q ? { q: query.q } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.role ? { role: query.role } : {})
  };
}

export function useStaffList(query: Partial<StaffListQuery> = {}) {
  const normalizedQuery = useMemo(
    () => normalizeStaffListQuery(query),
    [query.page, query.pageSize, query.q, query.role, query.status]
  );

  return StaffApiHooks.useListStaff(
    { queries: normalizedQuery },
    {
      keepPreviousData: false
    }
  );
}

export function useStaffRoleOptions(query: Partial<StaffRoleOptionsQuery> = {}) {
  const normalizedQuery = useMemo(
    () => ({
      pageSize: query.pageSize ?? 100,
      includeInactive: query.includeInactive ?? false,
      ...(query.q ? { q: query.q } : {})
    }),
    [query.includeInactive, query.pageSize, query.q]
  );

  return StaffApiHooks.useListStaffRoleOptions(
    { queries: normalizedQuery },
    {
      staleTime: 1000 * 60 * 5
    }
  );
}

export function useStaffDetail(id?: string) {
  return StaffApiHooks.useGetStaff(
    { params: { id: id ?? "00000000-0000-0000-0000-000000000000" } },
    { enabled: Boolean(id) }
  );
}

export function useCreateStaff() {
  return StaffApiHooks.useCreateStaff();
}

export function useUpdateStaff(id: string) {
  return StaffApiHooks.useUpdateStaff({ params: { id } });
}

export function useRemoveStaff(id: string) {
  return StaffApiHooks.useRemoveStaff({ params: { id } });
}

function isStaffQueryPath(queryKey: QueryKey, path: string) {
  const firstKey = queryKey[0];
  return Boolean(
    firstKey &&
      typeof firstKey === "object" &&
      "api" in firstKey &&
      firstKey.api === "staff" &&
      "path" in firstKey &&
      firstKey.path === path
  );
}

export function isStaffListQuery(query: Query) {
  return isStaffQueryPath(query.queryKey, "/api/v1/admin/staff");
}

export async function refreshStaffLists(queryClient: QueryClient) {
  await queryClient.invalidateQueries({ predicate: isStaffListQuery });
}

export async function refreshAfterStaffMutation(
  queryClient: QueryClient,
  options: { staffId?: string; removeDetail?: boolean } = {}
) {
  if (options.staffId) {
    if (options.removeDetail) {
      queryClient.removeQueries({ queryKey: staffKeys.detail(options.staffId) });
    } else {
      await queryClient.invalidateQueries({ queryKey: staffKeys.detail(options.staffId) });
    }
  }

  await refreshStaffLists(queryClient);
}
