import { Button } from "@repo/ui/button";
import { useConfirm } from "../../components/confirm";
import {
  ArrowLeftOutlined,
  DeleteOutlined,
  FileTextOutlined,
  MessageOutlined,
  PaperClipOutlined,
} from "@ant-design/icons";
import {
  Alert,
  Card,
  Descriptions,
  Form,
  Input,
  Modal,
  Progress,
  Space,
  Spin,
  Tag,
  Typography,
  message,
} from "antd";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import type { SafetyMedicalConversationDto } from "@repo/shared-schema/v1";
import { FileUploadDropzone } from "../../components/upload/FileUploadDropzone";
import { PrivateAttachmentList } from "../../components/PrivateAttachmentList";
import {
  ACCEPTED_MEDICAL_ATTACHMENT_TYPES,
  toUploadMedicalAttachmentError,
  uploadMedicalAttachment,
  validateMedicalAttachmentFile,
  type UploadMedicalAttachmentError,
} from "../../hooks/media";
import { useAuthSession } from "../../hooks/useAuth";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  createSafetyMedicalAttachmentDownload,
  refreshSafetyMedicalLists,
  safetyReportKeys,
  useSafetyMedicalDetail,
  useSendSafetyMedicalResponse,
  useCloseSafetyMedical,
} from "../../hooks/safety";
import {
  formatDateTime,
  medicalReportCode,
  medicalStatusColor,
  medicalStatusLabel,
} from "./safetyReportHelpers";

const { Paragraph, Text, Title } = Typography;

type ResponseFormValues = {
  message: string;
};

type CloseFormValues = { note: string };

type UploadedAttachment = {
  id: string;
  url: string;
  name?: string;
  format?: string;
};

type PendingAttachmentUpload = {
  id: string;
  file: File;
  objectUrl: string;
  status: "uploading" | "error";
  progress: number;
  error: UploadMedicalAttachmentError | null;
};

function returnPath(searchParams: URLSearchParams) {
  return searchParams.get("returnTo") || "/safety/medical-information";
}

function attachmentName(url: string) {
  try {
    const parsed = new URL(url);
    return decodeURIComponent(
      parsed.pathname.split("/").filter(Boolean).pop() ?? url,
    );
  } catch {
    return url;
  }
}

function isImageAttachment(format: string | undefined, url: string) {
  const normalizedFormat = format?.toLowerCase();
  if (normalizedFormat && ["png", "jpg", "jpeg"].includes(normalizedFormat)) {
    return true;
  }
  return /\.(png|jpe?g)(?:$|\?)/i.test(url);
}

function splitFilename(filename: string) {
  const lastDotIndex = filename.lastIndexOf(".");
  if (lastDotIndex <= 0 || lastDotIndex === filename.length - 1) {
    return { stem: filename, extension: "" };
  }

  return {
    stem: filename.slice(0, lastDotIndex),
    extension: filename.slice(lastDotIndex),
  };
}

function AttachmentFilename({ filename }: { filename: string }) {
  const { stem, extension } = splitFilename(filename);

  return (
    <Text
      className="flex max-w-full items-center justify-center !text-[11px] !font-semibold !text-[#06396b]"
      title={filename}
    >
      <span className="min-w-0 truncate">{stem}</span>
      {extension ? <span className="shrink-0">{extension}</span> : null}
    </Text>
  );
}

function AttachmentPreviewTile({
  attachment,
  index,
  onRemove,
}: {
  attachment: UploadedAttachment;
  index: number;
  onRemove: () => void;
}) {
  const isImage = isImageAttachment(attachment.format, attachment.url);
  const filename = attachment.name ?? attachmentName(attachment.url);

  return (
    <div className="relative grid h-28 aspect-square place-items-center rounded-lg border border-[#f1a6a1] bg-white p-2 pb-7">
      {isImage ? (
        <img
          src={attachment.url}
          alt={`Attachment ${index + 1}`}
          className="max-h-full max-w-full object-contain"
        />
      ) : (
        <div className="grid max-w-full place-items-center gap-2 px-2 text-center">
          <FileTextOutlined className="text-3xl text-[#06396b]" />
        </div>
      )}
      <div className="absolute bottom-1 left-2 right-2 min-w-0 rounded bg-white/90 px-1 text-center">
        <AttachmentFilename filename={filename} />
      </div>
      <Button
        variant="outline"
        size="lg"
        shape="circle"
        className="font-sans !font-bold text-body-md text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !absolute !right-2 !top-2 !h-7 !w-7 !rounded-md !border-0 !bg-[#ffe4e2] !text-[#e23d3a]"
        icon={<DeleteOutlined />}
        aria-label={`Remove attachment ${index + 1}`}
        onClick={onRemove}
      />
    </div>
  );
}

