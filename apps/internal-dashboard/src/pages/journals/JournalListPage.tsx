import { useConfirm } from "../../components/confirm/ConfirmProvider";
import { Button } from "@repo/ui/button";
import { DeleteOutlined, EditOutlined, PlusOutlined } from "@ant-design/icons";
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
import type { JournalListItemDto } from "@repo/shared-schema/v1";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { useAuthSession } from "../../hooks/useAuth";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { useJournalCategoryOptions } from "../../hooks/journal-categories";
import {
  refreshAfterJournalMutation,
  useDeleteJournal,
  useJournalList,
} from "../../hooks/journals";
import {
  journalAccessTypeLabel,
  journalListQueryFromSearch,
  journalStatusColor,
  updateSearchParams,
  type JournalStatusFilter,
} from "./journalListHelpers";

const { Paragraph, Text, Title } = Typography;

export function JournalListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { can } = useAuthSession();
  const returnTo = `${location.pathname}${location.search}`;
  const query = useMemo(
    () => journalListQueryFromSearch(searchParams),
    [searchParams],
  );
  const [searchValue, setSearchValue] = useState(query.q ?? "");
  const journalList = useJournalList(query);
  const categoryOptions = useJournalCategoryOptions(100);
  const apiError = journalList.error
    ? toDashboardApiError(journalList.error)
    : null;
  const categoryApiError = categoryOptions.error
    ? toDashboardApiError(categoryOptions.error)
    : null;
  const rows = journalList.data?.data ?? [];
  const total = journalList.data?.meta.total ?? 0;
  const isInitialLoading = journalList.isLoading && !journalList.data;
  const statusFilterValue: JournalStatusFilter =
    query.publicationStatus ?? "all";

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

  const handleJournalDeleted = async (journal: JournalListItemDto) => {
    const currentPage = query.page ?? 1;
    const shouldMoveToPreviousPage = rows.length === 1 && currentPage > 1;

    if (shouldMoveToPreviousPage) {
      setSearchParams(
        updateSearchParams(searchParams, {
          page: String(currentPage - 1),
        }),
      );
    }

    message.success(`${journal.title} deleted.`);
    await refreshAfterJournalMutation(queryClient, {
      journalId: journal.id,
      removeDetail: true,
    }).catch(() => {
      message.warning(
        "Journal deleted. Refresh the list if the row is still visible.",
      );
    });
  };

  const categoryFilterOptions = [
    { value: "all", label: "All Categories" },
    ...(
      (categoryOptions.data?.data ?? []) as { id: string; name: string }[]
    ).map((category) => ({
      value: category.id,
      label: category.name,
    })),
  ];

  const columns: ColumnsType<JournalListItemDto> = [
    {
      title: "NO",
      key: "number",
      width: 70,
      align: "center",
      render: (_value, _record, index) =>
        ((query.page ?? 1) - 1) * (query.pageSize ?? 10) + index + 1,
    },
    {
      title: "TITLE",
      dataIndex: "title",
      key: "title",
      width: 320,
      render: (title: string) => (
        <Text
          strong
          className="block whitespace-normal break-words text-[14px] leading-5 text-[#111827] "
        >
          {title}
        </Text>
      ),
    },
    {
      title: "CATEGORY",
      dataIndex: "category",
      key: "category",
      width: 210,
      render: (category: JournalListItemDto["category"]) =>
        category?.name ?? "-",
    },
    {
      title: "ACCESS TYPE",
      dataIndex: "accessType",
      key: "accessType",
      width: 210,
      render: (accessType: JournalListItemDto["accessType"]) =>
        journalAccessTypeLabel(accessType),
    },
    {
      title: "CONTENT OWNER",
      dataIndex: "contentOwner",
      key: "contentOwner",
      width: 220,
      render: (owner: string | null) => owner ?? "-",
    },
    {
      title: "STATUS",
      dataIndex: "publicationStatus",
      key: "publicationStatus",
      width: 140,
      render: (status: "DRAFT" | "PUBLISHED") => (
        <Tag
          className="!rounded-full !px-4 !py-1"
          color={journalStatusColor(status)}
        >
          {status === "PUBLISHED" ? "Published" : "Draft"}
        </Tag>
      ),
    },
    {
      title: "ACTIONS",
      key: "actions",
      width: 130,
      align: "center",
      render: (_value, journal) => (
        <JournalActions
          journal={journal}
          returnTo={returnTo}
          onDeleted={handleJournalDeleted}
        />
      ),
    },
  ];

  return (
    <div className="grid gap-6">
      <div>
        <Title level={2} className="!mb-1 !text-[#06396b]">
          Journal Library
        </Title>
        <Paragraph className="!mb-0 text-[16px] text-slate-500">
          Manage scientific journals, articles, and publications for HCP access.
        </Paragraph>
      </div>

      <Card className="!rounded-2xl !border-[#dfe7ef]">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 flex-1 flex-wrap gap-3">
            <Input.Search
              allowClear
              className="max-w-[520px]"
              placeholder="Search by title"
              value={searchValue}
              onChange={(event) => setSearchValue(event.target.value)}
            />
            <Select
              className="min-w-[180px]"
              value={query.categoryId ?? "all"}
              options={categoryFilterOptions}
              onChange={(value) =>
                setSearchParams(
                  updateSearchParams(searchParams, {
                    categoryId: value === "all" ? undefined : value,
                    page: "1",
                  }),
                )
              }
            />
            <Select
              className="min-w-[150px]"
              value={statusFilterValue}
              options={[
                { value: "all", label: "All Status" },
                { value: "PUBLISHED", label: "Published" },
                { value: "DRAFT", label: "Draft" },
              ]}
              onChange={(value: JournalStatusFilter) =>
                setSearchParams(
                  updateSearchParams(searchParams, {
                    publicationStatus: value === "all" ? undefined : value,
                    page: "1",
                  }),
                )
              }
            />
          </div>
          {can("journals.create") ? (
            <Link
              to={`/journals/create?returnTo=${encodeURIComponent(returnTo)}`}
            >
              <Button
                variant="outline"
                size="md"
                shape="round"
                className="hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !rounded-full !border-[#b82a24] !bg-[#b82a24] !px-8 !font-semibold !text-white"
                icon={<PlusOutlined />}
              >
                Add Data
              </Button>
            </Link>
          ) : null}
        </div>

        {apiError ? (
          <Alert
            type="error"
            showIcon
            message={apiError.message}
            className="!mb-4 !rounded-2xl"
          />
        ) : null}

        <ResponsiveTable
          className="[&_.ant-table-thead>tr>th]:!font-display [&_.ant-table-thead>tr>th]:!text-[13px] [&_.ant-table-thead>tr>th]:!font-bold [&_.ant-table-tbody>tr>td]:!font-sans [&_.ant-table-tbody>tr>td]:!text-[14px] [&_.ant-table-tbody>tr>td]:!font-normal [&_.ant-table-tbody>tr>td_.ant-typography]:!font-sans [&_.ant-table-tbody>tr>td_.ant-typography]:!text-[14px] [&_.ant-table-tbody>tr>td_.ant-typography]:!font-normal"
          rowKey="id"
          columns={columns}
          dataSource={rows}
          scroll={{ x: "max-content" }}
          loading={journalList.isFetching || isInitialLoading}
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
        />
      </Card>
    </div>
  );
}

