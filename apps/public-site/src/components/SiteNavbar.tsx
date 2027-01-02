"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Button, TopNavbar } from "@repo/ui";
import { useReaderTheme } from "@/app/providers";
import { BrandMark } from "@/components/BrandMark";
import LayoutWrapper from "@/components/LayoutWrapper";
import { clientEnv } from "@/config/env";
import { dashboardUrlForReturnPath } from "@/app/auth/login/returnPath";
import { useViewer } from "@/hooks/useViewer";
import { startNavigationProgress } from "@/components/NavigationProgress";

export function SiteNavbar({
  showProducts = false,
}: {
  showProducts?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const viewer = useViewer();
  const { preference, resolvedTheme, setPreference } = useReaderTheme();

  return (
    <TopNavbar
      className="!border-reader-border !bg-reader-background [&_nav]:!text-reader-text [&_a[aria-current=page]_span]:!text-reader-accent [&_button[aria-controls=mobile-primary-navigation]]:!h-11 [&_button[aria-controls=mobile-primary-navigation]]:!w-11 [&_#mobile-primary-navigation]:!border-reader-border [&_#mobile-primary-navigation]:!bg-reader-background [&_#mobile-primary-navigation_a]:!text-reader-text [&_#mobile-primary-navigation_a_span]:!text-reader-text"
      publicUrl={clientEnv.PUBLIC_URL}
      items={[
        { key: "/", href: "/", label: "Home" },
        { key: "/news", href: "/news", label: "News & Insights" },
        ...(showProducts
          ? [{ key: "/products", href: "/products", label: "Products" }]
          : []),
        { key: "/about", href: "/about", label: "About" },
        {
          key: "/about/editorial",
          href: "/about/editorial",
          label: "Editorial Standards",
        },
        { key: "/contact", href: "/contact", label: "Contact" },
        { key: "/auth/login", href: "/auth/login", label: "Staff sign in" },
      ]}
      logo={
        <a
          href="/"
          className="inline-flex w-auto items-center"
          aria-label="NMDC Feed home"
        >
          <BrandMark />
        </a>
      }
      activeKey={pathname ?? "/"}
      renderLink={(item, children) => {
        const href = item.url ?? item.href ?? item.key;
        const current =
          pathname === (item.href ?? item.key) ? "page" : undefined;
        // Catalog and home visits must request a new SSR visibility snapshot,
        // not a previously prefetched or visited client-router payload.
        return item.key === "/products" ||
          item.key === "/" ||
          pathname.startsWith("/products") ? (
          <a href={href} aria-current={current}>
            {children}
          </a>
        ) : (
          <Link href={href} aria-current={current}>
            {children}
          </Link>
        );
      }}
      onSignIn={() => {
        startNavigationProgress();
        router.push("/auth/login");
      }}
      onPortalClick={() => {
        // Always the /dashboard/ root, whether DASHBOARD_URL is an origin
        // (single-origin deploy, local dev) or already includes the path.
        if (viewer?.staffAccess)
          window.location.href = dashboardUrlForReturnPath(
            null,
            clientEnv.DASHBOARD_URL,
          );
        else router.push("/auth/login");
      }}
      user={viewer ?? undefined}
      extra={
        <div className="inline-flex items-center gap-2">
          <Button
            variant="outline"
            shape="circle"
            size="sm"
            className="!h-11 !w-11 !min-w-11 !border-reader-border !bg-reader-surface !text-reader-text"
            aria-label="Mode malam"
            aria-pressed={resolvedTheme === "dark"}
            title={
              preference === "system"
                ? "Mode malam mengikuti tema perangkat"
                : resolvedTheme === "dark"
                  ? "Mode malam aktif"
                  : "Mode malam nonaktif"
            }
            onClick={() =>
              setPreference(
                resolvedTheme === null
                  ? document.documentElement.classList.contains("dark")
                    ? "light"
                    : "dark"
                  : resolvedTheme === "dark"
                    ? "light"
                    : "dark",
              )
            }
          >
            <span aria-hidden="true">
              {resolvedTheme === null
                ? "◐"
                : resolvedTheme === "dark"
                  ? "☀"
                  : "☾"}
            </span>
          </Button>
          {preference !== "system" ? (
            <Button
              variant="text"
              size="sm"
              className="!h-9 !px-3 !text-body-xs !text-reader-text"
              aria-label="Gunakan tema perangkat"
              onClick={() => setPreference("system")}
            >
              Otomatis
            </Button>
          ) : null}
          {viewer ? (
            <Button
              variant="primary"
              shape="round"
              size="sm"
              className="!h-9 !px-5 !text-body-xs"
              onClick={() => {
                if (viewer.staffAccess)
                  window.location.href = dashboardUrlForReturnPath(
                    null,
                    clientEnv.DASHBOARD_URL,
                  );
                else router.push("/auth/login");
              }}
            >
              {viewer.staffAccess ? "NMDC CMS" : "Account"}
            </Button>
          ) : (
            <Button
              variant="outline"
              shape="round"
              size="sm"
              className="!h-9 !px-5 !text-body-xs"
              onClick={() => router.push("/auth/login")}
            >
              Masuk
            </Button>
          )}
        </div>
      }
      renderContentWrapper={(children) => (
        <LayoutWrapper className="flex min-h-16 items-center justify-between gap-2 py-0 sm:gap-6 max-lg:h-auto max-lg:flex-wrap max-lg:py-2">
          {children}
        </LayoutWrapper>
      )}
    />
  );
}
