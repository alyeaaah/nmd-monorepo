import { useState } from "react";
import { Alert, Skeleton } from "antd";
import { ArrowLeftOutlined, ShareAltOutlined } from "@ant-design/icons";
import { Button } from "@repo/ui";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  useHcpPremiumContentDetail,
  useHcpPremiumContentList,
} from "../../hooks/premium-contents";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { CardGridSkeleton } from "../../components/CardGridSkeleton";
import { PremiumResourceCard } from "./PremiumResourceCard";
import { PremiumVideoPlayer } from "./PremiumVideoPlayer";
import { SharePopover } from "../../components/content/SharePopover";
import { hcpShareUrls } from "../../lib/shareLinks";
import { RichContent } from "../../components/content/RichContent";
import {
  ContentBookmarkButton,
  ContentBookmarksProvider,
} from "../../components/content/ContentBookmarks";

const accessLabels = {
  HCP_ONLY: "HCP Only",
  SUBSCRIPTION: "Subscription",
  INVITED_HCP: "Invited HCP",
};

export function HcpPremiumContentDetailPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const search = params.size ? `?${params.toString()}` : "";
  const content = useHcpPremiumContentDetail(id);
  const related = useHcpPremiumContentList({
    page: 1,
    pageSize: 4,
    therapeuticArea: content.data?.data.source ?? undefined,
  });
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  }>();
  const data = content.data?.data;
  const apiError = content.error ? toDashboardApiError(content.error) : null;
  const backLink = (
    <Link
      to={`/hcp/premium-content${search}`}
      className="inline-flex items-center gap-2 text-body-sm text-navy-500"
    >
      <ArrowLeftOutlined /> Back to Premium Content
    </Link>
  );

  if (content.isLoading && id && /^\d+$/.test(id))
    return (
      <div
        className="grid gap-6 lg:grid-cols-12"
        role="status"
        aria-label="Loading premium content"
        aria-busy="true"
      >
        <div className="min-w-0 lg:col-span-9">
          <Skeleton active paragraph={{ rows: 12 }} />
        </div>
        <div className="min-w-0 lg:col-span-3">
          <Skeleton active paragraph={{ rows: 4 }} />
        </div>
      </div>
    );
  if (!data)
    return (
      <div className="grid gap-5">
        {backLink}
        <Alert
          showIcon
          type={
            apiError?.kind === "notFound" || !id || !/^\d+$/.test(id)
              ? "warning"
              : "error"
          }
          message={apiError?.message ?? "This premium content is unavailable."}
          action={
            content.isError && apiError?.kind !== "notFound" ? (
              <Button size="sm" onClick={() => void content.refetch()}>
                Retry
              </Button>
            ) : undefined
          }
        />
      </div>
    );

  const resources = (related.data?.data ?? [])
    .filter((item) => item.id !== data.id)
    .slice(0, 3);
  const specifications = [
    ["Access Type", data.accessType ? accessLabels[data.accessType] : "—"],
    ["Content Owner", data.contentOwner ?? data.author ?? "—"],
    [
      "Last Reviewed",
      data.lastReviewed
        ? new Intl.DateTimeFormat("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
        }).format(new Date(data.lastReviewed))
        : "—",
    ],
  ];

  return (
    <ContentBookmarksProvider
      contentType="PREMIUM_CONTENT"
      contentIds={[data.id, ...resources.map((item) => item.id)]}
    >
      <div className="grid gap-5 text-body-sm">
        {backLink}
        {notice && (
          <Alert
            showIcon
            closable
            type={notice.type}
            message={notice.text}
            onClose={() => setNotice(undefined)}
          />
        )}
        <div className="grid items-start gap-6 lg:grid-cols-12">
          <main className="grid min-w-0 grid-cols-1 gap-5 lg:col-span-9 [&>*]:min-w-0">
            <header className="min-w-0 break-words">
              <span className="inline-flex rounded bg-brand-100 px-3 py-1 text-overline uppercase text-brand-500">
                {data.type === "VIDEO" ? "Premium Video" : "Product Monograph"}
              </span>
              <h1 className="mb-0 mt-4 !font-bold text-heading-5 text-gray-darkCharcoal md:text-heading-4">
                {data.title}
              </h1>
            </header>
            {data.shortDescription && (
              <section className="rounded-lg border border-navy-200 bg-navy-100 p-5 text-navy-500">
                <h2 className="mb-3 mt-0 !font-bold text-body-md">
                  {data.type === "ARTICLE"
                    ? "Official Prescriber Highlights"
                    : "Content Highlights"}
                </h2>
                <p className="m-0 whitespace-pre-wrap text-body-sm">
                  {data.shortDescription}
                </p>
              </section>
            )}
            {data.type === "VIDEO" && data.videoUrl && (
              <PremiumVideoPlayer
                key={data.id}
                id={data.id}
                title={data.title}
                url={data.videoUrl}
                poster={data.thumbnailUrl ?? undefined}
              />
            )}
            <section className="rounded-lg border border-slate-200 bg-surface p-5 md:p-6">
              <h2 className="mb-4 mt-0 border-b border-slate-200 pb-3 !font-bold text-body-md text-gray-darkCharcoal">
                Information
              </h2>
              {data.content || data.information ? (
                <div className="grid gap-4">
                  {data.content ? <RichContent value={data.content} /> : null}
                  {data.information ? (
                    <p className="m-0 whitespace-pre-wrap break-words text-body-sm text-gray-darkCharcoal">
                      {data.information}
                    </p>
                  ) : null}
                </div>
              ) : (
                // The short description already shows in Content Highlights
                // above, so don't repeat it here (TC-PREM-03).
                <p className="m-0 text-body-sm text-gray-secondaryText">
                  Further information is not available.
                </p>
              )}
            </section>
            <section aria-labelledby="related-premium-heading">
              <h2
                id="related-premium-heading"
                className="mb-3 mt-0 !font-bold text-body-md text-navy-500"
              >
                Related Premium Resources
              </h2>
              {related.isLoading ? (
                <CardGridSkeleton count={3} variant="premium" />
              ) : related.isError ? (
                <Alert
                  type="error"
                  message="Unable to load related resources."
                  action={
                    <Button size="sm" onClick={() => void related.refetch()}>
                      Retry
                    </Button>
                  }
                />
              ) : resources.length ? (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {resources.map((item) => (
                    <PremiumResourceCard
                      key={item.id}
                      content={item}
                      search={search}
                    />
                  ))}
                </div>
              ) : (
                <p className="text-body-sm text-gray-secondaryText">
                  No related resources available.
                </p>
              )}
            </section>
          </main>
          <aside
            className="min-w-0 self-start rounded-lg border border-slate-200 bg-surface p-5 lg:sticky lg:top-24 lg:col-span-3"
            aria-label="Content specifications"
          >
            <h2 className="mb-4 mt-0  text-body-lg !font-semibold text-navy-500">
              Specifications
            </h2>
            <dl className="m-0 grid gap-4">
              {specifications.map(([label, value]) => (
                <div
                  key={label}
                  className="grid grid-cols-2 gap-3 text-body-xs"
                >
                  <dt className="text-gray-captionGray">{label}</dt>
                  <dd className="m-0 break-words text-right font-semibold text-gray-darkCharcoal">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-5 grid grid-cols-1 gap-2 xl:grid-cols-2 [&>button]:!h-auto [&>button]:min-h-7 [&>button]:min-w-0 [&>button]:whitespace-normal [&>button]:px-2 [&>button]:py-1">
              <ContentBookmarkButton contentId={data.id} title={data.title} />
              <SharePopover
                url={hcpShareUrls.premiumContent(data.slug)}
                title={data.title}
              >
                <Button
                  size="sm"
                  className="rounded-full !text-caption"
                  icon={<ShareAltOutlined />}
                >
                  Share
                </Button>
              </SharePopover>
            </div>
          </aside>
        </div>
      </div>
    </ContentBookmarksProvider>
  );
}
