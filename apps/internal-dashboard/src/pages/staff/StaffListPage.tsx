import { useConfirm } from "../../components/confirm/ConfirmProvider";
import { Button } from "@repo/ui/button";
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  SafetyCertificateOutlined,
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
import type {
  StaffListQuery,
  StaffRoleOptionDto,
  StaffUserDto,
} from "@repo/shared-schema/v1/users";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { useAuthSession } from "../../hooks/useAuth";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  refreshAfterStaffMutation,
  useRemoveStaff,
  useStaffList,
  useStaffRoleOptions,
} from "../../hooks/staff";

const { Paragraph, Text, Title } = Typography;

import {
  formatMfa,
  formatScope,
  staffListQueryFromSearch,
  statusColor,
  type StaffStatusFilter,
  updateSearchParams,
} from "./staffListHelpers";

function StaffActions({
  onRemoved,
  returnTo,
  staff,
}: {
  onRemoved: (staff: StaffUserDto) => Promise<void>;
  returnTo: string;
  staff: StaffUserDto;
}) {
  const confirm = useConfirm();
  const { can, user } = useAuthSession();
  const removeStaff = useRemoveStaff(staff.id);
  const isRemovingRef = useRef(false);
  const canEdit = can("cms_staff.update");
  const canDelete = can("cms_staff.delete") && user?.id !== staff.id;
  const isDisabled = !canDelete || isRemovingRef.current;

  const handleRemove = () => {
    if (isDisabled) return;

    void confirm({
      intent: "delete",
      title: `Remove ${staff.name}?`,
      description:
        "This disables dashboard access for the staff member. Their record will stay available for audit history.",
      confirmText: "Remove",
      onConfirm: async () => {
        try {
          isRemovingRef.current = true;
          await removeStaff.mutateAsync({
            reason: "Removed from CMS Staff list",
          });
          await onRemoved(staff);
        } catch (error) {
          const apiError = toDashboardApiError(error);
          message.error(apiError.message);
          throw error;
        } finally {
          isRemovingRef.current = false;
        }
      },
    });
  };

  return (
    <Space size={8}>
      {canEdit ? (
        <Link
          to={`/users/${staff.id}/edit?returnTo=${encodeURIComponent(returnTo)}`}
          aria-label={`Edit ${staff.name}`}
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
      {can("cms_staff.delete") ? (
        <Button
          variant="danger"
          size="sm"
          shape="circle"
          className="font-sans !font-bold text-body-sm disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
          icon={<DeleteOutlined />}
          disabled={isDisabled}
          loading={removeStaff.isLoading}
          onClick={handleRemove}
          aria-label={`Remove ${staff.name}`}
        />
      ) : null}
    </Space>
  );
}

export function StaffListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { can } = useAuthSession();
  const returnTo = `${location.pathname}${location.search}`;
  const query = useMemo(
    () => staffListQueryFromSearch(searchParams),
    [searchParams],
  );
  const [searchValue, setSearchValue] = useState(query.q ?? "");
  const staffList = useStaffList(query);
  const roleOptions = useStaffRoleOptions({ pageSize: 100 });
  const apiError = staffList.error
    ? toDashboardApiError(staffList.error)
    : null;
  const roleApiError = roleOptions.error
    ? toDashboardApiError(roleOptions.error)
    : null;
  const rows = staffList.data?.data ?? [];
  const total = staffList.data?.meta.total ?? 0;
  const isInitialLoading = staffList.isLoading && !staffList.data;
  const statusFilterValue: StaffStatusFilter = query.status ?? "all";
  const hasFilters = Boolean(query.q || query.status || query.role);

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

  const setStatusFilter = (value: StaffStatusFilter) => {
    setSearchParams(
      updateSearchParams(searchParams, {
        status: value === "all" ? undefined : value,
        page: "1",
      }),
    );
  };

  const setRoleFilter = (value: string | undefined) => {
    setSearchParams(
      updateSearchParams(searchParams, {
        role: value,
        page: "1",
      }),
    );
  };

  const handleStaffRemoved = async (staff: StaffUserDto) => {
    const currentPage = query.page ?? 1;
    const shouldMoveToPreviousPage = rows.length === 1 && currentPage > 1;

    if (shouldMoveToPreviousPage) {
      setSearchParams(
        updateSearchParams(searchParams, {
          page: String(currentPage - 1),
        }),
      );
    }

    message.success(`${staff.name} removed from CMS Staff.`);
    await refreshAfterStaffMutation(queryClient, {
      staffId: staff.id,
      removeDetail: true,
    }).catch(() => {
      message.warning(
        "Staff removed. Refresh the list if the row is still visible.",
      );
    });
  };

  const roleFilterOptions = [
    { value: "all", label: "All Roles" },
    ...((roleOptions.data?.data ?? []) as StaffRoleOptionDto[]).map((role) => ({
      value: role.name,
      label: role.label,
    })),
  ];

  const columns: ColumnsType<StaffUserDto> = [
    {
      title: "Name",
      dataIndex: "name",
      key: "name",
      width: 260,
      render: (_value, staff) => (
        <Space direction="vertical" size={0}>
          <strong>{staff.name}</strong>
          <Text className="text-xs" type="secondary">
            {staff.email}
          </Text>
        </Space>
      ),
    },
    {
      title: "Role",
      dataIndex: "roleLabels",
      key: "roles",
      render: (_value, staff) => (
        <Space size={[4, 4]} wrap>
          {staff.roleLabels.length
            ? staff.roleLabels.map((role) => <Tag key={role}>{role}</Tag>)
            : "-"}
        </Space>
      ),
    },
    {
      title: "Phone",
      dataIndex: "phone",
      key: "phone",
      render: (phone: string | null) => phone ?? "-",
    },
    {
      title: "Scope",
      key: "scope",
      render: (_value, staff) => formatScope(staff),
    },
    {
      title: "MFA",
      key: "mfa",
      render: (_value, staff) => (
        <Tag
          icon={<SafetyCertificateOutlined />}
          color={staff.mfa.required ? "blue" : "default"}
        >
          {formatMfa(staff)}
        </Tag>
      ),
    },
    {
      title: "Status",
      dataIndex: "staffStatus",
      key: "staffStatus",
      render: (status: StaffUserDto["staffStatus"]) => (
        <Tag color={statusColor(status)}>{status}</Tag>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      width: 150,
      render: (_value, staff) => (
        <StaffActions
          onRemoved={handleStaffRemoved}
          returnTo={returnTo}
          staff={staff}
        />
      ),
    },
  ];

  const emptyDescription = hasFilters
    ? "No staff match the current search or filters."
    : "No CMS staff have been created yet.";

  return (
    <div className="grid gap-5">
      <div>
        <Title level={2} className="!mb-1 !text-[#06396b]">
          CMS Staff
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Manage dashboard staff access, lifecycle status, and role visibility.
        </Paragraph>
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-3">
            <Input.Search
              allowClear
              className="w-[min(100%,320px)]"
              value={searchValue}
              placeholder="Search name or email"
              onChange={(event) => setSearchValue(event.target.value)}
              onSearch={(value) => setSearchValue(value)}
            />
            <Select
              className="w-[150px]"
              value={statusFilterValue}
              options={[
                { value: "all", label: "All Status" },
                { value: "Waiting", label: "Waiting" },
                { value: "Active", label: "Active" },
                { value: "Inactive", label: "Inactive" },
              ]}
              onChange={setStatusFilter}
            />
            <Select
              allowClear
              className="w-[190px]"
              loading={roleOptions.isLoading}
              value={query.role ?? "all"}
              options={roleFilterOptions}
              onChange={(value) =>
                setRoleFilter(value === "all" ? undefined : value)
              }
            />
          </div>
          {can("cms_staff.create") ? (
            <Link to={`/users/create?returnTo=${encodeURIComponent(returnTo)}`}>
              <Button
                variant="primary"
                size="md"
                shape="round"
                className="font-sans !font-semibold text-body-md !px-4 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                icon={<PlusOutlined />}
              >
                Add Data
              </Button>
            </Link>
          ) : null}
        </div>

        <div className="mb-3 text-sm text-slate-500">
          {staffList.isFetching && !isInitialLoading
            ? "Refreshing staff..."
            : `Showing ${rows.length} of ${total} staff`}
        </div>

        {staffList.isError ? (
          <Alert
            className="mb-4"
            type="error"
            showIcon
            message={apiError?.message ?? "Unable to load CMS staff."}
            action={
              <Button
                variant="outline"
                size="md"
                shape="round"
                className="font-sans !font-bold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                onClick={() => void staffList.refetch()}
              >
                Retry
              </Button>
            }
          />
        ) : null}

        {roleOptions.isError ? (
          <Alert
            className="mb-4"
            type="warning"
            showIcon
            message={roleApiError?.message ?? "Unable to load role filters."}
          />
        ) : null}

        <ResponsiveTable
          className=" [&_.ant-table-thead>tr>th]:!text-[13px] [&_.ant-table-thead>tr>th]:!font-bold [&_.ant-table-tbody>tr>td]:!font-sans [&_.ant-table-tbody>tr>td]:!text-[14px] [&_.ant-table-tbody>tr>td]:!font-normal [&_.ant-table-tbody>tr>td_.ant-typography]:!font-sans [&_.ant-table-tbody>tr>td_.ant-typography]:!text-[14px] [&_.ant-table-tbody>tr>td_.ant-typography]:!font-normal"
          rowKey="id"
          columns={columns}
          dataSource={staffList.isError ? [] : rows}
          scroll={{ x: "max-content" }}
          loading={isInitialLoading}
          locale={{ emptyText: emptyDescription }}
          pagination={{
            current: staffList.data?.meta.page ?? query.page,
            pageSize: staffList.data?.meta.pageSize ?? query.pageSize,
            total,
            showSizeChanger: true,
            showTotal: (count, range) =>
              count === 0
                ? "No staff"
                : `${range[0]}-${range[1]} of ${count} staff`,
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