function PendingAttachmentPreviewTile({
  pending,
  onRetry,
  onRemove,
}: {
  pending: PendingAttachmentUpload;
  onRetry: () => void;
  onRemove: () => void;
}) {
  const isImage = pending.file.type.startsWith("image/");

  return (
    <div className="relative grid h-28 aspect-square place-items-center rounded-lg border border-[#f1a6a1] bg-white p-2 pb-7">
      {isImage ? (
        <img
          src={pending.objectUrl}
          alt="Pending upload"
          className="max-h-full max-w-full object-contain"
        />
      ) : (
        <div className="grid max-w-full place-items-center gap-2 px-2 text-center">
          <FileTextOutlined className="text-3xl text-[#06396b]" />
        </div>
      )}
      <div className="absolute bottom-1 left-2 right-2 min-w-0 rounded bg-white/90 px-1 text-center">
        <AttachmentFilename filename={pending.file.name} />
      </div>
      {pending.status === "uploading" ? (
        <Progress
          className="!absolute !bottom-7 !left-2 !right-2"
          percent={pending.progress}
          showInfo={false}
          size="small"
        />
      ) : (
        <Button
          variant="outline"
          size="lg"
          shape="round"
          className="font-sans text-body-md px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !absolute !bottom-7 !left-2 !right-2 !h-6 !rounded-full !border-[#06396b] !px-2 !text-[11px] !font-semibold !text-[#06396b]"
          onClick={onRetry}
        >
          Retry
        </Button>
      )}
      <Button
        variant="outline"
        size="lg"
        shape="circle"
        className="font-sans !font-bold text-body-md text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !absolute !right-2 !top-2 !h-7 !w-7 !rounded-md !border-0 !bg-[#ffe4e2] !text-[#e23d3a]"
        icon={<DeleteOutlined />}
        aria-label="Remove pending upload"
        disabled={pending.status === "uploading"}
        onClick={onRemove}
      />
      {pending.error ? (
        <Text className="!absolute !left-2 !right-2 !top-2 rounded bg-white/90 px-2 py-1 text-center !text-[11px] !text-[#b82a24]">
          {pending.error.message}
        </Text>
      ) : null}
    </div>
  );
}

