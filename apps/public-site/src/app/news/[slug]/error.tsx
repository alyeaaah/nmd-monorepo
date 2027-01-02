"use client";

import { usePathname } from "next/navigation";
import { ReaderEmptyState } from "@/components/ReaderEmptyState";
import LayoutWrapper from "@/components/LayoutWrapper";
import { SiteFooter } from "@/components/landing/SiteFooter";

/** Upstream failures are errors, not non-public article identities. The
 * segment-level boundary retains the actual requested route for a full retry;
 * it never echoes an upstream error, private title or metadata. */
export default function ArticleError() {
  const pathname = usePathname();
  return (
    <>
      <LayoutWrapper className="py-12">
        <h1 className="sr-only">Artikel sementara tidak tersedia</h1>
        <ReaderEmptyState
          kind="unavailable"
          title="Artikel sementara tidak tersedia"
          description="Layanan berita sementara tidak tersedia. Coba lagi nanti."
          action={{ href: pathname ?? "/news", label: "Coba lagi" }}
        />
      </LayoutWrapper>
      <SiteFooter />
    </>
  );
}
