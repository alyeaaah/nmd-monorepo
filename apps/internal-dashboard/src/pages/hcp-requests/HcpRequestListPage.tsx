import { EyeOutlined, SearchOutlined } from "@ant-design/icons";
import {
  Alert,
  Card,
  Input,
  Select,
  Statistic,
  Tag,
  Typography,
} from "antd";
import type { ColumnsType } from "antd/es/table";
import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import type { HcpRequestDto, HcpRequestStatus } from "@repo/shared-schema";
import { useHcpRequestList } from "../../hooks/hcp-requests";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { useAuthSession } from "../../hooks/useAuth";
import { ResponsiveTable } from "../../components/ResponsiveTable";
import { HcpRequestDecisionButtons } from "./HcpRequestDecisionButtons";
import {
  formatHcpRequestDate,
  hcpRequestQueryFromSearch,
  hcpRequestStatusColor,
  hcpRequestStatusLabel,
  updateHcpRequestSearch,
} from "./hcpRequestHelpers";
import { Button } from "@repo/ui";

const { Paragraph, Text, Title } = Typography;

export function HcpRequestListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const { can } = useAuthSession();
  const query = useMemo(
    () => hcpRequestQueryFromSearch(searchParams),
    [searchParams],
  );
  const [searchValue, setSearchValue] = useState(query.q ?? "");
  const requestList = useHcpRequestList(query);
  const rows = requestList.data?.data ?? [];
  const summary = requestList.data?.summary ?? {
    pending: 0,
    verified: 0,
    rejected: 0,
  };
  const total = requestList.data?.meta.total ?? 0;
  const returnTo = `${location.pathname}${location.search}`;

  useEffect(() => setSearchValue(query.q ?? ""), [query.q]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      const nextSearch = searchValue.trim();
      if ((query.q ?? "") === nextSearch) return;
      setSearchParams(
        updateHcpRequestSearch(searchParams, {
          q: nextSearch || undefined,
          page: "1",
        }),
      );
    }, 300);
    return () => window.clearTimeout(handle);
  }, [query.q, searchParams, searchValue, setSearchParams]);

  const columns: ColumnsType<HcpRequestDto> = [
    {
      title: "Applicant",
      key: "applicant",
      width: 210,
      render: (_value, request) => (
        <div className="grid min-w-0">
          <Text strong className="break-words">
            {request.fullName}
          </Text>
          <Text type="secondary" className="break-all !text-xs">
            {request.email}
          </Text>
        </div>
      ),
    },
    {
      title: "Professional Title",
      key: "professionalTitle",
      width: 180,
      render: (_value, request) => (
        <div className="grid">
          <span>{request.professionalTitle}</span>
          {request.specialists.length ? (
            <Text type="secondary" className="break-words !text-xs">
              {request.specialists.join(", ")}
            </Text>
          ) : null}
        </div>
      ),
    },
    {
      title: "Institution",
      dataIndex: "institution",
      width: 200,
      render: (value: string) => <span className="break-words">{value}</span>,
    },
    {
      title: "Registration",
      dataIndex: "licenseNumber",
      width: 160,
      render: (value: string) => <Text strong>{value}</Text>,
    },
    {
      title: "Phone",
      dataIndex: "phone",
      width: 150,
      render: (value: string | null) => value || "-",
    },
    {
      title: "Submitted",
      dataIndex: "submittedAt",
      width: 140,
      render: formatHcpRequestDate,
    },
    {
      title: "Status",
      dataIndex: "status",
      width: 110,
      render: (status: HcpRequestStatus) => (
        <Tag color={hcpRequestStatusColor(status)}>
          {hcpRequestStatusLabel(status)}
        </Tag>
      ),
    },
    {
      title: "Actions",
      key: "actions",
      fixed: "right",
      width: can("hcp_requests.update") ? 140 : 70,
      render: (_value, request) => (
        <div className="flex items-center gap-1">
          <Link
            to={`/hcp-requests/${request.id}?returnTo=${encodeURIComponent(returnTo)}`}
          >
            <Button
              size="sm"
              variant="primary"
              className="!bg-navy-100 border-navy-100 text-gray-darkCharcoal "
              aria-label={`View ${request.fullName}`}
            >
              <EyeOutlined />
            </Button>
          </Link>
          {can("hcp_requests.update") && request.status === "pending" ? (
            <HcpRequestDecisionButtons
              requestId={request.id}
              applicantName={request.fullName}
              compact
            />
          ) : null}
        </div>
      ),
    },
  ];

  const apiError = requestList.error
    ? toDashboardApiError(requestList.error)
    : null;

  return (
    <div className="grid gap-5">
      <div>
        <Title level={2} className="!mb-1 !text-[#06396b]">
          HCP Access Request
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Review and manage healthcare professional access requests.
        </Paragraph>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card className="!border-0">
          <Statistic
            title="Pending Review"
            value={summary.pending}
            valueStyle={{ color: "#d97706", fontWeight: 700 }}
          />
        </Card>
        <Card className="!border-0">
          <Statistic
            title="Approved"
            value={summary.verified}
            valueStyle={{ color: "#169956", fontWeight: 700 }}
          />
        </Card>
        <Card className="!border-0">
          <Statistic
            title="Rejected"
            value={summary.rejected}
            valueStyle={{ color: "#c92f29", fontWeight: 700 }}
          />
        </Card>
      </div>

      <Card className="!border-0">
        {apiError ? (
          <Alert
            className="!mb-4"
            type="error"
            showIcon
            message={apiError.message}
            action={
              <Button size="sm" onClick={() => void requestList.refetch()}>
                Retry
              </Button>
            }
          />
        ) : null}

        <div className="mb-5 flex flex-col gap-3 sm:flex-row">
          <Input
            allowClear
            className="w-full sm:max-w-[420px]"
            prefix={<SearchOutlined className="text-slate-400" />}
            placeholder="Search by name, email, institution, or registration"
            value={searchValue}
            onChange={(event) => setSearchValue(event.target.value)}
          />
          <Select
            className="w-full sm:w-[170px]"
            value={query.status ?? "all"}
            onChange={(value: "all" | HcpRequestStatus) =>
              setSearchParams(
                updateHcpRequestSearch(searchParams, {
                  status: value === "all" ? undefined : value,
                  page: "1",
                }),
              )
            }
            options={[
              { value: "all", label: "All Status" },
              { value: "pending", label: "Pending" },
              { value: "verified", label: "Approved" },
              { value: "rejected", label: "Rejected" },
            ]}
          />
        </div>

        <ResponsiveTable
          className="[&_.ant-table-thead>tr>th]:!font-display [&_.ant-table-thead>tr>th]:!text-[13px] [&_.ant-table-thead>tr>th]:!font-bold [&_.ant-table-tbody>tr>td]:!font-sans [&_.ant-table-tbody>tr>td]:!text-[14px] [&_.ant-table-tbody>tr>td]:!font-normal [&_.ant-table-tbody>tr>td_.ant-typography]:!font-sans [&_.ant-table-tbody>tr>td_.ant-typography]:!text-[14px] [&_.ant-table-tbody>tr>td_.ant-typography]:!font-normal"
          rowKey="id"
          columns={columns}
          dataSource={rows}
          loading={requestList.isLoading && !requestList.data}
          scroll={{ x: 1280 }}
          pagination={{
            current: query.page,
            pageSize: query.pageSize,
            total,
            showSizeChanger: false,
            showTotal: (count) => `Showing ${rows.length} of ${count} requests`,
            onChange: (page) =>
              setSearchParams(
                updateHcpRequestSearch(searchParams, { page: String(page) }),
              ),
          }}
          locale={{ emptyText: "No HCP access requests match these filters." }}
        />
      </Card>
    </div>
  );
}
