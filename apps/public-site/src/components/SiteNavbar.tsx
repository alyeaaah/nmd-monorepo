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
        <Link href="/" className="inline-flex w-auto items-center" aria-label="NMDC Feed home">
          <IconLogo className="!max-h-12 w-auto object-contain" height={"100%"} />
        </Link>
      }
      activeKey={pathname ?? "/"}
      renderLink={(item, children) => <Link href={item.url ?? item.href ?? item.key} aria-current={pathname === (item.href ?? item.key) ? "page" : undefined}>{children}</Link>}
      onSignIn={() => {
        startNavigationProgress();
        router.push("/nmd-access");
      }}
      onPortalClick={() => {
        // Always the /dashboard/ root, whether DASHBOARD_URL is an origin
        // (single-origin deploy, local dev) or already includes the path.
        window.location.href = dashboardUrlForReturnPath(null, clientEnv.DASHBOARD_URL);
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