function JournalActions({
  journal,
  returnTo,
  onDeleted,
}: {
  journal: JournalListItemDto;
  returnTo: string;
  onDeleted: (journal: JournalListItemDto) => Promise<void>;
}) {
  const confirm = useConfirm();
  const { can } = useAuthSession();
  const deleteJournal = useDeleteJournal(journal.id);
  const isDeletingRef = useRef(false);
  const canEdit = can("journals.update");
  const canDelete = can("journals.delete");

  const handleDelete = () => {
    if (!canDelete || isDeletingRef.current) return;

    void confirm({
      intent: "delete",
      title: `Delete ${journal.title}?`,
      description:
        "This removes the journal from the library. This action cannot be undone.",
      confirmText: "Delete",
      onConfirm: async () => {
        try {
          isDeletingRef.current = true;
          await deleteJournal.mutateAsync(undefined);
          await onDeleted(journal);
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
          to={`/journals/${journal.id}/edit?returnTo=${encodeURIComponent(
            returnTo,
          )}`}
          aria-label={`Edit ${journal.title}`}
        >
          <Button
            variant="outline"
            size="md"
            shape="circle"
            className="font-sans !font-bold text-body-sm text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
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
          loading={deleteJournal.isLoading}
          onClick={handleDelete}
          aria-label={`Delete ${journal.title}`}
        />
      ) : null}
    </Space>
  );
}
