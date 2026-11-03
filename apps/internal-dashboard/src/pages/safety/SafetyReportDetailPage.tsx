import { Button } from "@repo/ui/button";
import { ArrowLeftOutlined, FileTextOutlined } from "@ant-design/icons";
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
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import type {
  SafetyReportAttachmentDto,
  SafetyReportLogDto,
  SafetyReportStatus,
} from "@repo/shared-schema/v1";
import { ImagePreviewModal } from "../../components/ImagePreviewModal";
import { SafetyStatusLogComments } from "./SafetyStatusLogComments";
import { useAuthSession } from "../../hooks/useAuth";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  createSafetyAttachmentDownload,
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

function formatBytes(bytes: number) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

const IMAGE_FORMATS = new Set(["png", "jpg"]);

function isImageAttachment(attachment: SafetyReportAttachmentDto) {
  return IMAGE_FORMATS.has(attachment.format);
}

/**
 * Short-lived (5 minute) link for showing a private image. The tile and the
 * preview modal share it through the query cache; it refreshes before expiry.
 */
function useAttachmentImageUrl(
  reportId: string,
  attachment: SafetyReportAttachmentDto | null,
) {
  const preview = useQuery({
    queryKey: ["safety-attachment-preview", reportId, attachment?.id],
    queryFn: () => createSafetyAttachmentDownload(reportId, attachment!.id),
    enabled: Boolean(attachment && isImageAttachment(attachment)),
    staleTime: 4 * 60 * 1000,
  });
  return preview.data?.url;
}

/** Square preview of one attachment. Images open a preview; other files download. */
function AttachmentTile({
  reportId,
  attachment,
  downloading,
  onOpen,
}: {
  reportId: string;
  attachment: SafetyReportAttachmentDto;
  downloading: boolean;
  onOpen: () => void;
}) {
  const isImage = isImageAttachment(attachment);
  const imageUrl = useAttachmentImageUrl(reportId, attachment);

  return (
    <Button
      variant="ghost"
      aria-label={`${isImage ? "Preview" : "Download"} ${attachment.fileName}`}
      title={`${attachment.fileName} (${formatBytes(attachment.bytes)})`}
      // Not `loading`: its spinner would push the preview down.
      disabled={downloading}
      aria-busy={downloading}
      onClick={onOpen}
      className="!flex !h-auto !w-full !flex-col !items-stretch !gap-2 !p-0 hover:!bg-transparent"
    >
      <span className="grid aspect-square place-items-center overflow-hidden rounded-lg border border-slate-200 bg-white">
        {isImage && imageUrl ? (
          <img src={imageUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="grid h-10 w-10 place-items-center rounded-md bg-navy-50 text-body-md text-gray-captionGray">
            <FileTextOutlined />
          </span>
        )}
      </span>
      <span className="truncate text-center text-caption font-normal text-gray-darkCharcoal">
        {attachment.fileName}
      </span>
    </Button>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h3 className="font-display text-body-md font-bold text-navy-500">
      {children}
    </h3>
  );
}

function DetailSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section>
      <SectionTitle>{title}</SectionTitle>
      <div className="mt-3 grid gap-4">{children}</div>
    </section>
  );
}

function DetailField({
  label,
  value,
}: {
  label: string;
  value: string | null;
}) {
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
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [previewAttachment, setPreviewAttachment] =
    useState<SafetyReportAttachmentDto | null>(null);
  const previewUrl = useAttachmentImageUrl(id ?? "", previewAttachment);
  const [form] = Form.useForm<{ status: SafetyReportStatus; note?: string }>();
  const apiError = report.error ? toDashboardApiError(report.error) : null;
  const backTo = returnPath(searchParams);
  const data = report.data?.data;
  const { can, user } = useAuthSession();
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

  // Files are private: each download asks the API for a fresh 5-minute link.
  // The link is served as an attachment, so the page does not navigate away.
  const downloadAttachment = async (attachmentId: string) => {
    setDownloadingId(attachmentId);
    try {
      const link = await createSafetyAttachmentDownload(id, attachmentId);
      window.location.assign(link.url);
    } catch (error) {
      message.error(
        toDashboardApiError(error).message ?? "Unable to download this file.",
      );
    } finally {
      setDownloadingId(null);
    }
  };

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
              className="!px-0 !min-w-8"
              icon={<ArrowLeftOutlined />}
              onClick={() => navigate(backTo)}
            />
            <Title level={4} className="!mb-0 !font-display !text-navy-500">
              Report {reportCode(data.id)}
            </Title>
            <Tag
              color={statusColor(data.status)}
              className="!m-0 !rounded-full"
            >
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
              size="md"
              shape="round"
              className="font-sans text-body-md !px-4 hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !rounded-full !border-[#b82a24] !bg-[#b82a24] !font-semibold !text-white"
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
        <div className="grid min-w-0 gap-5">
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

              <DetailSection title="Patient Detail">
                <DetailField
                  label="Patient Initials"
                  value={data.patientInitials}
                />
                <DetailField
                  label="Patient Age"
                  value={
                    data.patientAge === null ? null : String(data.patientAge)
                  }
                />
                <DetailField
                  label="Patient Gender"
                  value={patientGenderLabel(data.patientGender)}
                />
              </DetailSection>
            </div>
          </Card>

          <Card className="!rounded-xl">
            <DetailSection title="Product Detail">
              <DetailField label="Product Name" value={data.productName} />
              <DetailField label="Batch/Lot Number" value={data.batchNumber} />

              <div className="grid gap-5 rounded-lg bg-navy-50 p-4">
                <div className="grid gap-1">
                  <span className="text-caption text-gray-captionGray">
                    {data.type === "side-effect"
                      ? "Description of Suspected Reaction"
                      : "Description of Quality Issue"}
                  </span>
                  <p className="whitespace-pre-line text-body-sm text-gray-darkCharcoal">
                    {data.description}
                  </p>
                </div>

                <div className="grid gap-2">
                  <span className="text-caption text-gray-captionGray">
                    Attachments
                  </span>
                  {data.attachments.length ? (
                    <ul className="flex flex-wrap gap-3">
                      {data.attachments.map((attachment) => (
                        <li key={attachment.id} className="w-24">
                          <AttachmentTile
                            reportId={id}
                            attachment={attachment}
                            downloading={downloadingId === attachment.id}
                            onOpen={() =>
                              isImageAttachment(attachment)
                                ? setPreviewAttachment(attachment)
                                : void downloadAttachment(attachment.id)
                            }
                          />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-body-sm text-gray-darkCharcoal">
                      -
                    </span>
                  )}
                </div>
              </div>
            </DetailSection>
          </Card>
        </div>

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
                  {/* Discussion is for people handling the report, and never
                      on the "Report submitted" entry. */}
                  {canUpdate && log.fromStatus ? (
                    <SafetyStatusLogComments
                      reportId={id}
                      log={log}
                      currentUserId={user?.id}
                    />
                  ) : null}
                </div>
              ),
            }))}
          />
        </Card>
      </div>

      <ImagePreviewModal
        open={previewAttachment !== null}
        src={previewUrl}
        title={previewAttachment?.fileName ?? ""}
        onClose={() => setPreviewAttachment(null)}
        downloading={downloadingId === previewAttachment?.id}
        onDownload={
          previewAttachment
            ? () => void downloadAttachment(previewAttachment.id)
            : undefined
        }
      />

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
