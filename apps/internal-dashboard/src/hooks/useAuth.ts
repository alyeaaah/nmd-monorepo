import { useCallback, useEffect, useMemo, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  forgotPasswordRequestSchema,
  loginRequestSchema,
  registerRequestSchema,
  type ForgotPasswordRequest,
  type LoginRequest,
  type RegisterRequest
} from "@repo/shared-schema/v1/auth";
import type { PermissionCode } from "@repo/shared-schema/v1/permissions";
import { clearSessionHint, hasSessionHint } from "@repo/ui/auth";
import { authClient } from "../lib/authClient";
import { clearProtectedQueryCaches } from "../lib/queryClient";

export const authKeys = {
  me: ["auth", "me"] as const
};

function withPermissionDefaults<TUser extends { permissions?: PermissionCode[] }>(user: TUser) {
  return {
    ...user,
    permissions: user.permissions ?? []
  };
}


export function useCurrentUser() {
  return useQuery({
    queryKey: authKeys.me,
    queryFn: async () => {
      const response = await authClient.me();
      return withPermissionDefaults(response.data);
    },
    enabled: hasSessionHint(),
    retry: false,
    refetchOnWindowFocus: "always",
    staleTime: 0
  });
}

export function useAuthSession() {
  const queryClient = useQueryClient();
  const currentUser = useCurrentUser();
  const tokenExists = hasSessionHint();
  const permissions = useMemo(
    () => currentUser.data?.permissions ?? [],
    [currentUser.data?.permissions]
  );
  const previousPermissionsKey = useRef<string | null>(null);

  useEffect(() => {
    if (!currentUser.data) return;

    const nextPermissionsKey = [...permissions].sort().join("|");
    if (
      previousPermissionsKey.current !== null &&
      previousPermissionsKey.current !== nextPermissionsKey
    ) {
      clearProtectedQueryCaches();
    }
    previousPermissionsKey.current = nextPermissionsKey;
  }, [currentUser.data, permissions]);

  const can = useCallback(
    (permission: PermissionCode) => permissions.includes(permission),
    [permissions]
  );

  const pendingVerificationPermissions = useMemo(
    () => currentUser.data?.pendingVerificationPermissions ?? [],
    [currentUser.data?.pendingVerificationPermissions]
  );
  /** True when the role grants it but NMD professional access is not yet approved. */
  const awaitsVerification = useCallback(
    (permission: PermissionCode) => pendingVerificationPermissions.includes(permission),
    [pendingVerificationPermissions]
  );

  const canAny = useCallback(
    (...requiredPermissions: PermissionCode[]) =>
      requiredPermissions.some((permission) => permissions.includes(permission)),
    [permissions]
  );

  const signOut = async () => {
    try {
      await authClient.logout(undefined);
    } finally {
      clearSessionHint();
      queryClient.clear();
    }
  };

  const refreshSession = () => {
    void queryClient.invalidateQueries({ queryKey: authKeys.me });
  };

  return {
    user: currentUser.data ?? null,
    isAdministrator: currentUser.data?.roles.some(role => role === "admin" || role === "superadmin") ?? false,
    permissions,
    can,
    canAny,
    awaitsVerification,
    nmdVerificationStatus: currentUser.data?.nmdVerificationStatus ?? null,
    status: tokenExists
      ? currentUser.isError
        ? "error"
        : currentUser.isLoading
        ? "loading"
        : currentUser.data
          ? "authenticated"
          : "unauthenticated"
      : "unauthenticated",
    isLoading: tokenExists && currentUser.isLoading,
    isFetching: tokenExists && currentUser.isFetching,
    isError: currentUser.isError,
    error: currentUser.error,
    refreshSession,
    signOut
  };
}

export function useLogin() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (values: LoginRequest) => {
      const payload = loginRequestSchema.parse(values);
      const response = await authClient.login(payload);
      return {
        ...response.data,
        user: withPermissionDefaults(response.data.user)
      };
    },
    onSuccess: (data) => {
      clearProtectedQueryCaches();
      queryClient.setQueryData(authKeys.me, data.user);
    }
  });
}

export function useRegister() {
  return useMutation({
    mutationFn: async (values: RegisterRequest) => {
      const payload = registerRequestSchema.parse(values);
      const response = await authClient.register(payload);
      return response.data;
    }
  });
}

export function useForgotPassword() {
  return useMutation({
    mutationFn: async (values: ForgotPasswordRequest) => {
      const payload = forgotPasswordRequestSchema.parse(values);
      const response = await authClient.forgotPassword(payload);
      return response.data;
    }
  });
}
