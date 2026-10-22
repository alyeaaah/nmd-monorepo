import { Button } from "@repo/ui";
import {
  DownloadOutlined,
  ExportOutlined,
  FileTextOutlined,
} from "@ant-design/icons";
import { Alert, Skeleton } from "antd";
import type { ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import type { HcpJournalDetailDto } from "@repo/shared-schema/v1";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { useHcpJournalDetail } from "../../hooks/hcp-journals";
import {
  ContentBookmarkButton,
  ContentBookmarksProvider,
} from "../../components/content/ContentBookmarks";
import { JournalReadButton } from "../../components/content/JournalReadButton";
import { RichContent } from "../../components/content/RichContent";
import { accessTypeLabel } from "./hcpJournalListHelpers";

function formatBytes(value?: number) {
  if (value == null) return null;
  if (value < 1024) return `${value} B`;
  const units = ["KB", "MB", "GB"];
  let size = value / 1024;
  let unitIndex = 0;
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }
  return `${size.toFixed(size >= 10 ? 0 : 1)} ${units[unitIndex]}`;
}

function AttachmentCard({
  attachment,
}: {
  attachment: HcpJournalDetailDto["attachments"][number];
}) {
  const content = (
    <div className="flex min-h-16 items-center gap-3 rounded-lg border border-navy-100 bg-navy-50 px-3 py-3">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded bg-navy-100 text-body-md text-navy-500">
        <FileTextOutlined />
      </span>
      <div className="min-w-0 flex-1">
        <span className="block truncate text-body-xs font-medium text-navy-500">
          {attachment.name}
        </span>
        <span className="block text-caption text-gray-captionGray">
          {formatBytes(attachment.sizeBytes)}
        </span>
      </div>
      <DownloadOutlined className="text-body-sm text-brand-500" />
    </div>
  );
  return attachment.url ? (
    <a
      href={attachment.url}
      target="_blank"
      rel="noreferrer"
      aria-label={`Download ${attachment.name}`}
    >
      {content}
    </a>
  ) : (
    content
  );
}

function DetailCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-navy-100 bg-surface p-5 md:p-6">
      <h2 className="mb-4 mt-0 border-b border-navy-100 pb-3 font-display text-body-md font-bold text-gray-darkCharcoal">
        {title}
      </h2>
      {children}
    </section>
  );
}

export function HcpJournalDetailPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const returnPath = `/hcp/journals${searchParams.size ? `?${searchParams.toString()}` : ""}`;
  const journal = useHcpJournalDetail(id);
  const apiError = journal.error ? toDashboardApiError(journal.error) : null;
  const validId = Boolean(id && /^\d+$/.test(id));
  if (validId && journal.isLoading)
    return (
      <div
        role="status"
        aria-label="Loading journal"
        aria-busy="true"
        className="grid gap-6 lg:grid-cols-12"
      >
        <div className="min-w-0 lg:col-span-9">
          <Skeleton active paragraph={{ rows: 12 }} />
        </div>
        <div className="min-w-0 lg:col-span-3">
          <Skeleton active paragraph={{ rows: 5 }} />
        </div>
      </div>
    );
  const data = journal.data?.data;
  if (!validId || !data)
    return (
      <div className="grid gap-4">
        <Link to={returnPath} className="text-body-sm text-navy-500">
          Back to Journal Library
        </Link>
        <Alert
          type={apiError?.kind === "notFound" || !validId ? "warning" : "error"}
          showIcon
          message={apiError?.message ?? "The requested journal was not found."}
          action={
            journal.isError && apiError?.kind !== "notFound" ? (
              <Button size="sm" onClick={() => void journal.refetch()}>
                Retry
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  const rows = [
    ["Access Type", accessTypeLabel(data.accessType)],
    ["Author Name", data.authorName],
    ["Publisher", data.publisher],
    [
      "Last Reviewed",
      new Intl.DateTimeFormat("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(new Date(data.lastReviewed)),
    ],
  ];
  return (
    <ContentBookmarksProvider contentType="JOURNAL" contentIds={[data.id]}>
      <div className="grid items-start gap-6 text-body-sm lg:grid-cols-12">
        <main className="grid min-w-0 grid-cols-1 gap-5 lg:col-span-9 [&>*]:min-w-0">
          <header className="min-w-0 break-normal">
            <span className="inline-flex rounded bg-brand-100 px-3 py-1 text-overline uppercase text-brand-500">
              {data.category?.name ?? "Clinical"}
            </span>
            <h1 className="mb-4 mt-4 font-display text-heading-5 text-gray-darkCharcoal md:text-heading-4">
              {data.title}
            </h1>
            <a
              href={data.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex max-w-full items-center gap-2 rounded-full bg-brand-500 px-4 py-2 text-body-xs font-semibold text-white hover:bg-brand-600 hover:text-white"
            >
              <span className="min-w-0 break-normal">
                View Source ({data.publisher})
              </span>
              <ExportOutlined className="shrink-0" />
            </a>
          </header>
          {data.attachments.length > 0 && (
            <div className="grid gap-3 md:grid-cols-2">
              {data.attachments.map((attachment, index) => (
                <AttachmentCard
                  key={attachment.id ?? `${attachment.name}-${index}`}
                  attachment={attachment}
                />
              ))}
            </div>
          )}
          <section className="rounded-lg border border-navy-200 bg-navy-100 p-5 text-navy-500">
            <h2 className="mb-3 mt-0 font-display text-body-md font-bold">
              Evidence Highlight &amp; Summary
            </h2>
            <RichContent value={data.evidenceSummary} tone="navy" />
          </section>
          <DetailCard title="Abstract">
            <RichContent value={data.abstract} />
          </DetailCard>
          <DetailCard title="Key Points">
            <ol className="m-0 grid list-none gap-4 p-0">
              {data.keyPoints.map((point, index) => (
                <li key={`${point.value}-${index}`} className="flex gap-3">
                  <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-100 text-caption font-bold text-brand-500">
                    {index + 1}
                  </span>
                  <p className="m-0 text-body-sm text-gray-bodyText">
                    {point.value}
                  </p>
                </li>
              ))}
            </ol>
          </DetailCard>
        </main>
        <aside className="min-w-0 self-start rounded-xl border border-navy-100 bg-surface p-5 lg:sticky lg:top-24 lg:col-span-3">
          <h2 className="mb-4 mt-0 border-b border-navy-100 pb-3 font-display text-body-md font-bold text-navy-500">
            Document Specifications
          </h2>
          <dl className="m-0 grid gap-4">
            {rows.map(([label, value]) => (
              <div key={label} className="grid grid-cols-2 gap-3 text-body-xs">
                <dt className="text-gray-captionGray">{label}</dt>
                <dd className="m-0 break-normal text-right font-medium text-gray-darkCharcoal">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 grid grid-cols-1 gap-2 xl:grid-cols-2 [&>button]:!h-auto [&>button]:min-h-7 [&>button]:min-w-0 [&>button]:whitespace-normal [&>button]:px-2 [&>button]:py-1 border-t border-navy-100 pt-4">
            <ContentBookmarkButton contentId={data.id} title={data.title} />
            <JournalReadButton journalId={data.id} />
          </div>
        </aside>
      </div>
    </ContentBookmarksProvider>
  );
}