function ConversationMessage({
  requestId,
  conversation,
}: {
  requestId: string;
  conversation: SafetyMedicalConversationDto;
}) {
  const isAdmin = conversation.senderType === "admin";

  return (
    <div
      className={
        isAdmin ? "rounded-lg bg-[#f5f9ff] p-4" : "rounded-lg bg-[#fff8ed] p-4"
      }
    >
      <div className="mb-3 flex flex-wrap justify-between gap-3">
        <Text strong className="text-[#06396b]">
          {conversation.senderName}
          {isAdmin ? " (Medical Representative)" : ""}
        </Text>
        <Text type="secondary">{formatDateTime(conversation.createdAt)}</Text>
      </div>
      <Paragraph className="!mb-4 text-slate-600">
        {conversation.message}
      </Paragraph>
      {conversation.attachmentUrls.length ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {conversation.attachmentUrls.map((url) => (
            <a
              key={url}
              href={url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-4 py-3 text-[#06396b]"
            >
              <span className="grid h-8 w-8 place-items-center rounded-md bg-[#e8f1fb]">
                <FileTextOutlined />
              </span>
              <span className="min-w-0">
                <Text strong className="block truncate !text-[#06396b]">
                  {attachmentName(url)}
                </Text>
                <Text type="secondary" className="text-xs">
                  Attachment
                </Text>
              </span>
            </a>
          ))}
        </div>
      ) : null}
      {/* Private files from the requester (HCP replies). */}
      {conversation.attachments.length ? (
        <div className="mt-4">
          <PrivateAttachmentList
            attachments={conversation.attachments}
            getDownloadLink={(attachmentId) =>
              createSafetyMedicalAttachmentDownload(requestId, attachmentId)
            }
          />
        </div>
      ) : null}
    </div>
  );
}

export function SafetyMedicalInformationDetailPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<ResponseFormValues>();
  const [closeForm] = Form.useForm<CloseFormValues>();
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);
  const [isComposing, setIsComposing] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [attachments, setAttachments] = useState<UploadedAttachment[]>([]);
  const [pendingUploads, setPendingUploads] = useState<
    PendingAttachmentUpload[]
  >([]);
  const pendingUploadsRef = useRef<PendingAttachmentUpload[]>([]);
  const { can } = useAuthSession();
  const canUpdate = can("safety_medical_information.update");
  const confirm = useConfirm();
  const detail = useSafetyMedicalDetail(id);
  const isClosed = detail.data?.data.status === "closed";
  const isRegistered = detail.data?.data.accountStatus === "registered";
  const canRespond = canUpdate && !isClosed && isRegistered;
  const respond = useSendSafetyMedicalResponse(id ?? "0");
  const closeTicket = useCloseSafetyMedical(id ?? "0");
  const apiError = detail.error ? toDashboardApiError(detail.error) : null;
  const data = detail.data?.data;
  const backTo = returnPath(searchParams);
  const isUploadingAttachments = pendingUploads.some(
    (pending) => pending.status === "uploading",
  );

  useEffect(() => {
    pendingUploadsRef.current = pendingUploads;
  }, [pendingUploads]);

  useEffect(() => {
    return () => {
      pendingUploadsRef.current.forEach((pending) =>
        URL.revokeObjectURL(pending.objectUrl),
      );
    };
  }, []);

  if (!id) {
    return (
      <Alert
        type="warning"
        showIcon
        message="The medical information request URL is missing an id."
      />
    );
  }

  if (detail.isLoading) {
    return (
      <div className="route-loader !min-h-[320px]">
        <Spin size="large" />
      </div>
    );
  }

  if (detail.isError || !data) {
    return (
      <Alert
        type="error"
        showIcon
        message={
          apiError?.message ??
          "Unable to load this medical information request."
        }
      />
    );
  }

  const startAttachmentUpload = (file: File) => {
    const validationError = validateMedicalAttachmentFile(file);
    if (validationError) {
      setPendingUploads((current) => [
        ...current,
        {
          id: crypto.randomUUID(),
          file,
          objectUrl: URL.createObjectURL(file),
          status: "error",
          progress: 0,
          error: validationError,
        },
      ]);
      return;
    }

    const id = crypto.randomUUID();
    const objectUrl = URL.createObjectURL(file);
    setPendingUploads((current) => [
      ...current,
      {
        id,
        file,
        objectUrl,
        status: "uploading",
        progress: 0,
        error: null,
      },
    ]);

    uploadMedicalAttachment(file, (percent) => {
      setPendingUploads((current) =>
        current.map((item) =>
          item.id === id ? { ...item, progress: percent } : item,
        ),
      );
    })
      .then((response) => {
        URL.revokeObjectURL(objectUrl);
        let shouldCloseUploadModal = false;
        setPendingUploads((current) => {
          const next = current.filter((item) => item.id !== id);
          shouldCloseUploadModal = !next.some(
            (item) => item.status === "uploading",
          );
          return next;
        });
        if (shouldCloseUploadModal) setIsUploadModalOpen(false);
        setAttachments((current) =>
          current.some((item) => item.url === response.data.url)
            ? current
            : [
                ...current,
                {
                  id: response.data.publicId,
                  url: response.data.url,
                  name: file.name,
                  format: response.data.format,
                },
              ],
        );
      })
      .catch((error) => {
        setPendingUploads((current) =>
          current.map((item) =>
            item.id === id
              ? {
                  ...item,
                  status: "error",
                  error: toUploadMedicalAttachmentError(error),
                }
              : item,
          ),
        );
      });
  };

  const retryAttachmentUpload = (id: string) => {
    const target = pendingUploadsRef.current.find((item) => item.id === id);
    if (!target) return;

    URL.revokeObjectURL(target.objectUrl);
    setPendingUploads((current) => current.filter((item) => item.id !== id));
    startAttachmentUpload(target.file);
  };

  const removePendingUpload = (id: string) => {
    const pending = pendingUploadsRef.current.find((item) => item.id === id);
    if (pending) URL.revokeObjectURL(pending.objectUrl);
    setPendingUploads((current) => current.filter((item) => item.id !== id));
  };

  const confirmSend = async () => {
    await form.validateFields();
    void confirm({ intent: "send", onConfirm: () => sendResponse() });
  };

  // Closing records an admin note with who closed it and when (TC-CRMI-04).
  const submitClose = async ({ note }: CloseFormValues) => {
    const response = await closeTicket.mutateAsync({ note });
    queryClient.setQueryData(safetyReportKeys.medicalDetail(id), response);
    await refreshSafetyMedicalLists(queryClient);
    setIsComposing(false);
    setIsCloseModalOpen(false);
    closeForm.resetFields();
    message.success("Ticket closed.");
  };

  const sendResponse = async () => {
    const values = form.getFieldsValue();
    const response = await respond.mutateAsync({
      message: values.message,
      attachmentUrls: attachments.map((attachment) => attachment.url),
    });

    queryClient.setQueryData(safetyReportKeys.medicalDetail(id), response);
    await refreshSafetyMedicalLists(queryClient);
    message.success("Response successfully sent");
    form.resetFields();
    setAttachments([]);
    setPendingUploads([]);
    setIsUploadModalOpen(false);
    setIsComposing(false);
  };

  return (
    <div className="grid gap-5">
      <div>
        <Title level={2} className="!mb-1 !text-[#06396b]">
          Medical Information Detail
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Review and respond to medical information requests.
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
              Request {medicalReportCode(data.id)}
            </Title>
            <Tag color={medicalStatusColor(data.status)}>
              {medicalStatusLabel(data.status)}
            </Tag>
          </Space>
          <Space>
            {canUpdate && !isClosed ? (
              <Button
                variant="outline"
                size="lg"
                shape="round"
                className="font-sans text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !rounded-full !font-semibold"
                loading={closeTicket.isLoading}
                onClick={() => setIsCloseModalOpen(true)}
              >
                Close This Ticket
              </Button>
            ) : null}
            {canRespond ? (
              <Button
                variant="outline"
                size="lg"
                shape="round"
                className="font-sans text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !rounded-full !border-[#b82a24] !bg-[#b82a24] !font-semibold !text-white"
                onClick={() => setIsComposing(true)}
              >
                Respond
              </Button>
            ) : null}
          </Space>
        </div>
      </Card>

      <Card title="Request Information" className="!rounded-xl">
        <Descriptions column={{ xs: 1, md: 2, lg: 3 }} colon={false}>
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
          <Descriptions.Item label="Product of Interest">
            {data.productName ?? "-"}
          </Descriptions.Item>
          <Descriptions.Item label="Date Submitted">
            {formatDateTime(data.createdAt)}
          </Descriptions.Item>
        </Descriptions>
      </Card>

      {!isRegistered ? (
        <Alert
          type="info"
          showIcon
          message="This user is not registered."
          description="This user does not have an account yet, so they can only be contacted by email. Responses cannot be sent through this page."
        />
      ) : null}

      <Card title="Question" className="!rounded-xl">
        <Paragraph className="!mb-0 text-slate-500">{data.question}</Paragraph>
      </Card>

      {data.closure ? (
        <Card title="Admin Note" className="!rounded-xl">
          <div className="rounded-lg bg-[#f1f6fe] px-5 py-4">
            <div className="mb-2 flex flex-wrap justify-between gap-3">
              <Text strong className="text-[#06396b]">
                Closed by {data.closure.closedByName ?? "an admin"}
              </Text>
              <Text type="secondary">
                {formatDateTime(data.closure.closedAt)}
              </Text>
            </div>
            <Paragraph className="!mb-0 whitespace-pre-wrap text-[#17304d]">
              {data.closure.note}
            </Paragraph>
          </div>
        </Card>
      ) : null}

      <Modal
        title="Close This Ticket"
        open={isCloseModalOpen}
        onCancel={() => setIsCloseModalOpen(false)}
        destroyOnHidden
        footer={[
          <Button
            variant="outline"
            size="lg"
            shape="round"
            className="font-sans !font-bold text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !rounded-full"
            key="cancel"
            onClick={() => setIsCloseModalOpen(false)}
          >
            Cancel
          </Button>,
          <Button
            variant="outline"
            size="lg"
            shape="round"
            className="font-sans text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !rounded-full !border-[#b82a24] !bg-[#b82a24] !font-semibold !text-white"
            key="submit"
            loading={closeTicket.isLoading}
            onClick={() => closeForm.submit()}
          >
            Update Status
          </Button>,
        ]}
      >
        <Form
          form={closeForm}
          layout="vertical"
          requiredMark={false}
          onFinish={(values) => void submitClose(values)}
        >
          <Form.Item label="Status">
            <Input value="Closed" disabled />
          </Form.Item>
          <Form.Item
            label="Admin Note"
            name="note"
            rules={[
              {
                required: true,
                whitespace: true,
                message: "Please write an admin note.",
              },
              {
                max: 2000,
                message: "Admin note must be 2000 characters or fewer.",
              },
            ]}
          >
            <Input.TextArea
              rows={4}
              placeholder="Why is this ticket being closed?"
              showCount
              maxLength={2000}
            />
          </Form.Item>
          <Paragraph className="!mb-0 text-body-sm text-slate-500">
            Once closed, the requester can no longer receive responses on this
            ticket.
          </Paragraph>
        </Form>
      </Modal>

      {isComposing ? (
        <Card
          title={
            <Space>
              <span>Compose Response</span>
              <Button
                variant="outline"
                size="md"
                shape="round"
                className="font-sans !font-bold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                icon={<PaperClipOutlined />}
                onClick={() => setIsUploadModalOpen(true)}
              >
                Add Attachments
              </Button>
            </Space>
          }
          className="!rounded-xl"
        >
          <Form form={form} layout="vertical">
            <Form.Item
              name="message"
              label="Message"
              rules={[
                { required: true, message: "Response message is required." },
              ]}
            >
              <Input.TextArea rows={5} />
            </Form.Item>
          </Form>

          {attachments.length ? (
            <div className="mb-5 flex flex-wrap gap-3">
              {attachments.map((attachment, index) => (
                <AttachmentPreviewTile
                  key={attachment.id}
                  attachment={attachment}
                  index={index}
                  onRemove={() =>
                    setAttachments((current) =>
                      current.filter((item) => item.id !== attachment.id),
                    )
                  }
                />
              ))}
            </div>
          ) : null}

          <div className="flex justify-end">
            <Button
              variant="outline"
              size="lg"
              shape="round"
              className="font-sans text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !rounded-full !border-[#b82a24] !bg-[#b82a24] !font-semibold !text-white"
              loading={respond.isLoading}
              disabled={isUploadingAttachments}
              onClick={() => void confirmSend()}
            >
              Send Response
            </Button>
          </div>

          <Modal
            title="Upload Attachments"
            open={isUploadModalOpen}
            footer={null}
            onCancel={() => setIsUploadModalOpen(false)}
            destroyOnHidden
          >
            <div className="grid gap-4">
              <FileUploadDropzone
                accept={ACCEPTED_MEDICAL_ATTACHMENT_TYPES.join(",")}
                multiple
                title="Click to upload or drag and drop"
                hint="PNG, JPEG, PDF, DOC, DOCX, TXT, or CSV up to 5MB each"
                onFilesSelected={(files) =>
                  files.forEach(startAttachmentUpload)
                }
              />

              {pendingUploads.length || attachments.length ? (
                <div className="flex flex-wrap gap-3">
                  {attachments.map((attachment, index) => (
                    <AttachmentPreviewTile
                      key={attachment.id}
                      attachment={attachment}
                      index={index}
                      onRemove={() =>
                        setAttachments((current) =>
                          current.filter((item) => item.id !== attachment.id),
                        )
                      }
                    />
                  ))}

                  {pendingUploads.map((pending) => (
                    <PendingAttachmentPreviewTile
                      key={pending.id}
                      pending={pending}
                      onRetry={() => retryAttachmentUpload(pending.id)}
                      onRemove={() => removePendingUpload(pending.id)}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          </Modal>
        </Card>
      ) : (
        <Card title="Conversation" className="!rounded-xl">
          {data.conversations.length ? (
            <div className="grid gap-4">
              {data.conversations.map((conversation) => (
                <ConversationMessage
                  key={conversation.id}
                  requestId={data.id}
                  conversation={conversation}
                />
              ))}
              {data.status === "awaiting-response" ? (
                <div className="rounded-lg bg-[#fff7ed] px-5 py-4 text-[#d45b08]">
                  Awaiting further response or confirmation from the requester.
                </div>
              ) : null}
            </div>
          ) : (
            <div className="grid place-items-center rounded-xl bg-[#fff7f7] px-5 py-10 text-center text-[#b82a24]">
              <MessageOutlined className="mb-3 text-3xl" />
              <Text className="!text-[#b82a24]">
                No responses yet. Click Respond to send a reply.
              </Text>
              {canRespond ? (
                <Button
                  variant="outline"
                  size="lg"
                  shape="round"
                  className="font-sans text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 mt-4 !rounded-full !border-[#b82a24] !bg-[#b82a24] !font-semibold !text-white"
                  onClick={() => setIsComposing(true)}
                >
                  Respond
                </Button>
              ) : null}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
