import { Button } from "@repo/ui/button";
import {
  ArrowLeftOutlined,
  ClockCircleOutlined,
  FileTextOutlined,
  LockOutlined,
  PaperClipOutlined,
} from "@ant-design/icons";
import { Alert, Card, Input, Spin, Tag, message } from "antd";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { SAFETY_ATTACHMENT_MAX_FILES } from "@repo/shared-schema";
import type { SafetyMedicalConversationDto } from "@repo/shared-schema/v1";
import { useConfirm } from "../../components/confirm";
import { ImagePreviewModal } from "../../components/ImagePreviewModal";
import { PrivateAttachmentList } from "../../components/PrivateAttachmentList";
import { PrivateUploadList } from "../../components/PrivateUploadList";
import {
  PRIVATE_ATTACHMENT_ACCEPT,
  usePrivateAttachmentUploads,
} from "../../hooks/usePrivateAttachmentUploads";
import {
  createHcpMedicalAttachmentDownload,
  createHcpMedicalUpload,
  refreshHcpMedicalInquiries,
  useHcpMedicalInquiryDetail,
  useReplyHcpMedicalInquiry,
} from "../../hooks/hcp-medical-inquiries";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  formatDateTime,
  medicalReportCode,
} from "../safety/safetyReportHelpers";
import {
  hcpCanRespond,
  hcpMedicalStatusColor,
  hcpMedicalStatusLabel,
} from "./hcpMedicalInformationHelpers";

const MESSAGE_MAX_LENGTH = 5000;

function attachmentName(url: string) {
  try {
    return decodeURIComponent(
      new URL(url).pathname.split("/").filter(Boolean).pop() ?? url,
    );
  } catch {
    return url;
  }
}

function isImageUrl(url: string) {
  return /\.(png|jpe?g)(?:$|\?)/i.test(url);
}

function SectionCard({
  title,
  children,
}: {
  title: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="!rounded-xl">
      <h2 className="mb-4 font-display text-body-md font-bold text-navy-500">
        {title}
      </h2>
      {children}
    </Card>
  );
}

function InfoField({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="grid gap-1">
      <span className="text-caption text-gray-captionGray">{label}</span>
      <span className="break-words text-body-sm text-gray-darkCharcoal">
        {value || "-"}
      </span>
    </div>
  );
}

function Notice({
  icon,
  children,
  tone,
}: {
  icon: ReactNode;
  children: ReactNode;
  tone: "orange" | "slate";
}) {
  return (
    <div
      className={`flex items-center gap-2 rounded-lg px-4 py-3 text-body-sm ${tone === "orange"
        ? "bg-orange-50 text-orange-600"
        : "bg-slate-100 text-gray-captionGray"
        }`}
    >
      {icon}
      <span>{children}</span>
    </div>
  );
}

function ConversationMessage({
  requestId,
  conversation,
  onPreviewImage,
}: {
  requestId: string;
  conversation: SafetyMedicalConversationDto;
  onPreviewImage: (url: string) => void;
}) {
  const isAdmin = conversation.senderType === "admin";

  return (
    <div className={`rounded-lg p-4 ${isAdmin ? "bg-navy-50" : "bg-brand-50"}`}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <span className="text-caption font-semibold text-navy-500">
          {conversation.senderName}{" "}
          {isAdmin ? "(Medical Representative)" : "(Requester)"}
        </span>
        <span className="text-caption text-gray-captionGray">
          {formatDateTime(conversation.createdAt)}
        </span>
      </div>
      <p className="whitespace-pre-line text-body-sm text-gray-darkCharcoal">
        {conversation.message}
      </p>
      {conversation.attachmentUrls.length ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {conversation.attachmentUrls.map((url) => {
            const content = (
              <>
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-navy-50 text-navy-500">
                  <FileTextOutlined />
                </span>
                <span className="min-w-0 truncate text-body-sm font-semibold text-navy-500">
                  {attachmentName(url)}
                </span>
              </>
            );
            const chipClass =
              "flex min-w-0 items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left";
            return isImageUrl(url) ? (
              <Button
                key={url}
                variant="ghost"
                className={`${chipClass} !h-auto !justify-start !font-normal hover:!bg-white`}
                onClick={() => onPreviewImage(url)}
              >
                {content}
              </Button>
            ) : (
              <a
                key={url}
                href={url}
                target="_blank"
                rel="noreferrer"
                className={chipClass}
              >
                {content}
              </a>
            );
          })}
        </div>
      ) : null}
      {conversation.attachments.length ? (
        <div className="mt-4">
          <PrivateAttachmentList
            attachments={conversation.attachments}
            getDownloadLink={(attachmentId) =>
              createHcpMedicalAttachmentDownload(requestId, attachmentId)
            }
          />
        </div>
      ) : null}
    </div>
  );
}

