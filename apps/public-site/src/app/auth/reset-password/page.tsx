"use client";

import { Alert, Spin } from "antd";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AuthShell } from "../../(auth)/AuthShell";
import { getAuthErrorMessage } from "../../(auth)/authErrors";
import { SetPasswordForm } from "../../(auth)/SetPasswordForm";
import { useQuery } from "@tanstack/react-query";
import { AuthApiClient, AuthApiHooks } from "@/hooks/auth";
import { Button } from "@/components/Button";

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetPasswordContent />
    </Suspense>
  );
}

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const email = searchParams.get("email") ?? "";
  const resetPassword = AuthApiHooks.useResetPassword();
  // Check the link before showing the form so an expired/used token is
  // reported up front instead of after the user has chosen a new password.
  const tokenLooksValid = token.length >= 32 && token.length <= 256;
  const tokenCheck = useQuery({
    queryKey: ["auth", "reset-token", token],
    queryFn: () => AuthApiClient.validateResetToken({ token }),
    enabled: tokenLooksValid,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    select: (response) => response.data.valid,
  });
  const linkInvalid = !tokenLooksValid || tokenCheck.data === false;
  const onSubmit = async (password: string) => {
    // A failure is shown from resetPassword.error; don't rethrow it.
    await resetPassword.mutateAsync({ token, password }).catch(() => undefined);
  };

  if (tokenLooksValid && tokenCheck.isLoading) {
    return (
      <AuthShell title="Set New Password" subtitle="Checking your reset link...">
        <div className="flex justify-center py-10">
          <Spin />
        </div>
      </AuthShell>
    );
  }

  if (linkInvalid) {
    return (
      <AuthShell title="Link Expired" subtitle="This password reset link can no longer be used.">
        <div className="grid gap-4">
          <Alert
            type="error"
            showIcon
            message="This password reset link is invalid or has expired."
            description="Reset links can only be used once and expire after a short time. Request a new one to continue."
          />
          <Button className="w-full" href="/auth/forgot-password" size="lg">
            Request a New Link
          </Button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Set New Password"
      subtitle="Please create a new password to log in to your account."
    >
      {resetPassword.isSuccess ? (
        <div className="grid gap-4">
          <Alert type="success" showIcon message={resetPassword.data.data.message} />
          <Button className="w-full" href="/auth/login" size="lg">
            Continue to Sign In
          </Button>
        </div>
      ) : (
        <SetPasswordForm
          email={email}
          submitLabel="Reset Password"
          pendingLabel="Resetting..."
          pending={resetPassword.isPending}
          error={
            resetPassword.isError ? getAuthErrorMessage(resetPassword.error) : null
          }
          notice={
            tokenCheck.isError ? (
              <Alert
                type="warning"
                showIcon
                message="We couldn't check this link right now. You can still try to reset your password."
              />
            ) : null
          }
          onSubmit={onSubmit}
        />
      )}
    </AuthShell>
  );
}
