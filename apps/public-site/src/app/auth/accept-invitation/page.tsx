"use client";

import { Alert, Spin } from "antd";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AuthShell } from "../../(auth)/AuthShell";
import { getAuthErrorMessage } from "../../(auth)/authErrors";
import { SetPasswordForm } from "../../(auth)/SetPasswordForm";
import { Button } from "@/components/Button";
import { clientEnv } from "@/config/env";
import { AuthApiClient } from "@/hooks/auth";
import { axiosInstance } from "@/utils/axios";
import { dashboardUrlForReturnPath } from "../login/returnPath";

export default function AcceptInvitationPage() {
  return (
    <Suspense>
      <AcceptInvitationContent />
    </Suspense>
  );
}

/**
 * Staff onboarding: the invitation email links here. Same "Set New Password"
 * UI as password reset. Accepting sets the password, activates the staff
 * profile and signs the user in (HttpOnly session cookie set by the API),
 * then opens the dashboard.
 */
function AcceptInvitationContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Check the link before showing the form so an expired/used invitation is
  // reported up front instead of after the user has chosen a password.
  const tokenLooksValid = token.length >= 32 && token.length <= 256;
  const invitation = useQuery({
    queryKey: ["auth", "staff-invitation", token],
    queryFn: () => AuthApiClient.validateStaffInvitation({ token }),
    enabled: tokenLooksValid,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    select: (response) => response.data,
  });
  const email = invitation.data?.email ?? searchParams.get("email") ?? "";

  const accept = async (password?: string) => {
    setError(null);
    setPending(true);
    try {
      await axiosInstance.post("/api/v1/auth/staff-invitations/accept", {
        token,
        password,
      });
      window.location.replace(
        dashboardUrlForReturnPath(null, clientEnv.DASHBOARD_URL),
      );
    } catch (err) {
      setError(getAuthErrorMessage(err));
      setPending(false);
    }
  };

  if (tokenLooksValid && invitation.isLoading) {
    return (
      <AuthShell title="Set New Password" subtitle="Checking your invitation link...">
        <div className="flex justify-center py-10">
          <Spin />
        </div>
      </AuthShell>
    );
  }

  if (!tokenLooksValid || invitation.data?.valid === false) {
    return (
      <AuthShell
        title="Link Expired"
        subtitle="This invitation link can no longer be used."
      >
        <div className="grid gap-4">
          <Alert
            type="error"
            showIcon
            message="This invitation link is invalid or has expired."
            description="Invitation links can only be used once. If you already set your password, sign in. Otherwise, ask your administrator to resend the invitation."
          />
          <Button className="w-full" href="/auth/login" size="lg">
            Go to Sign In
          </Button>
        </div>
      </AuthShell>
    );
  }

  // Staff who already have a password (e.g. an existing account) keep it.
  if (invitation.data?.requiresPassword === false) {
    return (
      <AuthShell
        title="Accept Invitation"
        subtitle="You already have a password. Accept the invitation to open the NMDC Feed CMS application."
      >
        <div className="grid gap-4">
          {error ? <Alert type="error" showIcon message={error} /> : null}
          <Button
            className="w-full !h-11 !font-semibold"
            disabled={pending}
            onClick={() => accept()}
            size="lg"
          >
            {pending ? "Accepting..." : "Accept Invitation"}
          </Button>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Set New Password"
      subtitle="Please create a new password to log in to the NMDC Feed CMS application."
    >
      <SetPasswordForm
        email={email}
        submitLabel="Set Password"
        pendingLabel="Setting password..."
        pending={pending}
        error={error}
        notice={
          invitation.isError ? (
            <Alert
              type="warning"
              showIcon
              message="We couldn't check this link right now. You can still try to set your password."
            />
          ) : null
        }
        onSubmit={accept}
      />
    </AuthShell>
  );
}
