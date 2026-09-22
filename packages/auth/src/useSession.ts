import { useEffect, useState, useCallback } from "react";
import { getSessionToken, clearSessionToken } from "./cookies";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
}

export type SessionStatus = "loading" | "authenticated" | "unauthenticated";

export interface UseSessionOptions {
  /**
   * Each app injects its own "who am I" fetcher (hits public-site's or
   * internal-dashboard's own API/backend). This keeps @repo/auth free of
   * any app-specific endpoint knowledge, per the packages/* boundary rule —
   * actual data fetching stays owned by apps/*.
   */
  fetchCurrentUser: (token: string) => Promise<SessionUser | null>;
}

export interface UseSessionResult {
  user: SessionUser | null;
  status: SessionStatus;
  signOut: () => void;
  refresh: () => Promise<void>;
}

/**
 * Shared client-side session hook.
 * Reads the session token (via @repo/auth cookie helpers) and delegates
 * the actual "fetch user" network call to the consuming app.
 */
export function useSession({ fetchCurrentUser }: UseSessionOptions): UseSessionResult {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [status, setStatus] = useState<SessionStatus>("loading");

  const refresh = useCallback(async () => {
    const token = getSessionToken();
    if (!token) {
      setUser(null);
      setStatus("unauthenticated");
      return;
    }
    try {
      const currentUser = await fetchCurrentUser(token);
      setUser(currentUser);
      setStatus(currentUser ? "authenticated" : "unauthenticated");
    } catch {
      setUser(null);
      setStatus("unauthenticated");
    }
  }, [fetchCurrentUser]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const signOut = useCallback(() => {
    clearSessionToken();
    setUser(null);
    setStatus("unauthenticated");
  }, []);

  return { user, status, signOut, refresh };
}
