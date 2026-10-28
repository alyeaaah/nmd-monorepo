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
import type { RoleDto, RoleListQuery } from "@repo/shared-schema/v1/roles";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { useAuthSession } from "../../hooks/useAuth";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  refreshAfterRoleMutation,
  useDeleteRole,
  useRoleList,
} from "../../hooks/roles";

const { Paragraph, Title } = Typography;

function roleListQueryFromSearch(
  searchParams: URLSearchParams,
): Partial<RoleListQuery> {
  const page = Number(searchParams.get("page") ?? "1");
  const pageSize = Number(searchParams.get("pageSize") ?? "10");
  const status = searchParams.get("isActive");
  const q = searchParams.get("q")?.trim();

  return {
    page: Number.isFinite(page) && page > 0 ? page : 1,
    pageSize: Number.isFinite(pageSize) && pageSize > 0 ? pageSize : 10,
    ...(q ? { q } : {}),
    ...(status === "true"
      ? { isActive: true }
      : status === "false"
        ? { isActive: false }
        : {}),
  };
}

function updateSearchParams(
  searchParams: URLSearchParams,
  changes: Record<string, string | undefined>,
) {
  const next = new URLSearchParams(searchParams);
  Object.entries(changes).forEach(([key, value]) => {
    if (value === undefined || value === "") {
      next.delete(key);
    } else {
      next.set(key, value);
    }
  });
  return next;
}

