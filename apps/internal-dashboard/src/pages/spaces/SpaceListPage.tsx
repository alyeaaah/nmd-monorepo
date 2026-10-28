import { Button } from "@repo/ui/button";
import {
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  PlusOutlined,
  SearchOutlined,
} from "@ant-design/icons";
import {
  Alert,
  Card,
  Input,
  Modal,
  Select,
  Tag,
  Typography,
  message,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import type { SpaceAccessType, SpaceDto } from "@repo/shared-schema";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { useDeleteSpace, useSpaceList } from "../../hooks/spaces";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { useAuthSession } from "../../hooks/useAuth";
import {
  spaceAccessLabel,
  spaceQueryFromSearch,
  updateSpaceSearch,
} from "./spaceHelpers";

const { Paragraph, Text, Title } = Typography;

function SpaceActions({
  space,
  returnTo,
}: {
  space: SpaceDto;
  returnTo: string;
}) {
  const { can } = useAuthSession();
  const remove = useDeleteSpace(space.id);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const deleteSpace = async () => {
    try {
      await remove.mutateAsync(undefined);
      message.success("Space deleted successfully");
      setConfirmOpen(false);
    } catch (error) {
      message.error(toDashboardApiError(error).message);
    }
  };

  return (
    <div className="flex items-center gap-1">
      <Link to={`/spaces/${space.id}?returnTo=${encodeURIComponent(returnTo)}`}>
        <Button
          variant="outline"
          size="md"
          shape="circle"
          className="font-sans !font-bold text-body-sm text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
          icon={<EyeOutlined />}
          aria-label={`View ${space.name}`}
        />
      </Link>
      {can("space_management.update") ? (
        <Link
          to={`/spaces/${space.id}/edit?returnTo=${encodeURIComponent(returnTo)}`}
        >
          <Button
            variant="outline"
            size="md"
            shape="circle"
            className="font-sans !font-bold text-body-sm text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
            icon={<EditOutlined />}
            aria-label={`Edit ${space.name}`}
          />
        </Link>
      ) : null}
      {can("space_management.delete") ? (
        <Button
          variant="danger"
          size="md"
          shape="circle"
          className="font-sans !font-bold text-body-sm disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
          icon={<DeleteOutlined />}
          aria-label={`Delete ${space.name}`}
          onClick={() => setConfirmOpen(true)}
        />
      ) : null}
      <Modal
        open={confirmOpen}
        title="Delete Space"
        onCancel={() => !remove.isLoading && setConfirmOpen(false)}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              disabled={remove.isLoading}
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={remove.isLoading}
              onClick={() => void deleteSpace()}
            >
              {remove.isLoading ? "Deleting..." : "Delete"}
            </Button>
          </div>
        }
      >
        Delete <Text strong>{space.name}</Text>? Existing memberships will no
        longer be accessible.
      </Modal>
    </div>
  );
}

