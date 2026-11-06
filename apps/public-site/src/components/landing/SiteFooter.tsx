import { SiteFooter as SharedSiteFooter, type SiteFooterProps } from "@repo/ui/site-footer";
import { IconChatUrl, IconLogoUrl } from "@repo/ui/assets/icons";
import { clientEnv } from "@/config/env";

export function SiteFooter(props: SiteFooterProps) {
  return <SharedSiteFooter privacyNoticeHref="/privacy-notice" askDexaIconSrc={IconChatUrl} logoSrc={IconLogoUrl} faqUrl={clientEnv.FAQ_URL} {...props} />;
}
