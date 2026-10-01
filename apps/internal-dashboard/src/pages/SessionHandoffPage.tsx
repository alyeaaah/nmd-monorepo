import { useEffect, useState } from "react";
import { Alert, Spin } from "antd";
import { useNavigate, useSearchParams } from "react-router-dom";
import { decryptSessionHandoff, removeCookie, setCookie, setSessionToken } from "@repo/ui";
import { env } from "../config/env";
import { authKeys } from "../hooks/useAuth";
import { queryClient } from "../lib/queryClient";
import { publicLoginUrl } from "../lib/authRedirect";

function localDashboardPath(next?: string) {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\") || /%5c/i.test(next)) {
    return "/";
  }

  try {
    const parsed = new URL(next, "http://local.dashboard");
    if (parsed.origin !== "http://local.dashboard") return "/";
    if (parsed.pathname === "/dashboard") return `/${parsed.search}${parsed.hash}`;
    if (!parsed.pathname.startsWith("/dashboard/")) return "/";

    const path = parsed.pathname.slice("/dashboard".length) || "/";
    return `${path}${parsed.search}${parsed.hash}`;
  } catch {
    return "/";
  }
}

export function SessionHandoffPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const encryptedSession = searchParams.get("session");
    if (!encryptedSession) {
      window.location.replace(publicLoginUrl());
      return;
    }

    const session = encryptedSession;
    let cancelled = false;

    async function saveSession() {
      try {
        const payload = await decryptSessionHandoff(session, env.SESSION_HANDOFF_SECRET);
        if (cancelled) return;

        setSessionToken(payload.token);
        if (payload.user) {
          setCookie("auth_user", JSON.stringify(payload.user));
          queryClient.setQueryData(authKeys.me, payload.user);
        } else {
          removeCookie("auth_user");
        }

        navigate(localDashboardPath(payload.next), { replace: true });
      } catch (handoffError) {
        console.error("Session handoff failed:", handoffError);
        if (!cancelled) setError("Your sign-in session could not be transferred. Please sign in again.");
      }
    }

    void saveSession();

    return () => {
      cancelled = true;
    };
  }, [navigate, searchParams]);

  if (error) {
    return (
      <div className="route-loader">
        <Alert type="error" showIcon message={error} />
      </div>
    );
  }

  return (
    <div className="route-loader">
      <Spin size="large" />
    </div>
  );
}