export function SpaceListPage() {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const { can } = useAuthSession();
  const query = useMemo(() => spaceQueryFromSearch(params), [params]);
  const [search, setSearch] = useState(query.q ?? "");
  const spaces = useSpaceList(query);
  const rows = spaces.data?.data ?? [];
  const total = spaces.data?.meta.total ?? 0;
  const returnTo = `${location.pathname}${location.search}`;

  useEffect(() => setSearch(query.q ?? ""), [query.q]);
  useEffect(() => {
    const handle = window.setTimeout(() => {
      const q = search.trim();
      if (q === (query.q ?? "")) return;
      setParams(updateSpaceSearch(params, { q: q || undefined, page: "1" }));
    }, 300);
    return () => window.clearTimeout(handle);
  }, [params, query.q, search, setParams]);

  const columns: ColumnsType<SpaceDto> = [
    {
      title: "Space Name",
      key: "name",
      width: 280,
      render: (_value, row) => (
        <div className="flex items-center gap-3">
          <img
            src={row.thumbnailUrl}
            alt=""
            className="h-14 w-20 shrink-0 rounded object-cover"
          />
          <div className="min-w-0">
            <Text strong className="break-words">
              {row.name}
            </Text>
            <div className="text-xs text-slate-500">/{row.slug}</div>
          </div>
        </div>
      ),
    },
    {
      title: "Member",
      key: "member",
      width: 160,
      render: (_value, row) => (
        <div>
          <div>
            Active Member:{" "}
            <Text strong className="!text-emerald-600">
              {row.activeMemberCount}
            </Text>
          </div>
          {row.accessType === "request-to-join" ? (
            <div>
              Request to join:{" "}
              <Text strong className="!text-orange-600">
                {row.pendingRequestCount}
              </Text>
            </div>
          ) : null}
        </div>
      ),
    },
    {
      title: "Access Type",
      dataIndex: "accessType",
      width: 150,
      render: spaceAccessLabel,
    },
    {
      title: "Description",
      dataIndex: "description",
      width: 280,
      render: (value: string) => (
        <span className="line-clamp-2 break-words">{value}</span>
      ),
    },
    {
      title: "Status",
      dataIndex: "status",
      width: 100,
      render: (status: string) => (
        <Tag color={status === "active" ? "green" : "red"}>
          {status === "active" ? "Active" : "Inactive"}
        </Tag>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      fixed: "right",
      width: 130,
      render: (_value, row) => <SpaceActions space={row} returnTo={returnTo} />,
    },
  ];

  const error = spaces.error ? toDashboardApiError(spaces.error) : null;
  return (
    <div className="grid gap-5">
      <div>
        <Title level={2} className="!mb-1 !text-[#06396b]">
          Space Management
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Manage community spaces for healthcare professional discussions.
        </Paragraph>
      </div>
      <Card className="!border-0">
        {error ? (
          <Alert
            className="!mb-4"
            type="error"
            showIcon
            message={error.message}
          />
        ) : null}
        <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
          <Input
            className="w-full lg:max-w-[360px]"
            allowClear
            prefix={<SearchOutlined />}
            placeholder="Search space or slug"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select
            className="w-full lg:w-[180px]"
            value={query.accessType ?? "all"}
            onChange={(value: "all" | SpaceAccessType) =>
              setParams(
                updateSpaceSearch(params, {
                  accessType: value === "all" ? undefined : value,
                  page: "1",
                }),
              )
            }
            options={[
              { value: "all", label: "All Access Types" },
              { value: "request-to-join", label: "Request to join" },
              { value: "invitation-only", label: "Invitation only" },
              { value: "open", label: "Open" },
            ]}
          />
          <Select
            className="w-full lg:w-[140px]"
            value={query.status ?? "all"}
            onChange={(value) =>
              setParams(
                updateSpaceSearch(params, {
                  status: value === "all" ? undefined : value,
                  page: "1",
                }),
              )
            }
            options={[
              { value: "all", label: "All Status" },
              { value: "active", label: "Active" },
              { value: "inactive", label: "Inactive" },
            ]}
          />
          {can("space_management.create") ? (
            <Link
              className="lg:ml-auto"
              to={`/spaces/create?returnTo=${encodeURIComponent(returnTo)}`}
            >
              <Button className="w-full lg:w-auto">
                <PlusOutlined /> Add Data
              </Button>
            </Link>
          ) : null}
        </div>
        <ResponsiveTable
          className="[&_.ant-table-thead>tr>th]:!font-display [&_.ant-table-thead>tr>th]:!text-[13px] [&_.ant-table-thead>tr>th]:!font-bold [&_.ant-table-tbody>tr>td]:!font-sans [&_.ant-table-tbody>tr>td]:!text-[14px]"
          rowKey="id"
          columns={columns}
          dataSource={rows}
          loading={spaces.isLoading && !spaces.data}
          scroll={{ x: 1150 }}
          locale={{ emptyText: "No spaces match the current filters." }}
          pagination={{
            current: query.page,
            pageSize: query.pageSize,
            total,
            showSizeChanger: true,
            showTotal: (count, range) =>
              count
                ? `${range[0]}-${range[1]} of ${count} spaces`
                : "No spaces",
            onChange: (page, pageSize) =>
              setParams(
                updateSpaceSearch(params, {
                  page: String(page),
                  pageSize: String(pageSize),
                }),
              ),
          }}
        />
      </Card>
    </div>
  );
}
