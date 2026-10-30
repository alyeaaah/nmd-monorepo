import { Button } from "@repo/ui/button";
import { EyeOutlined } from "@ant-design/icons";
import { Alert, Card, Input, Select, Tag, Typography } from "antd";
import type { ColumnsType } from "antd/es/table";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type {
  SafetyMedicalListItemDto,
  SafetyMedicalStatus,
} from "@repo/shared-schema/v1";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { useHcpMedicalInquiryList } from "../../hooks/hcp-medical-inquiries";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  formatDate,
  medicalReportCode,
  updateSearchParams,
} from "../safety/safetyReportHelpers";
import {
  hcpMedicalStatusColor,
  hcpMedicalStatusLabel,
  hcpMedicalStatusOptions,
} from "./hcpMedicalInformationHelpers";

const { Paragraph, Text, Title } = Typography;

const PAGE_SIZE = 10;
const STATUSES = new Set<string>([
  "new",
  "responded",
  "awaiting-response",
  "closed",
]);

/** The signed-in HCP's own medical information requests. */
export function HcpMedicalInformationListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = useMemo(() => {
    const page = Number(searchParams.get("page") ?? "1");
    const status = searchParams.get("status");
    return {
      page: Number.isInteger(page) && page > 0 ? page : 1,
      pageSize: PAGE_SIZE,
      q: searchParams.get("q")?.trim() || undefined,
      status:
        status && STATUSES.has(status)
          ? (status as SafetyMedicalStatus)
          : undefined,
    };
  }, [searchParams]);
  const [searchValue, setSearchValue] = useState(query.q ?? "");
  const requestList = useHcpMedicalInquiryList(query);
  const apiError = requestList.error
    ? toDashboardApiError(requestList.error)
    : null;
  const rows = requestList.data?.data ?? [];
  const total = requestList.data?.meta.total ?? 0;

  useEffect(() => {
    setSearchValue(query.q ?? "");
  }, [query.q]);

  // Debounced: search as the user types without a request per keystroke.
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

  const columns: ColumnsType<SafetyMedicalListItemDto> = [
    {
      title: "Ticket ID",
      dataIndex: "id",
      width: 130,
      render: (id: string) => <Text strong>{medicalReportCode(id)}</Text>,
    },
    {
      title: "Product",
      dataIndex: "productName",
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
        <Tag color={hcpMedicalStatusColor(status)} className="!rounded-full border-none">
          {hcpMedicalStatusLabel(status)}
        </Tag>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      width: 100,
      render: (_value, report) => (
        <Link
          to={`/hcp/medical-information/${report.id}`}
          aria-label={`View ${medicalReportCode(report.id)}`}
        >
          <Button
            variant="outline"
            size="sm"
            className="!bg-navy-100 font-sans !font-bold text-body-sm text-navy-500 hover:border-brand-500 hover:text-brand-500"
            icon={<EyeOutlined />}
            tabIndex={-1}
          />
        </Link>
      ),
    },
  ];

  return (
    <div className="grid gap-5">
      <div>
        <Title level={2} className="!mb-1 !text-navy-500">
          Request Medical Information
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Review and respond to medical information requests.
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
                className="font-sans !font-bold text-body-sm !px-4"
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
            placeholder="Search by product"
            maxLength={128}
            value={searchValue}
            onChange={(event) => setSearchValue(event.target.value)}
          />
          <Select
            className="min-w-[170px]"
            value={query.status ?? "all"}
            onChange={(value) =>
              setSearchParams(
                updateSearchParams(searchParams, {
                  status: value === "all" ? undefined : value,
                  page: "1",
                }),
              )
            }
            options={hcpMedicalStatusOptions}
          />
        </div>

        <ResponsiveTable
          className="[&_.ant-table-tbody>tr>td]:!font-sans [&_.ant-table-tbody>tr>td]:!text-[14px] [&_.ant-table-tbody>tr>td]:!font-normal [&_.ant-table-tbody>tr>td_.ant-typography]:!font-sans [&_.ant-table-tbody>tr>td_.ant-typography]:!text-[14px]"
          rowKey="id"
          columns={columns}
          dataSource={rows}
          loading={requestList.isLoading && !requestList.data}
          pagination={{
            current: query.page,
            pageSize: query.pageSize,
            total,
            showSizeChanger: false,
            showTotal: (count) => `Showing ${rows.length} of ${count} data`,
            onChange: (page) =>
              setSearchParams(
                updateSearchParams(searchParams, { page: String(page) }),
              ),
          }}
          locale={{
            emptyText:
              query.q || query.status
                ? "No requests match the current filters."
                : "You have not submitted any medical information requests yet.",
          }}
        />
      </Card>
    </div>
  );
}
