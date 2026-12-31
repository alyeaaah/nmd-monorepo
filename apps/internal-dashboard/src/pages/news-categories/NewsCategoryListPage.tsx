import { CategoryRetirementAlert, categoryRetirementConflict, type CategoryRetirementConflict } from "./CategoryRetirementAlert";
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
import type { NewsCategoryDto } from "@repo/shared-schema";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { useAuthSession } from "../../hooks/useAuth";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  refreshAfterNewsCategoryMutation,
  useDeleteNewsCategory,
  useNewsCategoryList,
} from "../../hooks/news-categories";
import {
  newsCategoryListQueryFromSearch,
  updateSearchParams,
  type NewsCategoryStatusFilter,
} from "./newsCategoryListHelpers";

const { Paragraph, Title } = Typography;

function NewsCategoryActions({
  onDeleted,
  category,
  returnTo,
  onConflict,
}: {
  onDeleted: (category: NewsCategoryDto) => Promise<void>;
  category: NewsCategoryDto;
  returnTo: string;
  onConflict: (conflict: CategoryRetirementConflict | null) => void;
}) {
  const confirm = useConfirm();
  const { can } = useAuthSession();
  const deleteCategory = useDeleteNewsCategory(category.id);
  const isDeletingRef = useRef(false);
  const canEdit = can("news_categories.update");
  const canDelete = can("news_categories.delete");

  const handleDelete = async () => {
    if (!canDelete || isDeletingRef.current) return;
    isDeletingRef.current = true;
    try {
      if (await confirm({
        intent: "delete",
        title: `Delete ${category.name}?`,
        description: "This removes an unused news category. Stories must be reassigned first.",
        confirmText: "Delete",
      }) === null) return;
      onConflict(null);
      await deleteCategory.mutateAsync(undefined);
      await onDeleted(category);
    } catch (error) {
      const conflict = categoryRetirementConflict(error);
      if (conflict) onConflict(conflict);
      else message.error(toDashboardApiError(error).message);
    } finally {
      isDeletingRef.current = false;
    }
  };

  return (
    <Space size={8}>
      {canEdit ? (
        <Link
          to={`/news-categories/${category.id}/edit?returnTo=${encodeURIComponent(returnTo)}`}
          aria-label={`Edit ${category.name}`}
        >
          <Button
            variant="primary"
            size="sm"
            shape="round"
            className="font-sans !font-semibold text-body-sm !px-4 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
            icon={<EditOutlined />}
          >
            Edit
          </Button>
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
          loading={deleteCategory.isLoading}
          onClick={handleDelete}
          aria-label={`Delete ${category.name}`}
        />
      ) : null}
    </Space>
  );
}

