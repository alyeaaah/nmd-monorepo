"use client";

import { Alert, Spin } from "antd";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";
import { Button } from "@/components/Button";
import { AuthShell } from "../../(auth)/AuthShell";
import { getAuthErrorMessage } from "../../(auth)/authErrors";
import { AuthApiHooks } from "@/hooks/auth";

export default function VerifyEmailPage() {
  return (
    <Suspense>
      <VerifyEmailContent />
    </Suspense>
  );
}

function VerifyEmailContent() {
  const token = useSearchParams().get("token") ?? "";
  const verificationStarted = useRef(false);
  const verifyEmail = AuthApiHooks.useVerifyEmail();

  useEffect(() => {
    if (!token || verificationStarted.current) return;
    verificationStarted.current = true;
    void verifyEmail.mutateAsync({ token }).catch(() => undefined);
  }, [token, verifyEmail]);

  return (
    <AuthShell title="Verify email" subtitle="Confirming your Dexa Nigeria account.">
      {!token ? <Alert type="error" showIcon message="This verification link is invalid." /> : null}
      {token && verifyEmail.isPending ? <Spin size="large" /> : null}
      {verifyEmail.isError ? (
        <Alert type="error" showIcon message={getAuthErrorMessage(verifyEmail.error)} />
      ) : null}
      {verifyEmail.isSuccess ? (
        <Alert type="success" showIcon message={verifyEmail.data.data.message} />
      ) : null}
      <Button className="w-full" href="/auth/login" size="lg">
        Continue to sign in
      </Button>
    </AuthShell>
  );
}
