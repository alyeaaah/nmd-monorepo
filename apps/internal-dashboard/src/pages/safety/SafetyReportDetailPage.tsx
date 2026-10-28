import { Button } from "@repo/ui/button";
import { ArrowLeftOutlined } from "@ant-design/icons";
import {
  Alert,
  Card,
  Descriptions,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Spin,
  Tag,
  Timeline,
  Typography,
  message,
} from "antd";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import type { SafetyReportStatus } from "@repo/shared-schema/v1";
import { useAuthSession } from "../../hooks/useAuth";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  refreshAfterSafetyReportMutation,
  safetyReportKeys,
  useChangeSafetyReportStatus,
  useSafetyReportDetail,
} from "../../hooks/safety";
import {
  formatDateTime,
  reportCode,
  statusColor,
  statusLabel,
} from "./safetyReportHelpers";

const { Paragraph, Text, Title } = Typography;

function returnPath(searchParams: URLSearchParams) {
  return searchParams.get("returnTo") || "/safety/side-effects";
}

export function SafetyReportDetailPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const report = useSafetyReportDetail(id);
  const changeStatus = useChangeSafetyReportStatus(id ?? "0");
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [form] = Form.useForm<{ status: SafetyReportStatus; note?: string }>();
  const apiError = report.error ? toDashboardApiError(report.error) : null;
  const backTo = returnPath(searchParams);
  const data = report.data?.data;
  const { can } = useAuthSession();
  const canUpdate =
    data?.type === "side-effect"
      ? can("safety_side_effects.update")
      : can("safety_quality_issues.update");

  if (!id) {
    return (
      <Alert
        type="warning"
        showIcon
        message="The safety report URL is missing an id."
      />
    );
  }

  if (report.isLoading) {
    return (
      <div className="route-loader !min-h-[320px]">
        <Spin size="large" />
      </div>
    );
  }

  if (report.isError || !data) {
    return (
      <Alert
        type="error"
        showIcon
        message={apiError?.message ?? "Unable to load this safety report."}
      />
    );
  }

  const handleStatusChange = async () => {
    const values = await form.validateFields();
    const response = await changeStatus.mutateAsync(values);
    queryClient.setQueryData(safetyReportKeys.detail(id), response);
    await refreshAfterSafetyReportMutation(queryClient, id);
    message.success("Safety report status updated.");
    setStatusModalOpen(false);
  };

  const notes = data.logs.filter((log) => log.note && log.actorName);

  return (
    <div className="grid gap-5">
      <div>
        <Title level={2} className="!mb-1 !text-[#06396b]">
          {data.type === "side-effect"
            ? "Report Side Effect"
            : "Report Quality Issue"}
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Manage and review incoming safety reports from the reporting form.
        </Paragraph>
      </div>

      <Card className="!rounded-xl !border-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Space>
            <Button
              variant="outline"
              size="lg"
              shape="circle"
              className="font-sans !font-bold text-body-md text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
              icon={<ArrowLeftOutlined />}
              onClick={() => navigate(backTo)}
            />
            <Title level={4} className="!mb-0">
              Report {reportCode(data.id)}
            </Title>
            <Tag color={statusColor(data.status)}>
              {statusLabel(data.status)}
            </Tag>
          </Space>
          {canUpdate && data.status !== "closed" ? (
            <Button
              variant="outline"
              size="lg"
              shape="round"
              className="font-sans text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !rounded-full !border-[#b82a24] !bg-[#b82a24] !font-semibold !text-white"
              onClick={() => {
                form.setFieldsValue({ status: data.status });
                setStatusModalOpen(true);
              }}
            >
              Change Status
            </Button>
          ) : null}
        </div>
      </Card>

      <Card title="Report Information" className="!rounded-xl">
        <Descriptions column={{ xs: 1, md: 2 }} colon={false}>
          <Descriptions.Item label="Reporter Type">
            {data.reporterType ?? "-"}
          </Descriptions.Item>
          <Descriptions.Item label="Full Name">
            {data.fullName}
          </Descriptions.Item>
          <Descriptions.Item label="Email">{data.email}</Descriptions.Item>
          <Descriptions.Item label="Phone">
            {data.phone ?? "-"}
          </Descriptions.Item>
          <Descriptions.Item label="Product Name">
            {data.productName}
          </Descriptions.Item>
          <Descriptions.Item label="Batch/Lot Number">
            {data.batchNumber ?? "-"}
          </Descriptions.Item>
          <Descriptions.Item label="Date Submitted">
            {formatDateTime(data.createdAt)}
          </Descriptions.Item>
        </Descriptions>
      </Card>

      <Card
        title={
          data.type === "side-effect"
            ? "Description Of Suspected Reaction"
            : "Description Of Quality Issue"
        }
        className="!rounded-xl"
      >
        <Paragraph className="!mb-0 text-slate-500">
          {data.description}
        </Paragraph>
      </Card>

      <Card title="Admin Notes" className="!rounded-xl">
        {notes.length ? (
          <div className="grid gap-4">
            {notes.map((note) => (
              <div key={note.id} className="rounded-lg bg-[#f1f6fe] px-5 py-4">
                <div className="mb-2 flex flex-wrap justify-between gap-3">
                  <Text strong className="text-[#06396b]">
                    {note.actorName ?? "System"}
                  </Text>
                  <Text type="secondary">{formatDateTime(note.createdAt)}</Text>
                </div>
                <Paragraph className="!mb-0 text-[#17304d]">
                  {note.note}
                </Paragraph>
              </div>
            ))}
          </div>
        ) : (
          <Text type="secondary">No admin notes yet.</Text>
        )}
      </Card>

      <Card title="Status History" className="!rounded-xl">
        <Timeline
          items={data.logs.map((log) => ({
            children: (
              <Space wrap size={24}>
                <Text strong>{formatDateTime(log.createdAt)}</Text>
                <Text type="secondary">
                  Status changed to {statusLabel(log.toStatus)}
                  {log.actorName ? ` (${log.actorName})` : " (System)"}
                </Text>
              </Space>
            ),
          }))}
        />
      </Card>

      <Modal
        title="Change Status"
        open={statusModalOpen}
        onCancel={() => setStatusModalOpen(false)}
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              size="lg"
              shape="round"
              className="!px-4 font-sans !font-bold text-body-md"
              onClick={() => setStatusModalOpen(false)}
              disabled={changeStatus.isLoading}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="lg"
              shape="round"
              className="!px-4 font-sans !font-bold text-body-md"
              onClick={() => void handleStatusChange()}
              loading={changeStatus.isLoading}
            >
              Save
            </Button>
          </div>
        }
      >
        <Form form={form} layout="vertical">
          <Form.Item name="status" label="Status" rules={[{ required: true }]}>
            <Select
              options={[
                { value: "new", label: "New" },
                { value: "in-progress", label: "In Progress" },
                { value: "closed", label: "Closed" },
              ]}
            />
          </Form.Item>
          <Form.Item name="note" label="Admin note">
            <Input.TextArea
              rows={4}
              placeholder="Add context for this status change"
            />
          </Form.Item>
        </Form>
      </Modal>

      <Link to={backTo} className="hidden">
        Back
      </Link>
    </div>
  );
}
