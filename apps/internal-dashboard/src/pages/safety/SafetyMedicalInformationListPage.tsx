import { Button } from "@repo/ui/button";
import { EyeOutlined } from "@ant-design/icons";
import { Alert, Card, Input, Select, Tag, Typography } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import type {
  SafetyAccountStatus,
  SafetyMedicalListItemDto,
  SafetyMedicalStatus,
} from "@repo/shared-schema/v1";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { useSafetyMedicalList } from "../../hooks/safety";
import {
  formatDate,
  medicalReportCode,
  medicalStatusColor,
  medicalStatusLabel,
  safetyMedicalListQueryFromSearch,
  updateSearchParams,
  type SafetyMedicalStatusFilter,
} from "./safetyReportHelpers";

const { Paragraph, Text, Title } = Typography;

function accountStatusLabel(status: SafetyAccountStatus) {
  return status === "registered" ? "Registered" : "Not Registered";
}

function accountStatusColor(status: SafetyAccountStatus) {
  return status === "registered" ? "green" : "red";
}

export function SafetyMedicalInformationListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const returnTo = `${location.pathname}${location.search}`;
  const query = useMemo(
    () => safetyMedicalListQueryFromSearch(searchParams),
    [searchParams],
  );
  const [searchValue, setSearchValue] = useState(query.q ?? "");
  const requestList = useSafetyMedicalList(query);
  const apiError = requestList.error
    ? toDashboardApiError(requestList.error)
    : null;
  const rows = requestList.data?.data ?? [];
  const total = requestList.data?.meta.total ?? 0;
  const statusFilterValue: SafetyMedicalStatusFilter = query.status ?? "all";
  const isInitialLoading = requestList.isLoading && !requestList.data;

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

  const setStatusFilter = (value: SafetyMedicalStatusFilter) => {
    setSearchParams(
      updateSearchParams(searchParams, {
        status: value === "all" ? undefined : value,
        page: "1",
      }),
    );
  };

  const columns: ColumnsType<SafetyMedicalListItemDto> = [
    {
      title: "Ticket ID",
      dataIndex: "id",
      width: 130,
      render: (id: string) => <Text strong>{medicalReportCode(id)}</Text>,
    },
    {
      title: "Requester",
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
      width: 220,
      render: (value: string | null) => value || "-",
    },
    {
      title: "Date Submitted",
      dataIndex: "createdAt",
      width: 150,
      render: formatDate,
    },
    {
      title: "Last Updated",
      dataIndex: "updatedAt",
      width: 150,
      render: (value: string, report) =>
        value === report.createdAt ? "-" : formatDate(value),
    },
    {
      title: "Status",
      dataIndex: "status",
      width: 160,
      render: (status: SafetyMedicalStatus) => (
        <Tag color={medicalStatusColor(status)}>
          {medicalStatusLabel(status)}
        </Tag>
      ),
    },
    {
      title: "Account Status",
      dataIndex: "accountStatus",
      width: 170,
      render: (status: SafetyAccountStatus) => (
        <Tag color={accountStatusColor(status)}>
          {accountStatusLabel(status)}
        </Tag>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      width: 100,
      render: (_value, report) => (
        <Link
          to={`/safety/medical-information/${report.id}?returnTo=${encodeURIComponent(returnTo)}`}
        >
          <Button
            variant="outline"
            size="md"
            shape="circle"
            className="font-sans !font-bold text-body-sm text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
            icon={<EyeOutlined />}
          />
        </Link>
      ),
    },
  ];

  return (
    <div className="grid gap-5">
      <div>
        <Title level={2} className="!mb-1 !text-[#06396b]">
          Request Medical Information
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Manage and review incoming medical information requests from
          healthcare professionals, patients, and caregivers.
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
                onClick={() => void requestList.refetch()}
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
            className="min-w-[170px]"
            value={statusFilterValue}
            onChange={setStatusFilter}
            options={[
              { value: "all", label: "All Status" },
              { value: "new", label: "New" },
              { value: "awaiting-response", label: "Awaiting Response" },
              { value: "responded", label: "Responded" },
              { value: "closed", label: "Closed" },
            ]}
          />
        </div>

        <ResponsiveTable
          className="[&_.ant-table-thead>tr>th]:!font-display [&_.ant-table-thead>tr>th]:!text-[13px] [&_.ant-table-thead>tr>th]:!font-bold [&_.ant-table-tbody>tr>td]:!font-sans [&_.ant-table-tbody>tr>td]:!text-[14px] [&_.ant-table-tbody>tr>td]:!font-normal [&_.ant-table-tbody>tr>td_.ant-typography]:!font-sans [&_.ant-table-tbody>tr>td_.ant-typography]:!text-[14px] [&_.ant-table-tbody>tr>td_.ant-typography]:!font-normal"
          rowKey="id"
          columns={columns}
          dataSource={rows}
          scroll={{ x: "max-content" }}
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
          locale={{
            emptyText:
              "No medical information requests match the current filters.",
          }}
        />
      </Card>
    </div>
  );
}
