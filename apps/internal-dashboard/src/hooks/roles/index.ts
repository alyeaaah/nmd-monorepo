import { useMemo } from "react";
import type { Query, QueryClient, QueryKey } from "@tanstack/react-query";
import { ZodiosHooks } from "@zodios/react";
import { z } from "zod";
import type { RoleListQuery } from "@repo/shared-schema/v1/roles";
import { authKeys } from "../useAuth";
import { clearProtectedQueryCaches } from "../../lib/queryClient";
import { createAuthenticatedZodiosClient } from "../../lib/apiClient";
import { RolesApiEndpoints } from "./endpoints";

export const rolesKeys = {
  all: [{ api: "roles" }] as const,
  lists: () => RolesApiHooks.getKeyByAlias("listRoles"),
  list: (query: RoleListQuery) =>
    RolesApiHooks.getKeyByAlias("listRoles", { queries: query }),
  detail: (id: string) => RolesApiHooks.getKeyByAlias("getRole", { params: { id } }),
  permissions: () => RolesApiHooks.getKeyByAlias("listPermissions")
};

export const RolesApiClient = createAuthenticatedZodiosClient(RolesApiEndpoints);
export const RolesApiHooks = new ZodiosHooks("roles", RolesApiClient);

const roleIdSchema = z.string().uuid();

export type RoleFilters = Pick<RoleListQuery, "q" | "isActive">;

export function normalizeRoleListQuery(query: Partial<RoleListQuery> = {}): RoleListQuery {
  return {
    page: query.page ?? 1,
    pageSize: query.pageSize ?? 20,
    ...(query.q ? { q: query.q } : {}),
    ...(query.isActive === undefined ? {} : { isActive: query.isActive })
  };
}

export function useRoleList(query: Partial<RoleListQuery> = {}) {
  const normalizedQuery = useMemo(
    () => normalizeRoleListQuery(query),
    [query.isActive, query.page, query.pageSize, query.q]
  );

  return RolesApiHooks.useListRoles(
    { queries: normalizedQuery },
    {
      keepPreviousData: false
    }
  );
}

export function useRoleDetail(id: string | undefined) {
  const parsedId = roleIdSchema.safeParse(id);
  const roleId = parsedId.success ? parsedId.data : undefined;

  return RolesApiHooks.useGetRole(
    { params: { id: roleId ?? "00000000-0000-0000-0000-000000000000" } },
    {
      enabled: Boolean(roleId)
    }
  );
}

export function usePermissionCatalogue() {
  return RolesApiHooks.useListPermissions(undefined, {
    staleTime: 1000 * 60 * 10
  });
}

export function useCreateRole() {
  return RolesApiHooks.useCreateRole();
}

export function useUpdateRole(id: string) {
  return RolesApiHooks.useUpdateRole({ params: { id } });
}

export function useDeleteRole(id: string) {
  return RolesApiHooks.useDeleteRole({ params: { id } });
}

function isRoleQueryPath(queryKey: QueryKey, path: string) {
  const firstKey = queryKey[0];
  return Boolean(
    firstKey &&
      typeof firstKey === "object" &&
      "api" in firstKey &&
      firstKey.api === "roles" &&
      "path" in firstKey &&
      firstKey.path === path
  );
}

export function isRoleListQuery(query: Query) {
  return isRoleQueryPath(query.queryKey, "/api/v1/roles");
}

export async function refreshRoleLists(queryClient: QueryClient) {
  await queryClient.invalidateQueries({ predicate: isRoleListQuery });
}

export async function refreshAuthAfterRoleMutation(queryClient: QueryClient) {
  try {
    await queryClient.refetchQueries({ queryKey: authKeys.me, type: "active" });
  } catch (error) {
    queryClient.removeQueries({ queryKey: authKeys.me });
    clearProtectedQueryCaches();
    throw error;
  }
}

export async function refreshAfterRoleMutation(
  queryClient: QueryClient,
  options: { roleId?: string; removeDetail?: boolean } = {}
) {
  if (options.roleId) {
    if (options.removeDetail) {
      queryClient.removeQueries({ queryKey: rolesKeys.detail(options.roleId) });
    } else {
      await queryClient.invalidateQueries({ queryKey: rolesKeys.detail(options.roleId) });
    }
  }

  await Promise.all([refreshRoleLists(queryClient), refreshAuthAfterRoleMutation(queryClient)]);
}
