import { Button } from "@repo/ui/button";
import { EditOutlined, EyeOutlined } from "@ant-design/icons";
import { Alert, Card, Input, Select, Space, Tag, Typography } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import type {
  SafetyAccountStatus,
  SafetyReportListItemDto,
  SafetyReportType,
} from "@repo/shared-schema/v1";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { useAuthSession } from "../../hooks/useAuth";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { useSafetyReportList } from "../../hooks/safety";
import {
  formatDate,
  reportCode,
  safetyReportListQueryFromSearch,
  statusColor,
  statusLabel,
  updateSearchParams,
  type SafetyStatusFilter,
} from "./safetyReportHelpers";

const { Paragraph, Text, Title } = Typography;

type SafetyReportListPageProps = {
  type: SafetyReportType;
};

const copyByType = {
  "side-effect": {
    title: "Report Side Effect",
    description:
      "Manage and review incoming adverse reaction reports from the reporting form.",
    permission: "safety_side_effects.update",
  },
  "quality-issue": {
    title: "Report Quality Issue",
    description:
      "Manage and review incoming product quality reports from the reporting form.",
    permission: "safety_quality_issues.update",
  },
} as const;

function accountStatusLabel(status: SafetyAccountStatus) {
  return status === "registered" ? "Registered" : "Not Registered";
}

function accountStatusColor(status: SafetyAccountStatus) {
  return status === "registered" ? "green" : "red";
}

export function SafetyReportListPage({ type }: SafetyReportListPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const { can } = useAuthSession();
  const returnTo = `${location.pathname}${location.search}`;
  const query = useMemo(
    () => safetyReportListQueryFromSearch(searchParams, type),
    [searchParams, type],
  );
  const [searchValue, setSearchValue] = useState(query.q ?? "");
  const reportList = useSafetyReportList(query);
  const apiError = reportList.error
    ? toDashboardApiError(reportList.error)
    : null;
  const rows = reportList.data?.data ?? [];
  const total = reportList.data?.meta.total ?? 0;
  const config = copyByType[type];
  const canUpdate = can(config.permission);
  const sectionPath =
    type === "side-effect" ? "/safety/side-effects" : "/safety/quality-issues";
  const statusFilterValue: SafetyStatusFilter = query.status ?? "all";
  const isInitialLoading = reportList.isLoading && !reportList.data;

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

  const setStatusFilter = (value: SafetyStatusFilter) => {
    setSearchParams(
      updateSearchParams(searchParams, {
        status: value === "all" ? undefined : value,
        page: "1",
      }),
    );
  };

  const columns: ColumnsType<SafetyReportListItemDto> = [
    {
      title: "Ticket ID",
      dataIndex: "id",
      render: (id: string) => <Text strong>{reportCode(id)}</Text>,
    },
    {
      title: "Reporter",
      dataIndex: "fullName",
      render: (_value, report) => (
        <div className="grid">
          <Text strong>{report.fullName}</Text>
          <Text type="secondary" className="text-xs">
            {report.email}
          </Text>
        </div>
      ),
    },
    {
      title: "Product",
      dataIndex: "productName",
    },
    {
      title: "Date Submitted",
      dataIndex: "createdAt",
      render: formatDate,
    },
    {
      title: "Last Updated",
      // Secondary on laptops: hidden below 1280px so the table fits (QA #46).
      responsive: ["xl"],
      dataIndex: "updatedAt",
      render: (value: string, report) =>
        value === report.createdAt ? "-" : formatDate(value),
    },
    {
      title: "Status",
      dataIndex: "status",
      render: (status) => (
        <Tag color={statusColor(status)} className="border-none rounded-full px-3">{statusLabel(status)}</Tag>
      ),
    },
    {
      title: "Account Status",
      // Secondary on laptops: hidden below 1280px so the table fits (QA #46).
      responsive: ["xl"],
      dataIndex: "accountStatus",
      render: (status: SafetyAccountStatus) => (
        <Tag color={accountStatusColor(status)}>
          {accountStatusLabel(status)}
        </Tag>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      render: (_value, report) => (
        <Space size={8}>
          <Link
            to={`${sectionPath}/${report.id}?returnTo=${encodeURIComponent(returnTo)}`}
          >
            <Button
              variant="outline"
              size="sm"
              className="!bg-navy-100 font-sans !font-bold text-body-sm text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
              icon={<EyeOutlined />}
            />
          </Link>
          {canUpdate && report.status !== "closed" ? (
            <Link
              to={`${sectionPath}/${report.id}/edit?returnTo=${encodeURIComponent(returnTo)}`}
            >
              <Button
                variant="outline"
                size="sm"
                className="!bg-navy-100 font-sans !font-bold text-body-sm text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                icon={<EditOutlined />}
              />
            </Link>
          ) : null}
        </Space>
      ),
    },
  ];

  return (
    <div className="grid gap-5">
      <div>
        <Title level={2} className="!mb-1 !text-[#06396b]">
          {config.title}
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          {config.description}
        </Paragraph>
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
                className="font-sans !font-bold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                onClick={() => void reportList.refetch()}
              >
                Retry
              </Button>
            }
          />
        ) : null}

        <div className="mb-5 flex flex-wrap gap-3">
          <Input.Search
            allowClear
            className="max-w-[420px]"
            placeholder="Search by name, email"
            value={searchValue}
            onChange={(event) => setSearchValue(event.target.value)}
          />
          <Select
            className="min-w-[150px]"
            value={statusFilterValue}
            onChange={setStatusFilter}
            options={[
              { value: "all", label: "All Status" },
              { value: "new", label: "New" },
              { value: "in-progress", label: "In Progress" },
              { value: "closed", label: "Closed" },
            ]}
          />
        </div>

        <ResponsiveTable
          className="[&_.ant-table-tbody>tr>td]:!font-sans [&_.ant-table-tbody>tr>td]:!text-[14px] [&_.ant-table-tbody>tr>td]:!font-normal [&_.ant-table-tbody>tr>td_.ant-typography]:!font-sans [&_.ant-table-tbody>tr>td_.ant-typography]:!text-[14px] [&_.ant-table-tbody>tr>td_.ant-typography]:!font-normal"
          rowKey="id"
          columns={columns}
          dataSource={rows}
          loading={isInitialLoading}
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
          locale={{ emptyText: "No safety reports match the current filters." }}
        />
      </Card>
    </div>
  );
}
