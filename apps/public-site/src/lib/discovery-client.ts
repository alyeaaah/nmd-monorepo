"use client";
import { hasSessionHint } from "@repo/ui/auth";
import type { DiscoveryEvent } from "@repo/shared-schema/v1/discovery-metrics";
import { createDiscoveryTracker } from "./discovery-tracker";

/** There is NO production destination or consent mechanism approved yet.
 * Only an explicitly compiled local synthetic harness can receive events.
 * This adapter has no fetch, beacon, cookies, storage or automatic tracking. */
type SyntheticAdapter = {
  synthetic: true;
  consent: boolean;
  record: (event: DiscoveryEvent) => void;
};
declare global {
  interface Window {
    __NMDC_DISCOVERY_TEST__?: SyntheticAdapter;
  }
}
function localAdapter(): SyntheticAdapter | null {
  if (
    process.env.NEXT_PUBLIC_DISCOVERY_TEST_ADAPTER !== "true" ||
    typeof window === "undefined"
  )
    return null;
  if (!["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname))
    return null;
  const adapter = window.__NMDC_DISCOVERY_TEST__;
  if (
    adapter?.synthetic !== true ||
    adapter.consent !== true ||
    typeof adapter.record !== "function"
  )
    return null;
  // Conservatively exclude ALL signed-in readers, including staff; do not
  // probe accounts or inspect tokens to decide measurement eligibility.
  if (hasSessionHint()) return null;
  if (
    (navigator as Navigator & { globalPrivacyControl?: boolean })
      .globalPrivacyControl === true ||
    navigator.doNotTrack === "1"
  )
    return null;
  const query = new URLSearchParams(window.location.search);
  if (
    query.has("preview") ||
    query.has("token") ||
    window.location.pathname.startsWith("/dashboard") ||
    window.location.pathname.startsWith("/auth")
  )
    return null;
  return adapter;
}
export const discoveryTracker = createDiscoveryTracker({
  eligible: () => localAdapter() !== null,
  emit: (event) => {
    const adapter = localAdapter();
    if (!adapter) throw new Error("No test adapter");
    adapter.record(event);
  },
});
