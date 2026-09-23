"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Zodios } from "@zodios/core";
import { ZodiosHooks } from "@zodios/react";
import type {
  AuthUserDto,
  ForgotPasswordRequest,
  LoginRequest,
  RegisterRequest
} from "@repo/shared-schema/v1/auth";
import { clearSessionToken, getSessionToken, setSessionToken } from "@repo/ui";
import { axiosInstance } from "@/utils/axios";
import { AuthApiEndpoints } from "./endpoints";

export const authKeys = {
  me: ["auth", "me"] as const
};

function hasSessionToken() {
  return Boolean(getSessionToken());
}

export const AuthApiClient = new Zodios(AuthApiEndpoints, {
  validate: true,
  axiosInstance
});

export const AuthApiHooks = new ZodiosHooks("auth", AuthApiClient);

export function useCurrentUser() {
  return AuthApiHooks.useMe(undefined, {
    enabled: hasSessionToken(),
    retry: false,
    staleTime: 1000 * 60 * 5,
    select: (response) => response.data
  });
}

export function useAuthSession() {
  const queryClient = useQueryClient();
  const currentUser = useCurrentUser();
  const tokenExists = hasSessionToken();

  const signOut = () => {
    clearSessionToken();
    queryClient.setQueryData(AuthApiHooks.getKeyByAlias("me"), null);
    queryClient.removeQueries({ queryKey: AuthApiHooks.getKeyByAlias("me") });
  };

  return {
    user: currentUser.data ?? null,
    status: tokenExists
      ? currentUser.isLoading
        ? "loading"
        : currentUser.data
          ? "authenticated"
          : "unauthenticated"
      : "unauthenticated",
    signOut
  };
}

