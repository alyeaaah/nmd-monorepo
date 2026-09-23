import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  forgotPasswordRequestSchema,
  loginRequestSchema,
  registerRequestSchema,
  type AuthUserDto,
  type ForgotPasswordRequest,
  type LoginRequest,
  type RegisterRequest
} from "@repo/shared-schema/v1/auth";
import { clearSessionToken, getSessionToken, setSessionToken } from "@repo/ui";
import { authClient } from "../lib/authClient";

export const authKeys = {
  me: ["auth", "me"] as const
};

function hasSessionToken() {
  return Boolean(getSessionToken());
}

export function useCurrentUser() {
  return useQuery({
    queryKey: authKeys.me,
    queryFn: async () => {
      const response = await authClient.me();
      return response.data;
    },
    enabled: hasSessionToken(),
    retry: false,
    staleTime: 1000 * 60 * 5
  });
}

export function useAuthSession() {
  const queryClient = useQueryClient();
  const currentUser = useCurrentUser();
  const tokenExists = hasSessionToken();

  const signOut = () => {
    clearSessionToken();
    queryClient.setQueryData<AuthUserDto | null>(authKeys.me, null);
    queryClient.removeQueries({ queryKey: authKeys.me });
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
    isLoading: tokenExists && currentUser.isLoading,
    signOut
  };
}

export function useLogin() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (values: LoginRequest) => {
      const payload = loginRequestSchema.parse(values);
      const response = await authClient.login(payload);
      return response.data;
    },
    onSuccess: (data) => {
      setSessionToken(data.token);
      queryClient.setQueryData(authKeys.me, data.user);
    }
  });
}

export function useRegister() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (values: RegisterRequest) => {
      const payload = registerRequestSchema.parse(values);
      const response = await authClient.register(payload);
      return response.data;
    },
    onSuccess: (data) => {
      setSessionToken(data.token);
      queryClient.setQueryData(authKeys.me, data.user);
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
