"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { TopNavbar } from "@repo/ui";
import { IconLogo } from "@repo/ui/assets/icons";
import LayoutWrapper from "@/components/LayoutWrapper";
import { clientEnv } from "@/config/env";
import { useViewer } from "@/hooks/useViewer";
import { startNavigationProgress } from "@/components/NavigationProgress";

export function SiteNavbar() {
  const router = useRouter();
  const pathname = usePathname();
  const viewer = useViewer();

  return (
    <TopNavbar
      publicUrl={clientEnv.PUBLIC_URL}
      logo={
        <Link href="/" style={{ display: "inline-flex", alignItems: "center" }} className="flex w-auto" aria-label="Dexa Nigeria home">
          <IconLogo className="!max-h-12 w-auto object-contain" height={"100%"} />
        </Link>
      }
      activeKey={pathname ?? "/"}
      renderLink={(item, children) => <Link href={item.url ?? item.href ?? item.key}>{children}</Link>}
      onSignIn={() => {
        startNavigationProgress();
        router.push("/hcp-access");
      }}
      onPortalClick={() => {
        window.location.href = clientEnv.DASHBOARD_URL;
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
