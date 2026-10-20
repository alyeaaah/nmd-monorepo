"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { IconLogo, TopNavbar } from "@repo/ui";
import LayoutWrapper from "@/components/LayoutWrapper";
import { clientEnv } from "@/config/env";
import { useAuthSession } from "@/hooks/auth";
import { startNavigationProgress } from "@/components/NavigationProgress";

export function SiteNavbar() {
  const router = useRouter();
  const pathname = usePathname();
  const { user, status } = useAuthSession();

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
      user={
        status === "authenticated" && user
          ? { name: user.name, avatarUrl: user.avatarUrl ?? undefined }
          : undefined
      }
      renderContentWrapper={(children) => (
        <LayoutWrapper className="flex min-h-16 items-center justify-between gap-6 py-0 max-lg:h-auto max-lg:flex-wrap max-lg:py-3.5">
          {children}
        </LayoutWrapper>
      )}
    />
  );
}
