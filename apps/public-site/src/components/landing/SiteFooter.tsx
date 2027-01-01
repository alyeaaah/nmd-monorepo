import { SiteFooter as SharedSiteFooter, type SiteFooterProps } from "@repo/ui/site-footer";
import { IconLogoUrl } from "@repo/ui/assets/icons";
import { SHOW_PRODUCTS } from "@/lib/catalogVisibility";

export function SiteFooter(props: SiteFooterProps) {
  return <SharedSiteFooter privacyNoticeHref="/privacy-notice" logoSrc={IconLogoUrl} {...props} showProducts={SHOW_PRODUCTS && (props.showProducts ?? true)} />;
}
