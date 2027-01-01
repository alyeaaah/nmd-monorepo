import {
  discoveryEventSchema,
  type DiscoveryEvent,
  type DiscoveryReferralSource,
} from "@repo/shared-schema/v1/discovery-metrics";

const NAVIGATION_TTL_MS = 30_000;
const SEARCH_TTL_MS = 10 * 60_000;
const BASE = "https://discovery.invalid";

/** Only transient local equality checks use the search route's existing values.
 * Nothing (including a hash of a query) is sent to the adapter or persisted. */
function searchKey(href: string): string | null {
  try {
    if (!href.startsWith("/") || href.startsWith("//")) return null;
    const url = new URL(href, BASE);
    if (url.origin !== BASE || url.pathname !== "/news") return null;
    const q = url.searchParams.get("q");
    if (!q?.trim()) return null;
    const category = url.searchParams.get("categoryId") ?? "";
    return JSON.stringify([q, category]);
  } catch {
    return null;
  }
}
function articlePath(href: string): string | null {
  try {
    if (!href.startsWith("/") || href.startsWith("//")) return null;
    const url = new URL(href, BASE);
    if (
      url.origin !== BASE ||
      url.search ||
      url.hash ||
      !/^\/news\/[^/]+$/.test(url.pathname)
    )
      return null;
    return url.pathname;
  } catch {
    return null;
  }
}

type Sink = {
  eligible: () => boolean;
  emit: (event: DiscoveryEvent) => void;
  now?: () => number;
};
type ActiveSearch = {
  key: string;
  opened: boolean;
  empty: boolean;
  expires: number;
};

/** Document-scoped tracker, never a visitor/session identity. No storage or
 * networking, no global event history. Inactive adapters keep no route state. */
export function createDiscoveryTracker(sink: Sink) {
  const now = sink.now ?? Date.now;
  let pending: { key: string; expires: number } | null = null;
  let active: ActiveSearch | null = null;
  let referral: {
    path: string;
    source: DiscoveryReferralSource;
    search: ActiveSearch | null;
    expires: number;
  } | null = null;
  function clear() {
    pending = null;
    active = null;
    referral = null;
  }
  function eligible() {
    try {
      if (!sink.eligible()) {
        clear();
        return false;
      }
    } catch {
      clear();
      return false;
    }
    const time = now();
    if (pending && pending.expires < time) pending = null;
    if (active && active.expires < time) active = null;
    if (referral && referral.expires < time) referral = null;
    return true;
  }
  function emit(event: DiscoveryEvent) {
    if (!eligible()) return false;
    const parsed = discoveryEventSchema.safeParse(event);
    if (!parsed.success) return false;
    try {
      sink.emit(parsed.data);
      return true;
    } catch {
      return false;
    }
  }
  return {
    /** Called only by the actual input debounce after stale-navigation checks. */
    beginSearch(href: string) {
      if (!eligible()) return;
      active = null;
      referral = null;
      const key = searchKey(href);
      pending = key ? { key, expires: now() + NAVIGATION_TTL_MS } : null;
    },
    /** Called after server results commit; API outage is not an empty search. */
    completeSearch(href: string, total: number | null) {
      if (!eligible() || !pending) return;
      const key = searchKey(href);
      if (!key || key !== pending.key) return;
      pending = null;
      if (total === null || !Number.isSafeInteger(total) || total < 0) return;
      const empty = total === 0;
      if (!emit({ type: "search_completed" })) return;
      if (empty) emit({ type: "search_empty" });
      active = { key, empty, opened: false, expires: now() + SEARCH_TTL_MS };
    },
    /** Mark a normal same-tab link only; no event until a live article renders. */
    prepareArticle(
      href: string,
      source: DiscoveryReferralSource,
      sourceHref?: string,
    ) {
      if (!eligible()) return;
      const path = articlePath(href);
      if (!path) return;
      const context = source === "search" ? active : null;
      if (
        source === "search" &&
        (!context ||
          context.empty ||
          context.opened ||
          searchKey(sourceHref ?? "") !== context.key)
      )
        return;
      referral = {
        path,
        source,
        search: context,
        expires: now() + NAVIGATION_TTL_MS,
      };
      pending = null;
    },
    /** Called by an available, public article, not preview, 404 or prefetch. */
    arriveArticle(href: string) {
      if (!eligible() || !referral) return;
      const prepared = referral;
      referral = null;
      if (articlePath(href) !== prepared.path) return;
      if (prepared.source === "search") {
        if (!active || prepared.search !== active || active.opened) return;
        if (emit({ type: "article_open", source: "search" }))
          active.opened = true;
      } else emit({ type: "article_open", source: prepared.source });
    },
    clear,
  };
}
