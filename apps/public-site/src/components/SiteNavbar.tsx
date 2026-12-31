"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { TopNavbar } from "@repo/ui";
import { IconLogo } from "@repo/ui/assets/icons";
import LayoutWrapper from "@/components/LayoutWrapper";
import { clientEnv } from "@/config/env";
import { dashboardUrlForReturnPath } from "@/app/auth/login/returnPath";
import { useViewer } from "@/hooks/useViewer";
import { startNavigationProgress } from "@/components/NavigationProgress";

export function SiteNavbar({ showProducts = false }: { showProducts?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const viewer = useViewer();

  return (
    <TopNavbar
      publicUrl={clientEnv.PUBLIC_URL}
      items={[
        { key: "/", href: "/", label: "Home" },
        { key: "/news", href: "/news", label: "News & Insights" },
        ...(showProducts ? [{ key: "/products", href: "/products", label: "Products" }] : []),
        { key: "/about", href: "/about", label: "About" },
        { key: "/about/editorial", href: "/about/editorial", label: "Editorial Standards" },
        { key: "/contact", href: "/contact", label: "Contact" },
        { key: "/auth/login", href: "/auth/login", label: "Staff sign in" },
      ]}
      logo={
        <a href="/" className="inline-flex w-auto items-center" aria-label="NMDC Feed home">
          <IconLogo className="!max-h-12 w-auto object-contain" height={"100%"} />
        </a>
      }
      activeKey={pathname ?? "/"}
      renderLink={(item, children) => {
        const href = item.url ?? item.href ?? item.key;
        const current = pathname === (item.href ?? item.key) ? "page" : undefined;
        // Catalog and home visits must request a new SSR visibility snapshot,
        // not a previously prefetched or visited client-router payload.
        return item.key === "/products" || item.key === "/" || pathname.startsWith("/products")
          ? <a href={href} aria-current={current}>{children}</a>
          : <Link href={href} aria-current={current}>{children}</Link>;
      }}
      onSignIn={() => {
        startNavigationProgress();
        router.push("/auth/login");
      }}
      onPortalClick={() => {
        // Always the /dashboard/ root, whether DASHBOARD_URL is an origin
        // (single-origin deploy, local dev) or already includes the path.
        if (viewer?.staffAccess) window.location.href = dashboardUrlForReturnPath(null, clientEnv.DASHBOARD_URL);
        else router.push("/auth/login");
      }}
      user={viewer ?? undefined}
      renderContentWrapper={(children) => (
        <LayoutWrapper className="flex min-h-16 items-center justify-between gap-6 py-0 max-lg:h-auto max-lg:flex-wrap max-lg:py-3.5">
          {children}
        </LayoutWrapper>
      )}
    />
  );
}
