import { newsReviewStateSchema } from "@repo/shared-schema/v1";
import { useConfirm } from "../../components/confirm/ConfirmProvider";
import { Button } from "@repo/ui/button";
import { DeleteOutlined, EditOutlined, PlusOutlined } from "@ant-design/icons";
import {
  Alert,
  Avatar,
  Card,
  Input,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import type {
  NewsCategoryOptionDto,
  NewsListItemDto,
} from "@repo/shared-schema/v1";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { useAuthSession } from "../../hooks/useAuth";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { useNewsCategoryOptions } from "../../hooks/news-categories";
import {
  refreshAfterNewsMutation,
  useDeleteNews,
  useNewsList,
} from "../../hooks/news";
import {
  newsListQueryFromSearch,
  publicationColor,
  updateSearchParams,
  type NewsStatusFilter,
} from "./newsListHelpers";
import { imageResizerDimension } from "@repo/ui";
import { newsReviewLabel } from "./newsReviewSnapshot";

const { Paragraph, Text, Title } = Typography;

const FALLBACK_THUMBNAIL =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="40"><rect width="64" height="40" rx="4" fill="#e5e7eb"/><text x="50%" y="56%" font-size="16" text-anchor="middle" fill="#9ca3af">?</text></svg>',
  );

function NewsThumbnail({ url, title }: { url: string | null; title: string }) {
  const [failed, setFailed] = useState(false);
  const src =
    url && !failed ? imageResizerDimension(url, 300, "w") : FALLBACK_THUMBNAIL;

  return (
    <Avatar
      shape="square"
      size={58}
      src={src}
      alt={`${title} thumbnail`}
      className="!rounded-md"
      onError={() => {
        setFailed(true);
        return true;
      }}
    />
  );
}

function NewsActions({
  onDeleted,
  news,
  returnTo,
}: {
  onDeleted: (news: NewsListItemDto) => Promise<void>;
  news: NewsListItemDto;
  returnTo: string;
}) {
  const confirm = useConfirm();
  const { can } = useAuthSession();
  const deleteNews = useDeleteNews(news.id, news.revisionVersion);
  const isDeletingRef = useRef(false);
  const canEdit = can("news.update");
  const canDelete = can("news.delete") &&
    (news.publicationStatus !== "PUBLISHED" || can("news.publish"));

  const handleDelete = () => {
    if (!canDelete || isDeletingRef.current) return;

    void confirm({
      intent: "delete",
      title: `Delete ${news.title}?`,
      description:
        "This removes the news item from public publishing. This action cannot be undone.",
      confirmText: "Delete",
      onConfirm: async () => {
        try {
          isDeletingRef.current = true;
          await deleteNews.mutateAsync(undefined);
          await onDeleted(news);
        } catch (error) {
          const apiError = toDashboardApiError(error);
          message.error(apiError.message);
          throw error;
        } finally {
          isDeletingRef.current = false;
        }
      },
    });
  };

  return (
    <Space size={8}>
      {canEdit ? (
        <Link
          to={`/news/${news.id}/edit?returnTo=${encodeURIComponent(returnTo)}`}
          aria-label={`${news.reviewState === "SUBMITTED" && can("news.publish") ? "Review" : "Edit"} ${news.title}`}
          className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-brand-500 text-white hover:bg-brand-600 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <EditOutlined aria-hidden="true" />
        </Link>
      ) : null}
      {canDelete ? (
        <Button
          variant="danger"
          size="sm"
          shape="circle"
          className="font-sans !font-semibold text-body-sm disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
          icon={<DeleteOutlined />}
          disabled={isDeletingRef.current}
          loading={deleteNews.isLoading}
          onClick={handleDelete}
          aria-label={`Delete ${news.title}`}
        />
      ) : null}
    </Space>
  );
}

