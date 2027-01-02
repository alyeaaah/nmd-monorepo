import { NewsCard, type NewsCardProps } from "@repo/ui/news-card";
import { absoluteUrl } from "@/lib/seo";
import { ShareArticleButton } from "@/app/news/[slug]/ShareArticleButton";

/** Public news cards share only the canonical, published article URL. */
export function EditorialNewsCard(props: NewsCardProps) {
  return (
    <NewsCard
      {...props}
      readerTheme
      thumbnailAction={props.href ? (
        <ShareArticleButton title={props.title} url={absoluteUrl(props.href)} compact align={props.compact ? "left" : "right"} />
      ) : undefined}
    />
  );
}
