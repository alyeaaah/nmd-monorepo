"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { SearchOutlined } from "@ant-design/icons";
import { Button, TopNavbar } from "@repo/ui";
import { useReaderTheme, useReaderRubrics } from "@/app/providers";
import { BrandMark } from "@/components/BrandMark";
import LayoutWrapper from "@/components/LayoutWrapper";
import { clientEnv } from "@/config/env";
import { dashboardUrlForReturnPath } from "@/app/auth/login/returnPath";
import { useViewer } from "@/hooks/useViewer";
import { startNavigationProgress } from "@/components/NavigationProgress";

const READER_THEME_OPTIONS = [
  { value: "light", label: "Terang" },
  { value: "dark", label: "Gelap" },
  { value: "system", label: "Otomatis" },
] as const;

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

  return (
    <>
    <TopNavbar
      className="!border-reader-border !bg-reader-background [&_nav]:!text-reader-text [&_a[aria-current=page]_span]:!text-reader-accent [&_button[aria-controls=mobile-primary-navigation]]:!h-11 [&_button[aria-controls=mobile-primary-navigation]]:!w-11 [&_button[aria-controls=mobile-primary-navigation]]:absolute [&_button[aria-controls=mobile-primary-navigation]]:left-5 [&_button[aria-controls=mobile-primary-navigation]]:!border-reader-border [&_button[aria-controls=mobile-primary-navigation]]:!bg-reader-surface [&_button[aria-controls=mobile-primary-navigation]]:!text-reader-text [&_#mobile-primary-navigation]:!border-reader-border [&_#mobile-primary-navigation]:!bg-reader-background [&_#mobile-primary-navigation_a]:!text-reader-text [&_#mobile-primary-navigation_a_span]:!text-reader-text"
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
          ? [{ key: "reader-account", href: accountHref, label: viewer.staffAccess ? "NMDC CMS" : "Account" }]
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
        // Catalog and home visits must request a new SSR visibility snapshot,
        // not a previously prefetched or visited client-router payload.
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
          <Link href="/news" aria-label="Cari berita" className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-reader-border text-reader-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-reader-focus"><SearchOutlined aria-hidden="true" /></Link>
          <div
            role="group"
            aria-label="Tema tampilan"
            className="absolute bottom-2 left-1/2 inline-flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-reader-border bg-reader-surface p-1 lg:static lg:translate-x-0"
          >
            {READER_THEME_OPTIONS.map((option) => (
              <Button
                key={option.value}
                variant="text"
                size="sm"
                className={`!h-11 !min-w-11 !rounded-full !px-2.5 !text-body-xs !font-semibold focus-visible:!outline focus-visible:!outline-2 focus-visible:!outline-reader-focus focus-visible:!outline-offset-1 ${
                  preference === option.value
                    ? "!bg-reader-text !text-reader-background"
                    : "!bg-transparent !text-reader-text hover:!bg-reader-background"
                }`}
                aria-pressed={preference === option.value}
                onClick={() => setPreference(option.value)}
              >
                {option.label}
              </Button>
            ))}
          </div>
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
        <LayoutWrapper className="relative grid min-h-16 grid-cols-[1fr_auto_1fr] items-center gap-2 py-2 max-lg:pb-[4.25rem] [&>div:first-of-type]:col-start-2 [&>div:first-of-type]:row-start-1 [&>div:last-child]:col-start-3 [&>div:last-child]:row-start-1 [&>div:last-child]:justify-self-end [&>nav]:!hidden">
          <span className="hidden text-caption text-reader-muted lg:inline">MEDIA &amp; BERITA</span>
          {children}
        </LayoutWrapper>
      )}
    />
    {rubrics.length > 0 && (
      <nav aria-label="Rubrik" className="border-b border-reader-border bg-reader-background">
        <LayoutWrapper className="max-w-full overflow-x-auto py-1">
          <div className="flex w-max min-w-full justify-center gap-5 px-1">
            <Link href="/news" className="inline-flex min-h-11 shrink-0 items-center font-semibold text-reader-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-reader-focus">
              Semua rubrik
            </Link>
            {visibleRubrics.map((rubric) => (
              <Link
                key={rubric.id}
                href={`/section/${rubric.slug}`}
                aria-current={pathname === `/section/${rubric.slug}` ? "page" : undefined}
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