/** One of the signed-in HCP's own medical information requests. */
export function HcpMedicalInformationDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const request = useHcpMedicalInquiryDetail(id);
  const reply = useReplyHcpMedicalInquiry(id ?? "0");
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const composeRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploads = usePrivateAttachmentUploads(createHcpMedicalUpload);
  const data = request.data?.data;
  const canRespond = data ? hcpCanRespond(data.status) : false;

  useEffect(() => {
    if (composing)
      composeRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
  }, [composing]);

  if (request.isLoading) {
    return (
      <div className="route-loader !min-h-[320px]">
        <Spin size="large" />
      </div>
    );
  }

  if (request.isError || !data) {
    const apiError = request.error ? toDashboardApiError(request.error) : null;
    return (
      <Alert
        type="error"
        showIcon
        message={apiError?.message ?? "Unable to load this request."}
        action={
          <Button
            variant="outline"
            size="md"
            shape="round"
            className="!px-4"
            onClick={() => navigate("/hcp/medical-information")}
          >
            Back to list
          </Button>
        }
      />
    );
  }

  const sendResponse = async () => {
    const text = draft.trim();
    if (!text) {
      setDraftError("Please write your message.");
      return;
    }
    if (uploads.uploading) {
      message.warning("Please wait for the attachments to finish uploading.");
      return;
    }
    const attachmentTokens = uploads.tokens;
    // The dialog shows its own loading state and keeps an error inline.
    const confirmed = await confirm({
      intent: "send",
      onConfirm: () => reply.mutateAsync({ message: text, attachmentTokens }),
    });
    if (confirmed === null) return;
    setDraft("");
    uploads.reset();
    setComposing(false);
    message.success("Your response has been sent.");
    await refreshHcpMedicalInquiries(queryClient);
  };

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="font-display text-heading-5 font-bold text-navy-500">
          Medical Information Detail
        </h1>
        <p className="mt-1 text-body-sm text-slate-500">
          Review and respond to medical information requests.
        </p>
      </div>

      <Card className="!rounded-xl !border-0 [&_.ant-card-body]:!px-4 [&_.ant-card-body]:!py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              size="md"
              aria-label="Back"
              className="!px-3"
              icon={<ArrowLeftOutlined />}
              onClick={() => navigate("/hcp/medical-information")}
            />
            <span className="font-display text-body-lg font-bold text-navy-500">
              Request {medicalReportCode(data.id)}
            </span>
            <Tag
              color={hcpMedicalStatusColor(data.status)}
              className="!m-0 !rounded-full"
            >
              {hcpMedicalStatusLabel(data.status)}
            </Tag>
          </div>
          {canRespond && !composing ? (
            <Button
              variant="primary"
              size="md"
              shape="round"
              className="!px-5 font-sans"
              onClick={() => setComposing(true)}
            >
              Respond
            </Button>
          ) : null}
        </div>
      </Card>

      <SectionCard title="Request Information">
        <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          <InfoField label="Reporter Type" value={data.reporterType} />
          <InfoField label="Full Name" value={data.fullName} />
          <InfoField label="Email" value={data.email} />
          <InfoField label="Phone" value={data.phone} />
          <InfoField label="Product of Interest" value={data.productName} />
          <InfoField
            label="Date Submitted"
            value={formatDateTime(data.createdAt)}
          />
        </div>
      </SectionCard>

      <SectionCard title="Question">
        <p className="whitespace-pre-line text-body-sm text-gray-secondaryText">
          “{data.question}”
        </p>
      </SectionCard>

      <SectionCard title="Conversation">
        <div className="grid gap-3">
          {data.conversations.map((conversation) => (
            <ConversationMessage
              key={conversation.id}
              requestId={data.id}
              conversation={conversation}
              onPreviewImage={setPreviewUrl}
            />
          ))}
          {data.status === "new" ? (
            <Notice tone="orange" icon={<ClockCircleOutlined />}>
              Awaiting a response from our Medical Representative.
            </Notice>
          ) : null}
          {data.status === "awaiting-response" ? (
            <Notice tone="orange" icon={<ClockCircleOutlined />}>
              Awaiting further response or confirmation from Admin.
            </Notice>
          ) : null}
          {data.status === "closed" ? (
            <Notice tone="slate" icon={<LockOutlined />}>
              This request is closed and can no longer be answered.
            </Notice>
          ) : null}
        </div>
      </SectionCard>

      {canRespond && composing ? (
        <div ref={composeRef}>
          <SectionCard
            title={
              <span className="flex flex-wrap items-center gap-3">
                Compose Response
                <Button
                  variant="outline"
                  size="sm"
                  shape="round"
                  className="!border-navy-500 !px-3 font-sans !text-navy-500"
                  icon={<PaperClipOutlined />}
                  disabled={uploads.full}
                  onClick={() => fileInputRef.current?.click()}
                >
                  Add Attachments
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept={PRIVATE_ATTACHMENT_ACCEPT}
                  className="hidden"
                  onChange={(event) => {
                    uploads.add(event.target.files);
                    event.target.value = "";
                  }}
                />
              </span>
            }
          >
            <p className="mb-3 text-caption text-gray-captionGray">
              Optional: up to {SAFETY_ATTACHMENT_MAX_FILES} files, PDF, JPG,
              JPEG or PNG, 5MB each.
            </p>
            {uploads.items.length || uploads.error ? (
              <div className="mb-4 grid gap-2">
                <PrivateUploadList
                  items={uploads.items}
                  onRemove={uploads.remove}
                />
                {uploads.error ? (
                  <span className="text-body-xs text-brand-500">
                    {uploads.error}
                  </span>
                ) : null}
              </div>
            ) : null}
            <label className="grid gap-2">
              <span className="text-body-sm font-medium text-gray-darkCharcoal">
                Message<span className="text-brand-500">*</span>
              </span>
              <Input.TextArea
                autoFocus
                rows={4}
                maxLength={MESSAGE_MAX_LENGTH}
                showCount
                status={draftError ? "error" : undefined}
                placeholder="Write your response"
                value={draft}
                onChange={(event) => {
                  setDraft(event.target.value);
                  if (draftError) setDraftError(null);
                }}
              />
              {draftError ? (
                <span className="text-body-xs text-brand-500">
                  {draftError}
                </span>
              ) : null}
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <Button
                variant="outline"
                size="md"
                shape="round"
                className="!px-5 font-sans"
                onClick={() => {
                  setComposing(false);
                  setDraftError(null);
                }}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                size="md"
                shape="round"
                className="!px-5 font-sans"
                disabled={uploads.uploading}
                onClick={() => void sendResponse()}
              >
                Send Response
              </Button>
            </div>
          </SectionCard>
        </div>
      ) : null}

      <ImagePreviewModal
        open={previewUrl !== null}
        src={previewUrl ?? undefined}
        title={previewUrl ? attachmentName(previewUrl) : ""}
        onClose={() => setPreviewUrl(null)}
        footer={
          previewUrl ? (
            <a
              href={previewUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center rounded-full border border-slate-300 px-4 text-body-sm font-semibold text-slate-700"
            >
              Open original
            </a>
          ) : null
        }
      />
    </div>
  );
}
