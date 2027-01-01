import { CalendarOutlined } from "@ant-design/icons";
import { Alert, Card, Empty, Select, Skeleton } from "antd";
import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@repo/ui";
import { NewsApiHooks } from "../../hooks/news";
import { newsReviewLabel } from "../news/newsReviewSnapshot";
import { HomepageLeadPanel } from "./HomepageLeadPanel";
import { BreakingPlacementPanel } from "./BreakingPlacementPanel";
import { AuthorProfilesPanel } from "./AuthorProfilesPanel";
import { useAuthSession } from "../../hooks/useAuth";
import {
  DEFAULT_DASHBOARD_RANGE,
  dashboardRangeOptions,
  dashboardRangeStart,
  isDashboardRange,
  newsroomQueues,
  queueListPath,
  queuePreviewQuery,
  type NewsroomQueue,
} from "./dashboardOverviewHelpers";

function NewsroomQueueCard({ queue, createdFrom, canEdit }: {
  queue: NewsroomQueue;
  createdFrom?: string;
  canEdit: boolean;
}) {
  const list = NewsApiHooks.useListNews({ queries: queuePreviewQuery(queue, createdFrom) });
  const rows = list.data?.data ?? [];
  const total = list.data?.meta.total;

  return (
    <section aria-labelledby={`queue-${queue.key}`} className="min-w-0">
      <Card className="!rounded-lg !border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id={`queue-${queue.key}`} className="m-0 font-display text-heading-6 !font-bold text-navy-500">
            {queue.title}
          </h2>
          <Link
            className="rounded font-semibold text-brand-500 underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4"
            to={queueListPath(queue, createdFrom)}
          >
            View all {queue.title.toLowerCase()}
          </Link>
        </div>
        {list.isLoading ? (
          <div role="status" aria-label={`Loading ${queue.title.toLowerCase()}`}>
            <Skeleton active paragraph={{ rows: 3 }} />
          </div>
        ) : list.isError ? (
          <Alert
            className="mt-4"
            type="error"
            showIcon
            message={`Unable to load ${queue.title.toLowerCase()}`}
            action={<Button variant="outline" size="sm" onClick={() => void list.refetch()}>Retry</Button>}
          />
        ) : (
          <>
            <p className="my-3 font-display text-heading-4 text-navy-500" aria-label={`${queue.title} total`}>
              {total ?? 0}
            </p>
            {rows.length > 0 ? (
              <ul className="m-0 grid list-none gap-3 p-0">
                {rows.map((news) => (
                  <li key={news.id} className="rounded-lg border border-slate-200 px-4 py-3">
                    {canEdit ? <Link className="block break-words font-semibold text-brand-500 underline"
                      to={`/news/${news.id}/edit?returnTo=${encodeURIComponent(queueListPath(queue, createdFrom))}`}
                      aria-label={`${queue.key === "review" ? "Review" : "Edit"} ${news.title}`}>{news.title}</Link>
                      : <p className="m-0 break-words font-semibold text-brand-500">{news.title}</p>}
                    {news.reviewState ? <p className="m-0 text-sm">{newsReviewLabel[news.reviewState]}{news.revisionVersion ? ` · r${news.revisionVersion}` : ""}</p> : null}
                    <p className="m-0 break-words text-body-sm text-gray-secondaryText">
                      {news.category?.name ?? "Uncategorized"}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty className="py-6" image={Empty.PRESENTED_IMAGE_SIMPLE} description={`No ${queue.title.toLowerCase()}`} />
            )}
            <p className="mb-0 mt-4 text-body-xs text-gray-secondaryText">
              Showing {rows.length} of {total ?? 0}
            </p>
          </>
        )}
      </Card>
    </section>
  );
}

/** Newsroom landing with editorial placement and read-only work queues. */
export function DashboardOverviewPage() {
  const { can, user, status } = useAuthSession();
  const [searchParams, setSearchParams] = useSearchParams();
  const rangeParam = searchParams.get("range");
  const range = isDashboardRange(rangeParam) ? rangeParam : DEFAULT_DASHBOARD_RANGE;
  const createdFrom = useMemo(() => dashboardRangeStart(range), [range]);
  const queues = newsroomQueues(can);

  return (
    <div className="grid min-w-0 gap-6">
      <div className="flex flex-col items-start justify-between gap-4 lg:flex-row">
        <div className="grid min-w-0 flex-1 gap-1">
          <h1 className="m-0 font-display text-heading-3 !font-bold text-navy-500">Dashboard</h1>
          <p className="m-0 text-body-lg text-gray-secondaryText">
            Monitor newsroom workload and publishing activity across NMDC Feed.
          </p>
        </div>
        {queues.length > 0 && (
          <label className="grid gap-1">
            <span className="text-body-xs text-gray-secondaryText">Article creation date</span>
            <Select
              aria-label="Article creation date"
              className="w-48 shrink-0"
              size="large"
              prefix={<CalendarOutlined className="text-navy-500" />}
              value={range}
              options={dashboardRangeOptions.map(({ value, label }) => ({ value, label }))}
              onChange={(value) => {
                const next = new URLSearchParams(searchParams);
                if (value === DEFAULT_DASHBOARD_RANGE) next.delete("range");
                else next.set("range", value);
                setSearchParams(next, { replace: true });
              }}
            />
          </label>
        )}
      </div>
      {can("news.view") ? <HomepageLeadPanel canPublish={can("news.publish")} /> : null}
      {status === "authenticated" && user && can("news.view") && can("news.publish") ? <BreakingPlacementPanel key={user.id} userId={String(user.id)} /> : null}
      {status === "authenticated" && user && can("news.view") && can("news.publish") ? <AuthorProfilesPanel key={user.id} userId={String(user.id)} /> : null}
      {queues.length ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {queues.map((queue) => <NewsroomQueueCard key={queue.key} queue={queue} createdFrom={createdFrom} canEdit={can("news.update")} />)}
        </div>
      ) : (
        <Alert type="info" showIcon message="No newsroom queues available to your role." />
      )}
    </div>
  );
}
