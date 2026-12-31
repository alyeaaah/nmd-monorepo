"use client";
import Link from "next/link";
import { useEffect, type ReactNode } from "react";
import type { DiscoveryReferralSource } from "@repo/shared-schema/v1/discovery-metrics";
import { discoveryTracker } from "@/lib/discovery-client";

/** Use normal Next link semantics, preserving keyboard, modifier and new-tab
 * navigation. Only ordinary same-tab activation prepares a local referral. */
export function DiscoveryArticleLink({
  href,
  className,
  source,
  children,
  "aria-label": ariaLabel,
}: {
  href: string;
  className?: string;
  source: DiscoveryReferralSource;
  children: ReactNode;
  "aria-label"?: string;
}) {
  return (
    <Link
      href={href}
      className={className}
      aria-label={ariaLabel}
      prefetch={false}
      onClick={(event) => {
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        discoveryTracker.prepareArticle(
          href,
          source,
          window.location.pathname + window.location.search,
        );
      }}
    >
      {children}
    </Link>
  );
}

/** Only mounted by the successfully rendered public article. */
export function DiscoveryArticleArrival({ href }: { href: string }) {
  useEffect(() => {
    discoveryTracker.arriveArticle(href);
  }, [href]);
  return null;
}
