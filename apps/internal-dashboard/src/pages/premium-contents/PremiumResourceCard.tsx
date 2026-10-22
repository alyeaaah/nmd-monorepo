import { ContentBookmarkButton } from "../../components/content/ContentBookmarks";
import { ArrowRightOutlined } from "@ant-design/icons";
import { Link } from "react-router-dom";
import type { PremiumContentListItemDto } from "@repo/shared-schema";

export function PremiumResourceCard({
  content,
  search = "",
}: {
  content: PremiumContentListItemDto;
  search?: string;
}) {
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-lg border border-navy-200 bg-surface text-navy-500 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md focus-within:outline focus-within:outline-2 focus-within:outline-brand-500">
      <div className="aspect-[16/9] overflow-hidden bg-navy-100">
        {content.thumbnailUrl && (
          <img
            src={content.thumbnailUrl}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover"
          />
        )}
      </div>
      <div className="absolute right-3 top-3 z-10">
        <ContentBookmarkButton
          contentId={content.id}
          title={content.title}
          iconOnly
        />
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="m-0 font-display text-body-md font-bold">
          <Link
            to={`/hcp/premium-content/${content.id}${search}`}
            className="text-inherit after:absolute after:inset-0"
          >
            <span className="line-clamp-2">{content.title}</span>
          </Link>
        </h3>
        {content.shortDescription && (
          <p className="m-0 line-clamp-3 text-body-xs text-gray-secondaryText">
            {content.shortDescription}
          </p>
        )}
        <span className="mt-auto border-t border-navy-100 pt-3 text-center text-caption font-semibold">
          Learn More <ArrowRightOutlined aria-hidden="true" />
        </span>
      </div>
    </article>
  );
}
