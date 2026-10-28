import { useConfirm } from "../../components/confirm/ConfirmProvider";
import { Button } from "@repo/ui/button";
import {
  DeleteOutlined,
  EditOutlined,
  FileTextOutlined,
  PlusOutlined,
  SearchOutlined,
  VideoCameraOutlined,
} from "@ant-design/icons";
import {
  Alert,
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
import type { PremiumContentListItemDto } from "@repo/shared-schema/v1";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { useAuthSession } from "../../hooks/useAuth";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  refreshAfterPremiumContentMutation,
  useDeletePremiumContent,
  usePremiumContentList,
} from "../../hooks/premium-contents";
import {
  contentTypeLabel,
  premiumContentListQueryFromSearch,
  publicationColor,
  updateSearchParams,
  type PremiumContentStatusFilter,
  type PremiumContentTypeFilter,
} from "./premiumContentListHelpers";

const { Paragraph, Text, Title } = Typography;

function PremiumContentTypeTag({ type }: { type: "ARTICLE" | "VIDEO" }) {
  const isArticle = type === "ARTICLE";
  return (
    <Tag
      icon={isArticle ? <FileTextOutlined /> : <VideoCameraOutlined />}
      className={
        isArticle
          ? "!rounded-md !border-0 !bg-[#f1e7ff] !px-3 !py-1 !font-semibold !text-[#6d28d9]"
          : "!rounded-md !border-0 !bg-[#dcfdf7] !px-3 !py-1 !font-semibold !text-[#047c75]"
      }
    >
      {contentTypeLabel(type)}
    </Tag>
  );
}

