import {
  BookFilled,
  CheckCircleFilled,
  DownloadOutlined,
  ExportOutlined,
  FileTextOutlined,
} from "@ant-design/icons";
import { Alert, Button, Card, Spin, Typography } from "antd";
import type { ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import type {
  HcpJournalDetailDto,
  JournalCopyrightStatus,
} from "@repo/shared-schema/v1";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { useHcpJournalDetail } from "../../hooks/hcp-journals";
import { accessTypeLabel } from "./hcpJournalListHelpers";

const { Paragraph, Text, Title } = Typography;

function categoryLabel(journal: HcpJournalDetailDto) {
  return journal.category?.name ?? "Clinical";
}

function copyrightLabel(value: JournalCopyrightStatus) {
  return {
    COPYRIGHTED: "Copyrighted",
    LICENSED: "Licensed",
    PUBLIC_DOMAIN: "Public Domain",
    PERMISSION_GRANTED: "Cleared for Publication",
  }[value];
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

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

function decodeRichTextContent(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function specRows(journal: HcpJournalDetailDto) {
  return [
    { label: "Access Type", value: accessTypeLabel(journal.accessType) },
    { label: "Author Name", value: journal.authorName },
    { label: "Publisher", value: journal.publisher },
    { label: "Copyright Status", value: copyrightLabel(journal.copyrightStatus) },
    { label: "Last Reviewed", value: formatDate(journal.lastReviewed) },
  ];
}

type JournalAttachment = HcpJournalDetailDto["attachments"][number];

function AttachmentCard({ attachment }: { attachment: JournalAttachment }) {
  const fileSize = formatBytes(attachment.sizeBytes);
  const content = (
    <div className="flex min-h-[72px] items-center gap-4 rounded-lg border border-[#d9e2ea] bg-white px-4 py-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#e8f1fb] text-[#06396b]">
        <FileTextOutlined className="text-[19px]" />
      </span>
      <div className="min-w-0 flex-1">
        <Text className="block truncate text-[15px] font-semibold text-[#06396b]">
          {attachment.name}
        </Text>
        {fileSize ? (
          <Text className="block text-[12px] text-slate-500">{fileSize}</Text>
        ) : null}
      </div>
      <DownloadOutlined className="text-[18px] text-[#b82a24]" />
    </div>
  );

  if (!attachment.url) return content;

  return (
    <a href={attachment.url} target="_blank" rel="noreferrer">
      {content}
    </a>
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
    <Card className="!rounded-xl !border-[#d9e2ea]">
      <Title level={4} className="!mb-4 !text-[18px] !text-[#101828]">
        {title}
      </Title>
      <div className="mb-5 h-px bg-[#d9e2ea]" />
      {children}
    </Card>
  );
}

function JournalNotFoundState({ returnPath }: { returnPath: string }) {
  return (
    <Card className="!rounded-xl !border-[#d9e2ea]">
      <Alert
        type="warning"
        showIcon
        message="The requested journal was not found."
        action={
          <Link to={returnPath}>
            <Button size="small">Back to Journal Library</Button>
          </Link>
        }
      />
    </Card>
  );
}

export function HcpJournalDetailPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const returnPath = `/hcp/journals${searchParams.toString() ? `?${searchParams.toString()}` : ""
    }`;
  const journal = useHcpJournalDetail(id);
  const apiError = journal.error ? toDashboardApiError(journal.error) : null;

  if (!id) return <JournalNotFoundState returnPath={returnPath} />;

  if (journal.isLoading) {
    return (
      <div className="route-loader !min-h-[320px]">
        <Spin size="large" />
      </div>
    );
  }

  if (apiError?.kind === "notFound") {
    return <JournalNotFoundState returnPath={returnPath} />;
  }

  if (journal.isError) {
    return (
      <Alert
        type="error"
        showIcon
        message={apiError?.message ?? "Unable to load this journal."}
        action={
          <Button size="small" onClick={() => void journal.refetch()}>
            Retry
          </Button>
        }
      />
    );
  }

  const data = journal.data?.data;
  if (!data) return <JournalNotFoundState returnPath={returnPath} />;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <main className="grid gap-6">
        <div>
          <Text className="inline-flex rounded-md bg-[#f7e8e7] px-3 py-2 text-[11px] font-bold uppercase text-[#b82a24]">
            {categoryLabel(data)}
          </Text>
          <Title
            level={1}
            className="!mb-5 !mt-5 max-w-[820px] !text-[36px] !font-semibold !leading-tight !text-[#101828]"
          >
            {data.title}
          </Title>
          <a
            href={data.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex max-w-full items-center gap-2 rounded-full bg-[#b82a24] px-5 py-3 text-[14px] font-semibold text-white hover:text-white"
          >
            <span className="truncate">
              View Source ({data.publisher})
            </span>
            <ExportOutlined />
          </a>
        </div>

        {data.attachments.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {data.attachments.map((attachment, index) => (
              <AttachmentCard
                key={attachment.id ?? `${attachment.name}-${index}`}
                attachment={attachment}
              />
            ))}
          </div>
        ) : null}

        <div className="rounded-xl border border-[#8cbcff] bg-[#eaf4ff] px-7 py-6 text-[#06396b]">
          <Title level={4} className="!mb-3 !text-[18px] !text-[#06396b]">
            Evidence Highlight & Summary
          </Title>
          <div
            className="journal-rich-content text-[16px] leading-7 text-[#06396b]"
            dangerouslySetInnerHTML={{
              __html: decodeRichTextContent(data.evidenceSummary),
            }}
          />
        </div>

        <DetailCard title="Abstract">
          <div
            className="journal-rich-content text-[16px] leading-7 text-[#2f3542]"
            dangerouslySetInnerHTML={{
              __html: decodeRichTextContent(data.abstract),
            }}
          />
        </DetailCard>

        <DetailCard title="Key Points">
          <div className="grid gap-5">
            {data.keyPoints.map((point, index) => (
              <div key={`${point.value}-${index}`} className="flex gap-4">
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#f8e8e7] text-[11px] font-bold text-[#b82a24]">
                  {index + 1}
                </span>
                <Paragraph className="!mb-0 text-[16px] leading-7 text-[#2f3542]">
                  {point.value}
                </Paragraph>
              </div>
            ))}
          </div>
        </DetailCard>
      </main>

      <aside>
        <Card className="sticky top-6 !rounded-xl !border-[#d9e2ea]">
          <Title level={3} className="!mb-4 !text-[20px] !text-[#06396b]">
            Document Specifications
          </Title>
          <div className="mb-4 h-px bg-[#d9e2ea]" />
          <div className="grid gap-5">
            {specRows(data).map((row) => (
              <div
                key={row.label}
                className="grid gap-1 text-[14px] sm:grid-cols-[1fr_1.25fr] sm:gap-4"
              >
                <Text className="text-slate-500">{row.label}</Text>
                <Text className="font-semibold text-[#101828] sm:text-right">
                  {row.value}
                </Text>
              </div>
            ))}
          </div>
          <div className="my-5 h-px bg-[#d9e2ea]" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Button
              type="primary"
              className="!h-10 !rounded-full !border-none !bg-[#aaf2c2] !text-[#11743c] shadow-none"
              icon={<BookFilled />}
            >
              Bookmark
            </Button>
            <Button
              type="primary"
              className="!h-10 !rounded-full !border-none !bg-[#aaf2c2] !text-[#11743c] shadow-none"
              icon={<CheckCircleFilled />}
            >
              Marked As Read
            </Button>
          </div>
        </Card>
      </aside>
    </div>
  );
}
