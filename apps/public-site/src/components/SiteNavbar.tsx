"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  DesktopOutlined,
  MoonOutlined,
  SearchOutlined,
  SunOutlined,
} from "@ant-design/icons";
import { Button, TopNavbar } from "@repo/ui";
import { useReaderTheme, useReaderRubrics } from "@/app/providers";
import { BrandMark } from "@/components/BrandMark";
import LayoutWrapper from "@/components/LayoutWrapper";
import { clientEnv } from "@/config/env";
import { dashboardUrlForReturnPath } from "@/app/auth/login/returnPath";
import { useViewer } from "@/hooks/useViewer";
import { startNavigationProgress } from "@/components/NavigationProgress";

const THEME_LABELS = {
  light: "Terang",
  dark: "Gelap",
  system: "Otomatis",
} as const;

export function SiteNavbar({
  showProducts = false,
}: {
  showProducts?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const viewer = useViewer();
  const rubrics = useReaderRubrics();
  const { preference, setPreference } = useReaderTheme();
  const visibleRubrics = rubrics.slice(0, 8);
  const accountHref = viewer?.staffAccess
    ? dashboardUrlForReturnPath(null, clientEnv.DASHBOARD_URL)
    : "/auth/login";
  const nextPreference =
    preference === "light" ? "dark" : preference === "dark" ? "system" : "light";
  const themeIcon =
    preference === "light" ? (
      <SunOutlined aria-hidden="true" />
    ) : preference === "dark" ? (
      <MoonOutlined aria-hidden="true" />
    ) : (
      <DesktopOutlined aria-hidden="true" />
    );

  return (
    <>
      <TopNavbar
        className="!border-reader-border !bg-reader-background [&_nav]:!text-reader-text [&_a[aria-current=page]_span]:!text-reader-accent [&_#mobile-primary-navigation]:!border-reader-border [&_#mobile-primary-navigation]:!bg-reader-background [&_#mobile-primary-navigation_a]:!text-reader-text [&_#mobile-primary-navigation_a_span]:!text-reader-text"
        publicUrl={clientEnv.PUBLIC_URL}
        items={[
          { key: "/", href: "/", label: "Beranda" },
          { key: "/news", href: "/news", label: "Semua berita" },
          ...(showProducts
            ? [{ key: "/products", href: "/products", label: "Produk" }]
            : []),
          { key: "/about", href: "/about", label: "Tentang kami" },
          {
            key: "/about/editorial",
            href: "/about/editorial",
            label: "Standar editorial",
          },
          { key: "/contact", href: "/contact", label: "Kontak" },
          ...(viewer
            ? [
                {
                  key: "reader-account",
                  href: accountHref,
                  label: viewer.staffAccess ? "NMDC CMS" : "Account",
                },
              ]
            : []),
        ]}
        logo={
          <a
            href="/"
            className="inline-flex w-auto items-center"
            aria-label="Beranda NMDC Feed"
          >
            <BrandMark />
          </a>
        }
        activeKey={pathname ?? "/"}
        renderLink={(item, children) => {
          const href = item.url ?? item.href ?? item.key;
          const current =
            pathname === (item.href ?? item.key) ? "page" : undefined;
          return item.key === "reader-account" ||
            item.key === "/products" ||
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
            <Link
              href="/news"
              aria-label="Cari berita"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-reader-border text-reader-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-reader-focus"
            >
              <SearchOutlined aria-hidden="true" />
            </Link>
            <Button
              variant="outline"
              shape="circle"
              size="sm"
              className="!h-11 !w-11 !min-w-11 !border-reader-border !bg-reader-surface !text-reader-text focus-visible:!outline focus-visible:!outline-2 focus-visible:!outline-reader-focus"
              aria-label={`Tema ${THEME_LABELS[preference]}. Ganti ke ${THEME_LABELS[nextPreference]}.`}
              title={`Tema ${THEME_LABELS[preference]} · berikutnya ${THEME_LABELS[nextPreference]}`}
              onClick={() => setPreference(nextPreference)}
            >
              {themeIcon}
            </Button>
            {viewer ? (
              <Button
                variant="primary"
                shape="round"
                size="sm"
                className="!h-9 !px-5 !text-body-xs max-[1080px]:!hidden"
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
            ) : null}
          </div>
        }
        renderContentWrapper={(children) => (
          <LayoutWrapper className="relative grid min-h-16 grid-cols-[1fr_auto] items-center gap-2 py-2 [&>div:first-of-type]:col-start-1 [&>div:first-of-type]:row-start-1 [&>div:first-of-type]:justify-self-start [&>div:last-child]:col-start-2 [&>div:last-child]:row-start-1 [&>div:last-child]:justify-self-end [&>nav]:!hidden [&_button[aria-controls=mobile-primary-navigation]]:!hidden">
            {children}
          </LayoutWrapper>
        )}
      />
      {rubrics.length > 0 && (
        <nav
          aria-label="Rubrik"
          className="border-b border-reader-border bg-reader-background"
        >
          <LayoutWrapper className="max-w-full overflow-x-auto py-1">
            <div className="flex w-max min-w-full justify-center gap-5 px-1">
              <Link
                href="/news"
                className="inline-flex min-h-11 shrink-0 items-center font-semibold text-reader-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-reader-focus"
              >
                Semua rubrik
              </Link>
              {visibleRubrics.map((rubric) => (
                <Link
                  key={rubric.id}
                  href={`/section/${rubric.slug}`}
                  aria-current={
                    pathname === `/section/${rubric.slug}` ? "page" : undefined
                  }
                  className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap text-body-sm font-semibold text-reader-text aria-[current=page]:rounded-md aria-[current=page]:bg-reader-text aria-[current=page]:px-3 aria-[current=page]:text-reader-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-reader-focus"
                >
                  {rubric.name}
                </Link>
              ))}
            </div>
          </LayoutWrapper>
        </nav>
      )}
    </>
  );
}
