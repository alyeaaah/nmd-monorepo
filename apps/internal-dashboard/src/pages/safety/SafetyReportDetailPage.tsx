import { Button } from "@repo/ui/button";
import { ArrowLeftOutlined } from "@ant-design/icons";
import {
  Alert,
  Card,
  Form,
  Input,
  Modal,
  Select,
  Spin,
  Tag,
  Timeline,
  Typography,
  message,
} from "antd";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import type { SafetyReportLogDto, SafetyReportStatus } from "@repo/shared-schema/v1";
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
  patientGenderLabel,
  reportCode,
  statusColor,
  statusLabel,
} from "./safetyReportHelpers";

const { Paragraph, Title } = Typography;

function returnPath(searchParams: URLSearchParams) {
  return searchParams.get("returnTo") || "/safety/side-effects";
}

// Edits that only add a note keep the status unchanged (from === to).
function logSummary(log: SafetyReportLogDto) {
  if (!log.fromStatus) return "Report submitted";
  if (log.fromStatus === log.toStatus) return "Note added";
  return `Status changed to ${statusLabel(log.toStatus)}`;
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h3 className="font-display text-body-md font-bold text-navy-500">
      {children}
    </h3>
  );
}

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <SectionTitle>{title}</SectionTitle>
      <div className="mt-3 grid gap-4">{children}</div>
    </section>
  );
}

function DetailField({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="grid gap-1">
      <span className="text-caption text-gray-captionGray">{label}</span>
      <span className="break-words text-body-sm text-gray-darkCharcoal">
        {value || "-"}
      </span>
    </div>
  );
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

      <Card className="!rounded-xl !border-0 [&_.ant-card-body]:!px-4 [&_.ant-card-body]:!py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              size="md"
              aria-label="Back"
              className="!px-0"
              icon={<ArrowLeftOutlined />}
              onClick={() => navigate(backTo)}
            />
            <Title level={4} className="!mb-0 !font-display !text-navy-500">
              Report {reportCode(data.id)}
            </Title>
            <Tag color={statusColor(data.status)} className="!m-0 !rounded-full">
              {statusLabel(data.status)}
            </Tag>
            <span className="border-l border-slate-200 pl-3 text-caption text-gray-captionGray">
              Submitted at{" "}
              <span className="text-gray-darkCharcoal">
                {formatDateTime(data.createdAt)}
              </span>
            </span>
          </div>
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

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(280px,360px)]">
        <Card className="!rounded-xl">
          <div className="grid gap-6">
            <DetailSection title="Reporter Detail">
              <DetailField label="Reporter Type" value={data.reporterType} />
              <DetailField
                label={`${data.reporterType ?? "Reporter"} Full Name`}
                value={data.fullName}
              />
              <DetailField
                label={`${data.reporterType ?? "Reporter"} Email`}
                value={data.email}
              />
              <DetailField
                label={`${data.reporterType ?? "Reporter"} Phone`}
                value={data.phone}
              />
            </DetailSection>

            {data.type === "side-effect" ? (
              <DetailSection title="Patient Detail">
                <DetailField label="Patient Initials" value={data.patientInitials} />
                <DetailField
                  label="Patient Age"
                  value={data.patientAge === null ? null : String(data.patientAge)}
                />
                <DetailField
                  label="Patient Gender"
                  value={patientGenderLabel(data.patientGender)}
                />
              </DetailSection>
            ) : null}

            <DetailSection title="Product Detail">
              <DetailField label="Product Name" value={data.productName} />
              <DetailField label="Batch/Lot Number" value={data.batchNumber} />
            </DetailSection>

            <DetailSection
              title={
                data.type === "side-effect"
                  ? "Description Of Suspected Reaction"
                  : "Description Of Quality Issue"
              }
            >
              <p className="whitespace-pre-line text-body-sm text-gray-darkCharcoal">
                {data.description}
              </p>
            </DetailSection>
          </div>
        </Card>

        {/* Each admin note is shown under the status change it was written with. */}
        <Card className="!rounded-xl">
          <SectionTitle>Status History</SectionTitle>
          <Timeline
            className="!mt-4 [&_.ant-timeline-item-head]:!border-navy-400 [&_.ant-timeline-item-head]:!bg-navy-400 [&_.ant-timeline-item-last]:!pb-0"
            items={data.logs.map((log) => ({
              children: (
                <div className="grid gap-2">
                  <span className="text-caption font-semibold text-navy-500">
                    {formatDateTime(log.createdAt)}
                  </span>
                  <span className="text-caption text-gray-captionGray">
                    {logSummary(log)}
                    {log.actorName ? ` (${log.actorName})` : " (System)"}
                  </span>
                  {log.note && log.actorName ? (
                    <div className="rounded-lg bg-navy-50 px-3 py-2.5">
                      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-caption font-semibold text-navy-500">
                          {log.actorName}
                        </span>
                        <span className="text-overline font-normal text-gray-captionGray">
                          {formatDateTime(log.createdAt)}
                        </span>
                      </div>
                      <p className="whitespace-pre-line text-caption text-navy-500">
                        {log.note}
                      </p>
                    </div>
                  ) : null}
                </div>
              ),
            }))}
          />
        </Card>
      </div>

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