function PremiumContentActions({
  onDeleted,
  premiumContent,
  returnTo,
}: {
  onDeleted: (premiumContent: PremiumContentListItemDto) => Promise<void>;
  premiumContent: PremiumContentListItemDto;
  returnTo: string;
}) {
  const confirm = useConfirm();
  const { can } = useAuthSession();
  const deletePremiumContent = useDeletePremiumContent(premiumContent.id);
  const isDeletingRef = useRef(false);
  const canEdit = can("premium_content.update");
  const canDelete = can("premium_content.delete");

  const handleDelete = () => {
    if (!canDelete || isDeletingRef.current) return;

    void confirm({
      intent: "delete",
      title: `Delete ${premiumContent.title}?`,
      description:
        "This removes the premium content from publishing. This action cannot be undone.",
      confirmText: "Delete",
      onConfirm: async () => {
        try {
          isDeletingRef.current = true;
          await deletePremiumContent.mutateAsync(undefined);
          await onDeleted(premiumContent);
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
          to={`/premium-content/${premiumContent.id}/edit?returnTo=${encodeURIComponent(returnTo)}`}
          aria-label={`Edit ${premiumContent.title}`}
        >
          <Button
            variant="primary"
            size="md"
            shape="circle"
            className="font-sans !font-bold text-body-sm disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
            icon={<EditOutlined />}
          />
        </Link>
      ) : null}
      {canDelete ? (
        <Button
          variant="danger"
          size="md"
          shape="circle"
          className="font-sans !font-bold text-body-sm disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
          icon={<DeleteOutlined />}
          disabled={isDeletingRef.current}
          loading={deletePremiumContent.isLoading}
          onClick={handleDelete}
          aria-label={`Delete ${premiumContent.title}`}
        />
      ) : null}
    </Space>
  );
}

export function PremiumContentListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { can } = useAuthSession();
  const returnTo = `${location.pathname}${location.search}`;
  const query = useMemo(
    () => premiumContentListQueryFromSearch(searchParams),
    [searchParams],
  );
  const [searchValue, setSearchValue] = useState(query.q ?? "");
  const premiumContentList = usePremiumContentList(query);
  const apiError = premiumContentList.error
    ? toDashboardApiError(premiumContentList.error)
    : null;
  const rows = premiumContentList.data?.data ?? [];
  const total = premiumContentList.data?.meta.total ?? 0;
  const isInitialLoading =
    premiumContentList.isLoading && !premiumContentList.data;
  const typeFilterValue: PremiumContentTypeFilter = query.type ?? "all";
  const statusFilterValue: PremiumContentStatusFilter =
    query.publicationStatus ?? "all";
  const hasFilters = Boolean(query.q || query.type || query.publicationStatus);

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

  const setTypeFilter = (value: PremiumContentTypeFilter) => {
    setSearchParams(
      updateSearchParams(searchParams, {
        type: value === "all" ? undefined : value,
        page: "1",
      }),
    );
  };

  const setStatusFilter = (value: PremiumContentStatusFilter) => {
    setSearchParams(
      updateSearchParams(searchParams, {
        publicationStatus: value === "all" ? undefined : value,
        page: "1",
      }),
    );
  };

  const handlePremiumContentDeleted = async (
    premiumContent: PremiumContentListItemDto,
  ) => {
    const currentPage = query.page ?? 1;
    const shouldMoveToPreviousPage = rows.length === 1 && currentPage > 1;

    if (shouldMoveToPreviousPage) {
      setSearchParams(
        updateSearchParams(searchParams, {
          page: String(currentPage - 1),
        }),
      );
    }

    message.success(`${premiumContent.title} deleted.`);
    await refreshAfterPremiumContentMutation(queryClient, {
      premiumContentId: premiumContent.id,
      removeDetail: true,
    }).catch(() => {
      message.warning(
        "Premium content deleted. Refresh the list if the row is still visible.",
      );
    });
  };

  const columns: ColumnsType<PremiumContentListItemDto> = [
    {
      title: "No",
      key: "number",
      width: 64,
      align: "center",
      render: (_value, _record, index) =>
        ((query.page ?? 1) - 1) * (query.pageSize ?? 20) + index + 1,
    },
    {
      title: "Type",
      dataIndex: "type",
      key: "type",
      width: 150,
      render: (type: "ARTICLE" | "VIDEO") => (
        <PremiumContentTypeTag type={type} />
      ),
    },
    {
      title: "Title",
      dataIndex: "title",
      key: "title",
      width: 320,
      render: (title: string) => (
        <Text
          strong
          className="block whitespace-normal break-words text-[13px] leading-5 text-[#111827] "
        >
          {title}
        </Text>
      ),
    },
    {
      title: "Author",
      dataIndex: "author",
      key: "author",
      width: 210,
      render: (author: string | null) => author ?? "-",
    },
    {
      title: "Status",
      dataIndex: "publicationStatus",
      key: "publicationStatus",
      width: 150,
      render: (status: "DRAFT" | "PUBLISHED") => (
        <Tag
          color={publicationColor(status)}
          className="!rounded-full !border-0 !px-3 !py-1 !font-semibold"
        >
          {status === "PUBLISHED" ? "Published" : "Draft"}
        </Tag>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      width: 130,
      render: (_value, premiumContent) => (
        <PremiumContentActions
          onDeleted={handlePremiumContentDeleted}
          premiumContent={premiumContent}
          returnTo={returnTo}
        />
      ),
    },
  ];

  const emptyDescription = hasFilters
    ? "No premium content matches the current search or filters."
    : "Create your first premium content item.";

  return (
    <div className="grid gap-6">
      <div>
        <Title level={2} className="!mb-2 !text-[#06396b]">
          Premium Content Management
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Manage advanced medical articles, surgical videos, clinical
          guidelines, and high-tier pharmaceutical insights.
        </Paragraph>
      </div>

      <Card className="!rounded-xl !border-[#d9e2ea]">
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
                className="font-sans !font-bold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                onClick={() => void premiumContentList.refetch()}
              >
                Retry
              </Button>
            }
          />
        ) : null}

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-wrap gap-3">
            <Input
              allowClear
              className="max-w-[420px]"
              prefix={<SearchOutlined className="text-slate-400" />}
              placeholder="Search by title"
              value={searchValue}
              onChange={(event) => setSearchValue(event.target.value)}
            />
            <Select
              className="min-w-[160px]"
              value={typeFilterValue}
              onChange={setTypeFilter}
              options={[
                { value: "all", label: "All Types" },
                { value: "ARTICLE", label: "Article" },
                { value: "VIDEO", label: "Video" },
              ]}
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
          </div>
          {can("premium_content.create") ? (
            <Link
              to={`/premium-content/create?returnTo=${encodeURIComponent(returnTo)}`}
            >
              <Button
                variant="outline"
                size="md"
                shape="round"
                className="font-sans text-body-md hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100  !rounded-full !border-[#b82a24] !bg-[#b82a24] !px-6 !font-semibold !text-white"
                icon={<PlusOutlined />}
              >
                Add Data
              </Button>
            </Link>
          ) : null}
        </div>

        <ResponsiveTable
          className="[&_.ant-table-thead>tr>th]:!font-display [&_.ant-table-thead>tr>th]:!text-[13px] [&_.ant-table-thead>tr>th]:!font-bold [&_.ant-table-tbody>tr>td]:!font-sans [&_.ant-table-tbody>tr>td]:!text-[14px] [&_.ant-table-tbody>tr>td]:!font-normal [&_.ant-table-tbody>tr>td_.ant-typography]:!font-sans [&_.ant-table-tbody>tr>td_.ant-typography]:!text-[14px] [&_.ant-table-tbody>tr>td_.ant-typography]:!font-normal"
          rowKey="id"
          columns={columns}
          dataSource={rows}
          scroll={{ x: "max-content" }}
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
