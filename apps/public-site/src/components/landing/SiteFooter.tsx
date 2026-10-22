import { SiteFooter as SharedSiteFooter, type SiteFooterProps } from "@repo/ui/site-footer";
import { IconChatUrl } from "@repo/ui/assets/icons";

export function SiteFooter(props: SiteFooterProps) {
  return <SharedSiteFooter privacyNoticeHref="/privacy-notice" askDexaIconSrc={IconChatUrl} {...props} />;
}