export function NewsCategoryListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const { can } = useAuthSession();
  const queryClient = useQueryClient();
  const returnTo = `${location.pathname}${location.search}`;
  const query = useMemo(
    () => newsCategoryListQueryFromSearch(searchParams),
    [searchParams],
  );
  const [searchValue, setSearchValue] = useState(query.q ?? "");
  const [retirementConflict, setRetirementConflict] = useState<CategoryRetirementConflict | null>(null);
  const categories = useNewsCategoryList(query);
  const apiError = categories.error
    ? toDashboardApiError(categories.error)
    : null;
  const rows = categories.data?.data ?? [];
  const total = categories.data?.meta.total ?? 0;
  const isInitialLoading = categories.isLoading && !categories.data;
  const statusFilterValue: NewsCategoryStatusFilter =
    query.status === undefined ? "all" : query.status ? "true" : "false";
  const hasFilters = Boolean(query.q || query.status !== undefined);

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

  const setStatusFilter = (value: NewsCategoryStatusFilter) => {
    setSearchParams(
      updateSearchParams(searchParams, {
        status: value === "all" ? undefined : value,
        page: "1",
      }),
    );
  };

  const retry = () => {
    void categories.refetch();
  };

  const handleCategoryDeleted = async (category: NewsCategoryDto) => {
    const currentPage = query.page ?? 1;
    const currentRows = categories.data?.data ?? [];
    const shouldMoveToPreviousPage =
      currentRows.length === 1 && currentPage > 1;

    if (shouldMoveToPreviousPage) {
      setSearchParams(
        updateSearchParams(searchParams, {
          page: String(currentPage - 1),
        }),
      );
    }

    message.success(`${category.name} deleted.`);
    await refreshAfterNewsCategoryMutation(queryClient, {
      categoryId: category.id,
      removeDetail: true,
    }).catch(() => {
      message.warning(
        "Category deleted. Refresh the list if the row is still visible.",
      );
    });
  };

  const columns: ColumnsType<NewsCategoryDto> = [
    {
      title: "Category Name",
      dataIndex: "name",
      key: "name",
      render: (name: string) => <strong>{name}</strong>,
    },
    {
      title: "Description",
      dataIndex: "description",
      key: "description",
      render: (description) => description ?? "-",
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      render: (status: boolean) => (
        <Tag color={status ? "success" : "error"}>
          {status ? "Active" : "Inactive"}
        </Tag>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      render: (_value, category) => (
        <NewsCategoryActions
          onDeleted={handleCategoryDeleted}
          category={category}
          returnTo={returnTo}
          onConflict={setRetirementConflict}
        />
      ),
    },
  ];

  const emptyDescription = hasFilters
    ? "No news categories match the current search or status filter."
    : "No news categories have been created yet.";

  return (
    <div className="grid gap-5">
      <div>
        <Title level={2} className="!mb-1 !text-[#06396b]">
          News &amp; Insight Categories
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Manage categories for news and insights.
        </Paragraph>
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-3">
            <Input.Search
              allowClear
              className="w-[min(100%,360px)]"
              value={searchValue}
              placeholder="Search by category name"
              onChange={(event) => setSearchValue(event.target.value)}
              onSearch={(value) => setSearchValue(value)}
            />
            <Select
              className="w-[160px]"
              value={statusFilterValue}
              options={[
                { value: "all", label: "All Status" },
                { value: "true", label: "Active" },
                { value: "false", label: "Inactive" },
              ]}
              onChange={setStatusFilter}
            />
          </div>
          {can("news_categories.create") ? (
            <Link
              to={`/news-categories/create?returnTo=${encodeURIComponent(returnTo)}`}
            >
              <Button
                variant="primary"
                size="md"
                shape="round"
                className="font-sans !font-semibold text-body-md !px-4 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                icon={<PlusOutlined />}
              >
                Add Category
              </Button>
            </Link>
          ) : null}
        </div>

        <div className="mb-3 text-sm text-slate-500">
          {categories.isFetching && !isInitialLoading
            ? "Refreshing categories..."
            : `Showing ${rows.length} of ${total} categories`}
        </div>

        {retirementConflict ? <div className="mb-4"><CategoryRetirementAlert conflict={retirementConflict} /></div> : null}
        {categories.isError ? (
          <Alert
            className="mb-4"
            type="error"
            showIcon
            message={apiError?.message ?? "Unable to load news categories."}
            action={
              <Button
                variant="outline"
                size="md"
                shape="round"
                className="font-sans !font-semibold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                onClick={retry}
              >
                Retry
              </Button>
            }
          />
        ) : null}

        <ResponsiveTable
          className="[&_.ant-table-tbody>tr>td]:!font-sans [&_.ant-table-tbody>tr>td]:!text-[14px] [&_.ant-table-tbody>tr>td]:!font-normal [&_.ant-table-tbody>tr>td_.ant-typography]:!font-sans [&_.ant-table-tbody>tr>td_.ant-typography]:!text-[14px] [&_.ant-table-tbody>tr>td_.ant-typography]:!font-normal"
          rowKey="id"
          columns={columns}
          dataSource={categories.isError ? [] : rows}
          loading={isInitialLoading}
          locale={{ emptyText: emptyDescription }}
          pagination={{
            current: categories.data?.meta.page ?? query.page,
            pageSize: categories.data?.meta.pageSize ?? query.pageSize,
            total,
            showSizeChanger: true,
            showTotal: (count, range) =>
              count === 0
                ? "No categories"
                : `${range[0]}-${range[1]} of ${count} categories`,
            onChange: (page, pageSize) => {
              setSearchParams(
                updateSearchParams(searchParams, {
                  page: String(page),
                  pageSize: String(pageSize),
                }),
              );
            },
          }}
        />
      </Card>
    </div>
  );
}
