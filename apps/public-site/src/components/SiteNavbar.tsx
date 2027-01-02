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

export function SiteNavbar({
  showProducts = false,
}: {
  showProducts?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const viewer = useViewer();
  const rubrics = useReaderRubrics();
  const { preference, resolvedTheme, setPreference } = useReaderTheme();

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
          <Link href="/news" aria-label="Cari berita" className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-reader-border text-reader-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-reader-focus"><SearchOutlined aria-hidden="true" /></Link>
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
          ) : null}
        </div>
      }
      renderContentWrapper={(children) => (
        <LayoutWrapper className="relative grid min-h-16 grid-cols-[1fr_auto_1fr] items-center gap-2 py-2 [&>div:first-of-type]:col-start-2 [&>div:first-of-type]:row-start-1 [&>div:last-child]:col-start-3 [&>div:last-child]:row-start-1 [&>div:last-child]:justify-self-end [&>nav]:!hidden">
          <span className="hidden text-caption text-reader-muted lg:inline">MEDIA &amp; BERITA</span>
          {children}
        </LayoutWrapper>
      )}
    />
    {rubrics.length>0 && <nav aria-label="Rubrik" className="border-b border-reader-border bg-reader-background"><LayoutWrapper className="flex max-w-full gap-5 overflow-x-auto py-1"><Link href="/news" className="inline-flex min-h-11 shrink-0 items-center font-semibold text-reader-accent">Semua rubrik</Link>{rubrics.map(rubric => <Link key={rubric.id} href={`/section/${rubric.slug}`} aria-current={pathname===`/section/${rubric.slug}`?"page":undefined} className="inline-flex min-h-11 shrink-0 items-center whitespace-nowrap text-body-sm font-semibold text-reader-text aria-[current=page]:rounded-md aria-[current=page]:bg-reader-text aria-[current=page]:px-3 aria-[current=page]:text-reader-background focus-visible:outline focus-visible:outline-reader-focus">{rubric.name}</Link>)}</LayoutWrapper></nav>}
    </>
  );
}