export function NewsListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { can } = useAuthSession();
  const returnTo = `${location.pathname}${location.search}`;
  const query = useMemo(
    () => newsListQueryFromSearch(searchParams),
    [searchParams],
  );
  const [searchValue, setSearchValue] = useState(query.q ?? "");
  const newsList = useNewsList(query);
  const categoryOptions = useNewsCategoryOptions(100);
  const apiError = newsList.error ? toDashboardApiError(newsList.error) : null;
  const categoryApiError = categoryOptions.error
    ? toDashboardApiError(categoryOptions.error)
    : null;
  const rows = newsList.data?.data ?? [];
  const total = newsList.data?.meta.total ?? 0;
  const isInitialLoading = newsList.isLoading && !newsList.data;
  const statusFilterValue: NewsStatusFilter = query.publicationStatus ?? "all";
  const hasFilters = Boolean(
    query.q || query.categoryId || query.publicationStatus || query.reviewState || query.createdFrom,
  );

  useEffect(() => {
    setSearchValue(query.q ?? "");
  }, [query.q]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const nextSearch = searchValue.trim();
      if ((query.q ?? "") === nextSearch) return;

      setSearchParams(
        updateSearchParams(searchParams, {
          q: nextSearch || undefined,
          page: "1",
        }),
      );
    }, 300);

    return () => window.clearTimeout(handle);
  }, [query.q, searchParams, searchValue, setSearchParams]);

  const setStatusFilter = (value: NewsStatusFilter) => {
    setSearchParams(
      updateSearchParams(searchParams, {
        publicationStatus: value === "all" ? undefined : value,
        page: "1",
      }),
    );
  };

  const setCategoryFilter = (value: string | undefined) => {
    setSearchParams(
      updateSearchParams(searchParams, {
        categoryId: value,
        page: "1",
      }),
    );
  };

  const handleNewsDeleted = async (news: NewsListItemDto) => {
    const currentPage = query.page ?? 1;
    const shouldMoveToPreviousPage = rows.length === 1 && currentPage > 1;

    if (shouldMoveToPreviousPage) {
      setSearchParams(
        updateSearchParams(searchParams, {
          page: String(currentPage - 1),
        }),
      );
    }

    message.success(`${news.title} deleted.`);
    await refreshAfterNewsMutation(queryClient, {
      newsId: news.id,
      removeDetail: true,
    }).catch(() => {
      message.warning(
        "News deleted. Refresh the list if the row is still visible.",
      );
    });
  };

  const categoryFilterOptions = [
    { value: "all", label: "All Categories" },
    ...((categoryOptions.data?.data ?? []) as NewsCategoryOptionDto[]).map(
      (category) => ({
        value: category.id,
        label: category.name,
      }),
    ),
  ];

  const columns: ColumnsType<NewsListItemDto> = [
    {
      title: "No",
      key: "number",
      align: "center",
      render: (_value, _record, index) =>
        ((query.page ?? 1) - 1) * (query.pageSize ?? 20) + index + 1,
    },
    {
      title: "Thumbnail",
      dataIndex: "thumbnailUrl",
      key: "thumbnailUrl",
      render: (thumbnailUrl, record) => (
        <NewsThumbnail url={thumbnailUrl} title={record.title} />
      ),
    },
    {
      title: "Title",
      dataIndex: "title",
      key: "title",
      render: (title: string) => (
        <Text
          strong
          className="block whitespace-normal break-words text-[13px] leading-5 text-[#1f2937] [overflow-wrap:anywhere]"
        >
          {title}
        </Text>
      ),
    },
    {
      title: "Category",
      dataIndex: "category",
      key: "category",
      render: (category: NewsListItemDto["category"]) =>
        category?.name ?? "Uncategorized",
    },
    {
      title: "Author",
      // Secondary on laptops: hidden below 1280px so the table fits (QA #46).
      responsive: ["xl"],
      dataIndex: "author",
      key: "author",
      render: (author: string | null) => author ?? "-",
    },
    {
      title: "Status / review",
      dataIndex: "publicationStatus",
      key: "publicationStatus",
      render: (status: "DRAFT" | "PUBLISHED", news) => (
        <div className="grid gap-1">
          <span><Tag color={publicationColor(status)}>{status === "PUBLISHED" ? "Published" : "Not public"}</Tag></span>
          {news.scheduledRelease?.state === "PENDING" ? <div className="grid gap-1 text-caption break-words">
            <span><Tag>Pending release · r{news.scheduledRelease.version}</Tag></span>
            <span>Editor: {news.scheduledRelease.approvingEditor ?? "Former editor"}</span>
            <span>Decision: {news.scheduledRelease.approvedAt}</span>
            <span>Release: {news.scheduledRelease.scheduledFor} ({news.scheduledRelease.sourceTimeZone})</span>
          </div> : null}
          {news.reviewState ? <span className="text-xs break-words" aria-label="Review status">
            {newsReviewLabel[news.reviewState]}{news.revisionVersion ? ` · r${news.revisionVersion}` : ""}
          </span> : null}
        </div>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      render: (_value, news) => (
        <NewsActions
          onDeleted={handleNewsDeleted}
          news={news}
          returnTo={returnTo}
        />
      ),
    },
  ];

  const emptyDescription = hasFilters
    ? "No news items match the current search or filters."
    : "Create your first news and insight article.";

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Title level={2} className="!mb-1 !text-[#06396b]">
            News &amp; Insight
          </Title>
          <Paragraph className="!mb-0 text-slate-500">
            Manage news, articles, and insights for public publishing.
          </Paragraph>
        </div>
      </div>

      <Card className="!rounded-xl !border-0">
        {apiError ? (
          <Alert
            type="error"
            showIcon
            className="!mb-4"
            message={apiError.message}
            action={
              <Button
                variant="outline"
                size="md"
                shape="round"
                className="font-sans !font-semibold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                onClick={() => void newsList.refetch()}
              >
                Retry
              </Button>
            }
          />
        ) : null}
        {categoryOptions.isError ? (
          <Alert
            type="warning"
            showIcon
            className="!mb-4"
            message={
              categoryApiError?.message ?? "Unable to load category filters."
            }
          />
        ) : null}

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-wrap gap-3">
            <Input.Search
              allowClear
              className="max-w-[420px]"
              placeholder="Search by title"
              value={searchValue}
              onChange={(event) => setSearchValue(event.target.value)}
            />
            <Select
              aria-label="Category (working or live)"
              className="min-w-[180px]"
              loading={categoryOptions.isLoading}
              value={query.categoryId ?? "all"}
              options={categoryFilterOptions}
              onChange={(value) =>
                setCategoryFilter(value === "all" ? undefined : value)
              }
            />
            <Select
              className="min-w-[150px]"
              value={statusFilterValue}
              onChange={setStatusFilter}
              options={[
                { value: "all", label: "All Status" },
                { value: "PUBLISHED", label: "Published" },
                { value: "DRAFT", label: "Draft" },
              ]}
            />
            <Select
              aria-label="Review state"
              className="min-w-[160px]"
              value={query.reviewState ?? "all"}
              onChange={(value) => setSearchParams(updateSearchParams(searchParams, {
                reviewState: value === "all" ? undefined : value,
                page: "1",
              }))}
              options={[
                { value: "all", label: "All review states" },
                ...newsReviewStateSchema.options.map((state) => ({
                  value: state,
                  label: `${newsReviewLabel[state]} (${newsList.data?.meta.reviewCounts?.[state] ?? 0})`,
                })),
              ]}
            />
          </div>
          {can("news.create") ? (
            <Link to={`/news/create?returnTo=${encodeURIComponent(returnTo)}`}>
              <Button
                variant="outline"
                size="md"
                shape="round"
                className="font-sans text-body-md !px-4 hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !rounded-full !border-[#b82a24] !bg-[#b82a24] !font-semibold !text-white"
                icon={<PlusOutlined />}
              >
                Add Data
              </Button>
            </Link>
          ) : null}
        </div>

        {query.categoryId && <p className="mb-3 text-body-sm text-gray-secondaryText">Showing stories with this section in their working or approved live revision.</p>}
        {query.createdFrom && (
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span>Articles created since {new Date(query.createdFrom).toLocaleDateString()}</span>
            <Button variant="outline" size="sm" onClick={() => setSearchParams(updateSearchParams(searchParams, { createdFrom: undefined, page: "1" }))}>
              Clear creation date
            </Button>
          </div>
        )}
        <ResponsiveTable
          className="[&_.ant-table-tbody>tr>td]:!font-sans [&_.ant-table-tbody>tr>td]:!text-[14px] [&_.ant-table-tbody>tr>td]:!font-normal [&_.ant-table-tbody>tr>td_.ant-typography]:!font-sans [&_.ant-table-tbody>tr>td_.ant-typography]:!text-[14px] [&_.ant-table-tbody>tr>td_.ant-typography]:!font-normal"
          rowKey="id"
          columns={columns}
          dataSource={rows}
          loading={isInitialLoading}
          size="middle"
          pagination={{
            current: query.page,
            pageSize: query.pageSize,
            total,
            showSizeChanger: false,
            showTotal: (count) => `Showing ${rows.length} of ${count} data`,
            onChange: (page) => {
              setSearchParams(
                updateSearchParams(searchParams, { page: String(page) }),
              );
            },
          }}
          locale={{ emptyText: emptyDescription }}
        />
      </Card>
    </div>
  );
}
