import { Button } from "@repo/ui";
import { CloseOutlined, PaperClipOutlined } from "@ant-design/icons";
import {
  Alert,
  Avatar,
  Form,
  Input,
  Modal,
  Progress,
  Select,
  message,
} from "antd";
import { useRef, useState } from "react";
import { postInputSchema, type PostInput } from "@repo/shared-schema";
import { uploadMedicalAttachment } from "../../hooks/media";
import { usePostActions, usePostSpaceOptions } from "../../hooks/posts";
import { useAuthSession } from "../../hooks/useAuth";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { PostAttachments, type AttachmentPreview } from "./PostAttachments";
import {
  MAX_POST_ATTACHMENTS,
  POST_ACCEPT,
  validatePostFile,
} from "./postHelpers";

export function CreatePostModal({ onClose }: { onClose: () => void }) {
  const { user } = useAuthSession();
  const [form] = Form.useForm();
  const [search, setSearch] = useState("");
  const spaces = usePostSpaceOptions(search);
  const actions = usePostActions();
  const [attachments, setAttachments] = useState<AttachmentPreview[]>([]);
  const [uploading, setUploading] = useState(false);
  const uploadLock = useRef(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string>();
  const busy = uploading || actions.isLoading;
  const options = (spaces.data?.pages.flatMap((page) => page.data) ?? []).map(
    (space) => ({ value: space.id, label: space.name }),
  );
  async function upload(files: File[]) {
    if (uploadLock.current) return;
    if (attachments.length + files.length > MAX_POST_ATTACHMENTS) {
      message.error("You can attach up to 20 files.");
      return;
    }
    const invalid = files.map(validatePostFile).find(Boolean);
    if (invalid) {
      message.error(invalid);
      return;
    }
    uploadLock.current = true;
    setUploading(true);
    setError(undefined);
    setProgress(0);
    try {
      // Sequential uploads keep selection order stable and limit memory/network use.
      for (let index = 0; index < files.length; index++) {
        const file = files[index];
        const { data } = await uploadMedicalAttachment(file, (percent) =>
          setProgress(Math.round((index * 100 + percent) / files.length)),
        );
        const isPdf = data.format.toLowerCase() === "pdf";
        const mimeType = isPdf
          ? "application/pdf"
          : ["jpg", "jpeg"].includes(data.format.toLowerCase())
            ? "image/jpeg"
            : data.format.toLowerCase() === "png"
              ? "image/png"
              : null;
        if (!mimeType)
          throw new Error("The uploaded file is not a supported image or PDF.");
        setAttachments((current) => [
          ...current,
          {
            id: crypto.randomUUID(),
            type: isPdf ? "PDF" : "IMAGE",
            url: data.url,
            publicId: data.publicId,
            fileName: file.name,
            mimeType,
            sizeBytes: data.byteSize,
            sortOrder: current.length,
          },
        ]);
      }
    } catch (err) {
      setError(toDashboardApiError(err).message);
    } finally {
      uploadLock.current = false;
      setUploading(false);
    }
  }
  async function submit(
    values: Pick<PostInput, "spaceIds" | "title" | "caption">,
  ) {
    const parsed = postInputSchema.safeParse({
      ...values,
      attachments: attachments.map(({ id: _id, ...file }, sortOrder) => ({
        ...file,
        sortOrder,
      })),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the post fields.");
      return;
    }
    setError(undefined);
    try {
      await actions.mutateAsync({ type: "create", input: parsed.data });
      message.success("Post published successfully");
      onClose();
    } catch (err) {
      setError(toDashboardApiError(err).message);
    }
  }
  return (
    <Modal
      open
      centered
      title={
        <div className="flex items-center justify-between gap-4">
          <span>Create Post</span>
          <Button
            size="sm"
            variant="ghost"
            aria-label="Close create post"
            disabled={busy}
            onClick={onClose}
          >
            <CloseOutlined />
          </Button>
        </div>
      }
      width="100%"
      onCancel={() => {
        if (!busy) onClose();
      }}
      maskClosable={false}
      closable={false}
      className="create-post-modal max-w-4xl [&_.ant-modal-title]:text-2xl [&_.ant-modal-title]:font-semibold"
      classNames={{
        content: "!overflow-hidden !rounded-3xl !p-0",
        header: "!m-0 !bg-navy-100 !p-5 sm:!px-9 sm:!py-6",
        body: "max-h-[calc(100dvh-15rem)] overflow-y-auto !p-5 sm:!px-9 sm:!py-6",
        footer: "!m-0 border-t border-slate-200 !px-5 !py-4 sm:!px-9 sm:!py-6",
      }}
      footer={
        <div className="flex justify-end gap-3">
          <Button size="lg" variant="outline" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            size="lg"
            variant="primary"
            loading={actions.isLoading}
            disabled={uploading}
            onClick={() => form.submit()}
          >
            Posting
          </Button>
        </div>
      }
    >
      <div className="mb-8 flex items-center gap-4">
        <Avatar size={56} src={user?.avatarUrl} className="!bg-brand-500">
          {user?.name?.slice(0, 1) ?? "A"}
        </Avatar>
        <span className="font-display text-xl font-semibold">
          {user?.name ?? "Admin"}
        </span>
      </div>
      {error && (
        <Alert className="mb-4" type="error" showIcon message={error} />
      )}
      <Form
        name="create-post"
        form={form}
        layout="vertical"
        requiredMark
        onFinish={submit}
        disabled={busy}
        className="[&_.ant-form-item]:mb-7 [&_.ant-form-item-label>label]:text-base [&_.ant-form-item-label>label]:font-medium [&_.ant-form-item-extra]:mt-2 [&_.ant-form-item-extra]:text-slate-500 [&_.ant-input]:rounded-2xl [&_.ant-select-selector]:rounded-2xl"
      >
        <Form.Item
          name="spaceIds"
          label="Spaces"
          rules={[
            {
              required: true,
              type: "array",
              min: 1,
              message: "Select at least one space",
            },
          ]}
          extra="You can select multiple spaces"
        >
          <Select
            mode="multiple"
            size="large"
            placeholder="Select Spaces"
            showSearch
            filterOption={false}
            onSearch={setSearch}
            loading={spaces.isFetching}
            options={options}
            onPopupScroll={(event) => {
              const target = event.target as HTMLElement;
              if (
                target.scrollTop + target.clientHeight >=
                  target.scrollHeight - 30 &&
                spaces.hasNextPage &&
                !spaces.isFetchingNextPage
              )
                void spaces.fetchNextPage();
            }}
            notFoundContent={
              spaces.isError
                ? "Unable to load spaces. Please retry."
                : spaces.isFetching
                  ? "Loading spaces…"
                  : "No active spaces found"
            }
          />
        </Form.Item>
        {spaces.isError && (
          <Button className="mb-4" onClick={() => void spaces.refetch()}>
            Retry loading spaces
          </Button>
        )}
        <Form.Item
          name="title"
          label="Title"
          rules={[
            { required: true, whitespace: true, message: "Enter a title" },
            { max: 255 },
          ]}
        >
          <Input size="large" placeholder="Input title" maxLength={255} />
        </Form.Item>
        <Form.Item
          name="caption"
          label="Caption"
          rules={[
            { required: true, whitespace: true, message: "Enter a caption" },
            { max: 20000 },
          ]}
        >
          <Input.TextArea
            placeholder="Input caption"
            rows={5}
            maxLength={20000}
          />
        </Form.Item>
      </Form>
      <PostAttachments
        attachments={attachments}
        onRemove={
          busy
            ? undefined
            : (id) =>
                setAttachments((current) =>
                  current.filter((file) => file.id !== id),
                )
        }
      />
      {uploading && (
        <Progress percent={progress} aria-label="Attachment upload progress" />
      )}
      <label
        className={`mt-6 flex items-center gap-3 rounded-lg border border-dashed border-red-400 bg-red-50/50 p-4 text-lg text-brand-500 ${busy ? "cursor-wait opacity-50" : "cursor-pointer"}`}
      >
        <PaperClipOutlined className="text-2xl" /> Add Attachments
        <input
          className="sr-only"
          aria-label="Add attachments"
          type="file"
          accept={POST_ACCEPT}
          multiple
          disabled={busy}
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = "";
            if (files.length) void upload(files);
          }}
        />
      </label>
      <p className="mt-2 text-xs text-slate-500">
        PNG, JPEG or PDF · Up to 5 MB per file · Maximum 20 files
      </p>
    </Modal>
  );
}
