import {
  ArrowRightOutlined,
  BookOutlined,
  FileTextOutlined,
  LoadingOutlined,
  SendOutlined,
} from "@ant-design/icons";
import { Alert, Button, Card, Form, Input, Skeleton, Typography, message } from "antd";
import type React from "react";
import { Link } from "react-router-dom";
import type {
  BookmarkDto,
  HcpJournalListItemDto,
} from "@repo/shared-schema/v1";
import { useBookmarkList } from "../../hooks/bookmarks";
import { useHcpJournalList, useRecentJournalReads } from "../../hooks/hcp-journals";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { useAuthSession } from "../../hooks/useAuth";
import { useCreateHcpMedicalInquiry } from "../../hooks/hcp-medical-inquiries";
import { VerificationRequired } from "../../components/VerificationRequired";

const { Paragraph, Text, Title } = Typography;

function categoryLabel(journal: HcpJournalListItemDto) {
  return journal.category?.name ?? "Clinical Pharmacology";
}

function EmptyOverviewCard({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="grid min-h-[130px] content-center gap-2 rounded-lg bg-white px-6 py-5">
      <Text className="text-[16px] font-bold text-[#123966]">{title}</Text>
      <Paragraph className="!mb-0 max-w-[320px] text-[13px] leading-5 text-slate-500">
        {description}
      </Paragraph>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}

function CompactJournalItem({ journal }: { journal: HcpJournalListItemDto }) {
  return (
    <Link
      to={`/hcp/journals/${journal.id}`}
      className="block rounded-md bg-[#f2f6fc] px-4 py-4 transition hover:bg-[#eaf1fb]"
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span className="rounded bg-[#dcecfb] px-2 py-1 !text-overline font-bold text-[#123966]">
          {categoryLabel(journal)}
        </span>
        <Text className="!text-caption text-slate-500">
          {journal.sourceLabel}
          {journal.year ? ` · ${journal.year}` : ""}
        </Text>
      </div>
      <Text className="line-clamp-2 !text-body-sm font-semibold text-[#2d3340]">
        {journal.title}
      </Text>
    </Link>
  );
}

export function BookmarkItem({ bookmark }: { bookmark: BookmarkDto }) {
  const label =
    bookmark.contentType === "JOURNAL"
      ? "Journal"
      : bookmark.contentType === "PREMIUM_CONTENT"
        ? "Premium Content"
        : "News";

  const path =
    bookmark.contentType === "JOURNAL"
      ? `/hcp/journals/${bookmark.contentId}`
      : bookmark.contentType === "PREMIUM_CONTENT"
        ? `/hcp/premium-content/${bookmark.contentId}`
        : null;
  const content = (
    <div className="rounded-md bg-[#f2f6fc] px-4 py-3">
      <Text className="block text-[12px] font-bold text-[#123966]">
        {bookmark.title ?? `Saved ${label}`}
      </Text>
      <Text className="text-[11px] text-slate-500">{label}</Text>
    </div>
  );
  return path ? <Link to={path}>{content}</Link> : content;
}

function OverviewPanel({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="!rounded-xl !border-[#d9e2ea] shadow-[0_10px_24px_rgba(15,23,42,0.03)]">
      <Title level={4} className="!mb-4 !text-[16px] !text-[#123966]">
        {title}
      </Title>
      {children}
    </Card>
  );
}

function AskMedicalAffairsForm() {
  const [form] = Form.useForm<{ productName?: string; question: string }>();
  const inquiry = useCreateHcpMedicalInquiry();

  const onFinish = async (values: { productName?: string; question: string }) => {
    try {
      await inquiry.mutateAsync({
        productName: values.productName?.trim() || null,
        question: values.question.trim(),
      });
      form.resetFields();
      message.success("Your inquiry was sent to Medical Affairs.");
    } catch (error) {
      message.error(toDashboardApiError(error).message);
    }
  };

  return (
    <Form form={form} layout="vertical" onFinish={onFinish} requiredMark={false}>
      <Form.Item
        label="Product"
        name="productName"
        rules={[{ max: 255, message: "Product name must be 255 characters or fewer." }]}
      >
        <Input placeholder="Select e.g., Boska..." maxLength={255} />
      </Form.Item>
      <Form.Item
        label="Question"
        name="question"
        rules={[
          { required: true, whitespace: true, message: "Please enter your question." },
          { max: 5000, message: "Question must be 5000 characters or fewer." },
        ]}
      >
        <Input.TextArea rows={4} placeholder="Type your clinical inquiry..." maxLength={5000} />
      </Form.Item>
      <Button
        block
        type="primary"
        htmlType="submit"
        loading={inquiry.isLoading}
        icon={<SendOutlined />}
        className="!h-10 !rounded-full !bg-[#b72b27] !font-bold"
      >
        Submit Inquiry
      </Button>
    </Form>
  );
}

export function HcpOverviewPage() {
  const { user, can, hcpVerificationStatus } = useAuthSession();
  // Journals unlock with an approved professional-access request.
  const contentUnlocked = can("hcp_journals.view");
  const latestJournals = useHcpJournalList(
    { page: 1, pageSize: 3 },
    { enabled: contentUnlocked },
  );
  const bookmarks = useBookmarkList({ page: 1, pageSize: 4 });
  const recentReads = useRecentJournalReads(4, { enabled: contentUnlocked });
  const recentRows = recentReads.data?.data ?? [];
  const latestError = latestJournals.error
    ? toDashboardApiError(latestJournals.error)
    : null;
  const bookmarkError = bookmarks.error
    ? toDashboardApiError(bookmarks.error)
    : null;
  const latestRows = latestJournals.data?.data ?? [];
  const bookmarkRows = bookmarks.data?.data ?? [];

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
      <div className="grid gap-6">
        <Card className="!rounded-xl !border-[#d9e2ea] shadow-[0_10px_24px_rgba(15,23,42,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <Title level={2} className="!mb-0 !text-[24px] !text-[#123966]">
              Hi, {user?.name ?? "Dr. Adeyemi"}
            </Title>
            {contentUnlocked ? (
              <span className="rounded-full border border-[#43c6a8] bg-[#ecfffa] px-4 py-2 text-[12px] font-bold text-[#35a98e]">
                Verified professional
              </span>
            ) : (
              <span className="rounded-full border border-[#f0c36d] bg-[#fff8e8] px-4 py-2 text-[12px] font-bold text-[#a86b00]">
                {hcpVerificationStatus === "pending"
                  ? "Verification under review"
                  : hcpVerificationStatus === "rejected"
                    ? "Verification not approved"
                    : "Not verified"}
              </span>
            )}
          </div>
        </Card>

        {!contentUnlocked ? (
          <VerificationRequired status={hcpVerificationStatus} />
        ) : null}

        {contentUnlocked ? (
          <>
            <div className="grid gap-4 lg:grid-cols-2">
              <OverviewPanel title="Recently Read">
            {recentReads.isLoading ? (
              <Skeleton active paragraph={{ rows: 3 }} title={false} />
            ) : recentRows.length > 0 ? (
              <div className="grid max-h-[230px] gap-3 overflow-y-auto pr-1">
                {recentRows.map((read) => (
                  <Link key={read.journalId} to={`/hcp/journals/${read.journalId}`}>
                    <div className="rounded-md bg-[#f2f6fc] px-4 py-3">
                      <Text className="block text-[12px] font-bold text-[#123966]">
                        {read.title}
                      </Text>
                      <Text className="text-[11px] text-slate-500">
                        Read on{" "}
                        {new Intl.DateTimeFormat("en-GB", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        }).format(new Date(read.readAt))}
                      </Text>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <EmptyOverviewCard
                title="No Reading History Yet"
                description="Start exploring our library to find articles and educational materials."
                action={
                  <Link
                    to="/hcp/journals"
                    className="inline-flex items-center gap-2 text-[13px] font-bold text-[#b72b27]"
                  >
                    Browse The Library <ArrowRightOutlined />
                  </Link>
                }
              />
            )}
          </OverviewPanel>

              <OverviewPanel title="Saved for Later">
                {bookmarkError ? (
                  <Alert
                    type="error"
                    showIcon
                    message={bookmarkError.message}
                    action={
                      <Button
                        size="small"
                        onClick={() => void bookmarks.refetch()}
                      >
                        Retry
                      </Button>
                    }
                  />
                ) : bookmarks.isLoading ? (
                  <Skeleton active paragraph={{ rows: 3 }} title={false} />
                ) : bookmarkRows.length > 0 ? (
                  <div className="grid max-h-[230px] gap-3 overflow-y-auto pr-1">
                    {bookmarkRows.map((bookmark) => (
                      <BookmarkItem key={bookmark.id} bookmark={bookmark} />
                    ))}
                  </div>
                ) : (
                  <EmptyOverviewCard
                    title="No Bookmarks Yet"
                    description="Save content to find it here later."
                  />
                )}
              </OverviewPanel>
            </div>

            <OverviewPanel title="Latest Journals">
              <div className="mb-4 flex justify-end">
                <Link
                  to="/hcp/journals"
                  className="inline-flex items-center gap-2 text-[13px] font-bold text-[#b72b27]"
                >
                  View All
                  {latestJournals.data?.meta.total
                    ? ` (${latestJournals.data.meta.total})`
                    : ""}
                  <ArrowRightOutlined />
                </Link>
              </div>
              {latestError ? (
                <Alert
                  type="error"
                  showIcon
                  message={latestError.message}
                  action={
                    <Button
                      size="small"
                      onClick={() => void latestJournals.refetch()}
                    >
                      Retry
                    </Button>
                  }
                />
              ) : latestJournals.isLoading ? (
                <Skeleton active paragraph={{ rows: 5 }} />
              ) : latestRows.length > 0 ? (
                <div className="grid gap-4">
                  {latestRows.map((journal) => (
                    <CompactJournalItem key={journal.id} journal={journal} />
                  ))}
                </div>
              ) : (
                <EmptyOverviewCard
                  title="No Journals Available"
                  description="Published journals will appear here as soon as they are available."
                />
              )}
            </OverviewPanel>
          </>
        ) : null}
      </div>

      <Card className="!h-fit !rounded-xl !border-[#d9e2ea] shadow-[0_10px_24px_rgba(15,23,42,0.03)]">
        <Title level={4} className="!mb-4 !text-[16px] !text-[#123966]">
          Ask Medical Affairs
        </Title>
        <AskMedicalAffairsForm />
        <div className="mt-4 flex items-center gap-2 text-[12px] text-slate-500">
          {latestJournals.isFetching || bookmarks.isFetching ? (
            <LoadingOutlined />
          ) : (
            <FileTextOutlined />
          )}
          <span>Overview data syncs from HCP library and saved content.</span>
        </div>
      </Card>
    </div>
  );
}