function RoleActions({
  onDeleted,
  role,
  returnTo,
}: {
  onDeleted: (role: RoleDto) => Promise<void>;
  role: RoleDto;
  returnTo: string;
}) {
  const confirm = useConfirm();
  const { can } = useAuthSession();
  const deleteRole = useDeleteRole(role.id);
  const isDeletingRef = useRef(false);
  const canEdit = can("roles.update") && !role.isSystem;
  console.log(
    "-->",
    can("roles.update"),
    "isSystem:",
    role.isSystem,
    "canEdit:",
    can("roles.update") && !role.isSystem,
  );
  console.log(
    "canEdit ->",
    canEdit,
    "can('roles.update'):",
    can("roles.update"),
    "role.isSystem:",
    role.isSystem,
  );
  const canDelete = can("roles.delete");

  const handleDelete = () => {
    if (!canDelete || role.isSystem || isDeletingRef.current) return;

    void confirm({
      intent: "delete",
      title: `Delete ${role.label}?`,
      description:
        "Only unassigned custom roles can be deleted. This action cannot be undone.",
      confirmText: "Delete",
      onConfirm: async () => {
        try {
          isDeletingRef.current = true;
          await deleteRole.mutateAsync(undefined);
          await onDeleted(role);
        } catch (error) {
          const apiError = toDashboardApiError(error);
          message.error(apiError.message);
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
          to={`/roles/${role.id}/edit?returnTo=${encodeURIComponent(returnTo)}`}
          aria-label={`Edit ${role.label}`}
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
          disabled={role.isSystem || isDeletingRef.current}
          loading={deleteRole.isLoading}
          onClick={handleDelete}
          aria-label={`Delete ${role.label}`}
        />
      ) : null}
    </Space>
  );
}

export function RoleListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const { can } = useAuthSession();
  const queryClient = useQueryClient();
  const returnTo = `${location.pathname}${location.search}`;
  const query = useMemo(
    () => roleListQueryFromSearch(searchParams),
    [searchParams],
  );
  const [searchValue, setSearchValue] = useState(query.q ?? "");
  const roles = useRoleList(query);
  const apiError = roles.error ? toDashboardApiError(roles.error) : null;
  const hasFilters = Boolean(query.q || query.isActive !== undefined);
  const statusFilterValue: "all" | "true" | "false" =
    query.isActive === undefined ? "all" : query.isActive ? "true" : "false";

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

  const setStatusFilter = (value: "all" | "true" | "false") => {
    setSearchParams(
      updateSearchParams(searchParams, {
        isActive: value === "all" ? undefined : value,
        page: "1",
      }),
    );
  };

  const retry = () => {
    void roles.refetch();
  };

  const handleRoleDeleted = async (role: RoleDto) => {
    const currentPage = query.page ?? 1;
    const currentRows = roles.data?.data ?? [];
    const shouldMoveToPreviousPage =
      currentRows.length === 1 && currentPage > 1;

    if (shouldMoveToPreviousPage) {
      setSearchParams(
        updateSearchParams(searchParams, {
          page: String(currentPage - 1),
        }),
      );
    }

    message.success(`${role.label} deleted.`);
    await refreshAfterRoleMutation(queryClient, {
      roleId: role.id,
      removeDetail: true,
    }).catch(() => {
      message.warning(
        "Role deleted. Refresh the list if the row is still visible.",
      );
    });
  };

  const columns: ColumnsType<RoleDto> = [
    {
      title: "Role Name",
      dataIndex: "label",
      key: "label",
      render: (_value, role) => (
        <Space direction="vertical" size={0}>
          <strong>{role.label}</strong>
          <span className="text-xs text-slate-500">{role.name}</span>
        </Space>
      ),
    },
    {
      title: "Description",
      dataIndex: "description",
      key: "description",
      render: (description) => description ?? "-",
    },
    {
      title: "Status",
      dataIndex: "isActive",
      key: "isActive",
      render: (isActive: boolean) => (
        <Tag color={isActive ? "success" : "error"}>
          {isActive ? "Active" : "Inactive"}
        </Tag>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      width: 160,
      render: (_value, role) => (
        <RoleActions
          onDeleted={handleRoleDeleted}
          role={role}
          returnTo={returnTo}
        />
      ),
    },
  ];

  const total = roles.data?.meta.total ?? 0;
  const rows = roles.data?.data ?? [];
  const isInitialLoading = roles.isLoading && !roles.data;
  const emptyDescription = hasFilters
    ? "No roles match the current search or status filter."
    : "No roles have been created yet.";

  return (
    <div className="grid gap-5">
      <div>
        <Title level={2} className="!mb-1 !text-[#06396b]">
          Role Management
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Review and manage role-based access control.
        </Paragraph>
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-3">
            <Input.Search
              allowClear
              className="w-[min(100%,360px)]"
              value={searchValue}
              placeholder="Search by role name or description"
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
          {can("roles.create") ? (
            <Link to={`/roles/create?returnTo=${encodeURIComponent(returnTo)}`}>
              <Button
                variant="primary"
                size="md"
                shape="round"
                className="font-sans !font-semibold text-body-md !px-4 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                icon={<PlusOutlined />}
              >
                Add Role
              </Button>
            </Link>
          ) : null}
        </div>

        <div className="mb-3 text-sm text-slate-500">
          {roles.isFetching && !isInitialLoading
            ? "Refreshing roles..."
            : `Showing ${rows.length} of ${total} roles`}
        </div>

        {roles.isError ? (
          <Alert
            className="mb-4"
            type="error"
            showIcon
            message={apiError?.message ?? "Unable to load roles."}
            action={
              <Button
                variant="outline"
                size="sm"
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
          className="[&_.ant-table-thead>tr>th]:!text-[13px] [&_.ant-table-thead>tr>th]:!font-semibold [&_.ant-table-tbody>tr>td]:!font-sans [&_.ant-table-tbody>tr>td]:!text-[14px] [&_.ant-table-tbody>tr>td]:!font-normal [&_.ant-table-tbody>tr>td_.ant-typography]:!font-sans [&_.ant-table-tbody>tr>td_.ant-typography]:!text-[14px] [&_.ant-table-tbody>tr>td_.ant-typography]:!font-normal"
          rowKey="id"
          columns={columns}
          dataSource={roles.isError ? [] : rows}
          scroll={{ x: "max-content" }}
          loading={isInitialLoading}
          locale={{ emptyText: emptyDescription }}
          pagination={{
            current: roles.data?.meta.page ?? query.page,
            pageSize: roles.data?.meta.pageSize ?? query.pageSize,
            total,
            showSizeChanger: true,
            showTotal: (count, range) =>
              count === 0
                ? "No roles"
                : `${range[0]}-${range[1]} of ${count} roles`,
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
