"use client";

import {
  SiteFooter as SharedSiteFooter,
  type SiteFooterProps,
} from "@repo/ui/site-footer";
import { BrandMark } from "@/components/BrandMark";
import { useCatalogVisibility } from "@/app/providers";

export function SiteFooter(props: SiteFooterProps) {
  return (
    <SharedSiteFooter
      privacyNoticeHref="/privacy-notice"
      {...props}
      logo={<BrandMark inverse />}
      className={`!bg-reader-footer ${props.className ?? ""}`}
      showProducts={useCatalogVisibility() && (props.showProducts ?? true)}
    />
  );
}
