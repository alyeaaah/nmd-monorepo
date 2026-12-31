"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { isRetiredNmdPermission } from "@repo/shared-schema/v1/permissions";
import { hasSessionHint } from "@repo/ui/auth";
import { clientEnv } from "@/config/env";

export type Viewer = { name: string; avatarUrl?: string; staffAccess: boolean };

// Minimal projection of authUserDtoSchema: importing the full DTO would pull
// the permission catalogue into every public page's bundle.
const meResponseSchema = z.object({
  data: z.object({ name: z.string(), avatarUrl: z.string().nullable(), permissions: z.array(z.string()).default([]) }),
});

/**
 * Navbar-only session probe. Anonymous visitors (no `dx_signed_in` hint) cost
 * zero API calls; signed-in visitors make one cookie-authenticated /me call.
 * Deliberately free of React Query/Zodios/axios so every public page stays light.
 * Resolves after mount, so server and first client render agree (no hydration
 * mismatch).
 */
export function useViewer(): Viewer | null {
  const [viewer, setViewer] = useState<Viewer | null>(null);

  useEffect(() => {
    if (!hasSessionHint()) return;
    const controller = new AbortController();
    fetch(new URL("/api/v1/auth/me", clientEnv.API_URL), {
      credentials: "include",
      signal: controller.signal,
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((json) => {
        const parsed = meResponseSchema.safeParse(json);
        if (parsed.success) {
          setViewer({
            name: parsed.data.data.name,
            avatarUrl: parsed.data.data.avatarUrl ?? undefined,
            staffAccess: parsed.data.data.permissions.some(code => !isRetiredNmdPermission(code)),
          });
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  return viewer;
}
