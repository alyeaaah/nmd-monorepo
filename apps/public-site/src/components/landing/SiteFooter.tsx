"use client";

import { SiteFooter as SharedSiteFooter, type SiteFooterProps } from "@repo/ui/site-footer";
import { IconLogoUrl } from "@repo/ui/assets/icons";
import { useCatalogVisibility } from "@/app/providers";

export function SiteFooter(props: SiteFooterProps) {
  return <SharedSiteFooter privacyNoticeHref="/privacy-notice" logoSrc={IconLogoUrl} {...props} showProducts={useCatalogVisibility() && (props.showProducts ?? true)} />;
}
