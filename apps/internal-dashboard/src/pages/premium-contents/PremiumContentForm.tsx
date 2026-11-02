import { Button } from "@repo/ui/button";
import {
  ArrowLeftOutlined,
  DeleteOutlined,
  PictureOutlined,
  VideoCameraOutlined,
} from "@ant-design/icons";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert,
  Form,
  Input,
  Progress,
  Radio,
  Select,
  Space,
  Tag,
  Typography,
} from "antd";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { parseVideoUrl } from "@repo/shared-schema";
import type { PremiumContentDto } from "@repo/shared-schema/v1";
import { RichTextEditor } from "../../components/RichTextEditor";
import { FileUploadDropzone } from "../../components/upload/FileUploadDropzone";
import {
  toUploadImageError,
  uploadProductImage,
  validateImageFile,
  type UploadImageError,
} from "../../hooks/media";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  assessPremiumContentPublishReadiness,
  premiumContentFormSchema,
  valuesFromPremiumContent,
  type PremiumContentFormValues,
} from "./premiumContentFormSchema";
import { PremiumVideoPlayer } from "./PremiumVideoPlayer";

export type PremiumContentSubmitIntent = "draft" | "publish";

type PremiumContentFormProps = {
  mode: "create" | "edit";
  title: string;
  initialPremiumContent?: PremiumContentDto;
  isSubmitting: boolean;
  isPublishing?: boolean;
  submitError?: unknown;
  onBack: () => void;
  onCancel: () => void;
  onSubmit: (
    values: PremiumContentFormValues,
    intent: PremiumContentSubmitIntent,
  ) => Promise<void> | void;
};

type PendingUpload = {
  file: File;
  objectUrl: string;
  status: "uploading" | "error";
  progress: number;
  error: UploadImageError | null;
};

const { Text } = Typography;

function SectionHeader({ title }: { title: string }) {
  return (
    <div className="col-span-full mt-4 mb-2 border-b border-[#d9e2ea] pb-2 first:mt-0">
      <Text strong className="text-[14px] text-[#06396b]">
        {title}
      </Text>
    </div>
  );
}

export function PremiumContentForm({
  mode,
  title,
  initialPremiumContent,
  isSubmitting,
  isPublishing = false,
  submitError,
  onBack,
  onCancel,
  onSubmit,
}: PremiumContentFormProps) {
  const form = useForm<PremiumContentFormValues>({
    resolver: zodResolver(premiumContentFormSchema),
    defaultValues: valuesFromPremiumContent(initialPremiumContent),
    mode: "onBlur",
    shouldFocusError: true,
  });
  const { control, formState, handleSubmit, reset, setValue, watch } = form;
  const watchedValues = watch();
  const contentType = watch("type");
  const hydratedId = useRef<string | null>(null);
  const hydratedVersion = useRef<string | null>(null);
  const [newerDataAvailable, setNewerDataAvailable] = useState(false);
  const [pendingUpload, setPendingUpload] = useState<PendingUpload | null>(
    null,
  );
  const pendingUploadRef = useRef<PendingUpload | null>(null);
  const apiError = submitError ? toDashboardApiError(submitError) : null;
  const isUploading = pendingUpload?.status === "uploading";
  const formDisabled = isSubmitting || isUploading;
  const publishReadiness = assessPremiumContentPublishReadiness(watchedValues);
  const publishDisabled =
    formDisabled || isPublishing || !publishReadiness.ready;

  useEffect(() => {
    pendingUploadRef.current = pendingUpload;
  }, [pendingUpload]);

  useEffect(() => {
    return () => {
      if (pendingUploadRef.current) {
        URL.revokeObjectURL(pendingUploadRef.current.objectUrl);
      }
    };
  }, []);

  useEffect(() => {
    if (!initialPremiumContent) return;

    const idChanged = hydratedId.current !== initialPremiumContent.id;
    const versionChanged =
      hydratedVersion.current !== initialPremiumContent.updatedAt;

    if (idChanged) {
      reset(valuesFromPremiumContent(initialPremiumContent));
      hydratedId.current = initialPremiumContent.id;
      hydratedVersion.current = initialPremiumContent.updatedAt;
      setNewerDataAvailable(false);
      return;
    }

    if (!versionChanged) return;
    if (formState.isDirty) {
      setNewerDataAvailable(true);
      return;
    }

    reset(valuesFromPremiumContent(initialPremiumContent));
    hydratedVersion.current = initialPremiumContent.updatedAt;
    setNewerDataAvailable(false);
  }, [formState.isDirty, initialPremiumContent, reset]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!formState.isDirty || isSubmitting) return;
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [formState.isDirty, isSubmitting]);

  const confirmIfDirty = (next: () => void) => {
    if (
      !formState.isDirty ||
      window.confirm("Discard unsaved premium content changes?")
    ) {
      next();
    }
  };

  const reloadLatest = () => {
    if (!initialPremiumContent) return;
    reset(valuesFromPremiumContent(initialPremiumContent));
    hydratedId.current = initialPremiumContent.id;
    hydratedVersion.current = initialPremiumContent.updatedAt;
    setNewerDataAvailable(false);
  };

  const confirmUnpublish = () => {
    if (
      mode === "edit" &&
      initialPremiumContent?.publicationStatus === "PUBLISHED" &&
      !window.confirm(
        "This premium content is currently published. Saving as a draft will unpublish it. Continue?",
      )
    ) {
      return false;
    }
    return true;
  };

  const submit = (intent: PremiumContentSubmitIntent) =>
    handleSubmit(async (values) => {
      if (intent === "draft" && !confirmUnpublish()) return;
      await onSubmit(values, intent);
    })();

  const startUpload = (file: File) => {
    if (pendingUploadRef.current) {
      URL.revokeObjectURL(pendingUploadRef.current.objectUrl);
    }

    const validationError = validateImageFile(file);
    const objectUrl = URL.createObjectURL(file);

    if (validationError) {
      setPendingUpload({
        file,
        objectUrl,
        status: "error",
        progress: 0,
        error: validationError,
      });
      return;
    }

    setPendingUpload({
      file,
      objectUrl,
      status: "uploading",
      progress: 0,
      error: null,
    });

    uploadProductImage(file, (percent) => {
      setPendingUpload((current) =>
        current ? { ...current, progress: percent } : current,
      );
    })
      .then((response) => {
        URL.revokeObjectURL(objectUrl);
        setPendingUpload(null);
        setValue("thumbnailUrl", response.data.url, {
          shouldDirty: true,
          shouldValidate: true,
        });
        setValue("thumbnailPublicId", response.data.publicId ?? null, {
          shouldDirty: true,
          shouldValidate: true,
        });
      })
      .catch((error) => {
        setPendingUpload((current) =>
          current
            ? { ...current, status: "error", error: toUploadImageError(error) }
            : current,
        );
      });
  };

  const retryUpload = () => {
    const target = pendingUploadRef.current;
    if (!target) return;
    URL.revokeObjectURL(target.objectUrl);
    setPendingUpload(null);
    startUpload(target.file);
  };

  const removeThumbnail = () => {
    if (pendingUploadRef.current) {
      URL.revokeObjectURL(pendingUploadRef.current.objectUrl);
      setPendingUpload(null);
    }
    setValue("thumbnailUrl", null, { shouldDirty: true, shouldValidate: true });
    setValue("thumbnailPublicId", null, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const changeContentType = (value: "ARTICLE" | "VIDEO") => {
    setValue("type", value, { shouldDirty: true, shouldValidate: true });
    if (value === "ARTICLE") {
      setValue("videoUrl", null, { shouldDirty: true, shouldValidate: true });
      setValue("videoPublicId", null, {
        shouldDirty: true,
        shouldValidate: true,
      });
      setValue("shortDescription", null, {
        shouldDirty: true,
        shouldValidate: true,
      });
      setValue("durationMinutes", null, {
        shouldDirty: true,
        shouldValidate: true,
      });
    } else {
      setValue("content", null, { shouldDirty: true, shouldValidate: true });
      setValue("readingTimeMinutes", null, {
        shouldDirty: true,
        shouldValidate: true,
      });
    }
  };

  return (
    <div className="grid gap-6">
      <div className="flex min-h-[52px] flex-col items-stretch justify-between gap-4 rounded-xl bg-white px-5 py-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-center gap-4">
          <Button
            variant="outline"
            size="lg"
            shape="circle"
            className="font-sans !font-bold text-body-md text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !h-9 !w-9 !rounded !border-0 !bg-[#b82a24] !text-white"
            icon={<ArrowLeftOutlined />}
            onClick={() => confirmIfDirty(onBack)}
          />
          <div className="flex min-w-0 items-center gap-3">
            <h2 className="m-0 truncate text-[18px] font-semibold text-[#4b5563]">
              {title}
            </h2>
            {mode === "edit" && initialPremiumContent ? (
              <Tag className="!m-0 !rounded-full !border-0 !bg-[#e3fbf5] !px-3 !py-0.5 !text-xs !font-semibold !text-[#0f9f8a]">
                {initialPremiumContent.publicationStatus === "PUBLISHED"
                  ? "Published"
                  : "Draft"}
              </Tag>
            ) : null}
          </div>
        </div>
        <div className="grid gap-3 sm:flex sm:flex-wrap sm:justify-end">
          <Button
            variant="outline"
            size="lg"
            shape="round"
            className="font-sans text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !h-9 !min-w-[110px] !rounded-full !border-[#b82a24] !font-semibold !text-[#b82a24]"
            onClick={() => confirmIfDirty(onCancel)}
          >
            Cancel
          </Button>
          <Button
            variant="outline"
            size="lg"
            shape="round"
            className="font-sans text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !h-9 !min-w-[120px] !rounded-full !border-[#06396b] !bg-[#06396b] !font-semibold !text-white disabled:!border-[#d7dde5] disabled:!bg-[#d7dde5] disabled:!text-white"
            loading={isSubmitting}
            disabled={formDisabled}
            onClick={() => void submit("draft")}
          >
            Save As Draft
          </Button>
          <Button
            variant="outline"
            size="lg"
            shape="round"
            className="font-sans text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !h-9 !min-w-[124px] !rounded-full !border-[#b82a24] !bg-[#b82a24] !font-semibold !text-white disabled:!border-[#d7dde5] disabled:!bg-[#d7dde5] disabled:!text-white"
            loading={isPublishing}
            disabled={publishDisabled}
            onClick={() => void submit("publish")}
          >
            Save &amp; Publish
          </Button>
        </div>
      </div>

      <div className="grid gap-4 rounded-lg bg-white px-5 py-5 md:px-6">
        {apiError ? (
          <Alert type="error" showIcon message={apiError.message} />
        ) : null}
        {newerDataAvailable ? (
          <Alert
            type="info"
            showIcon
            message="Newer premium content data is available"
            description="Your unsaved changes were preserved."
            action={
              <Button
                variant="outline"
                size="md"
                shape="round"
                className="font-sans !font-bold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                onClick={reloadLatest}
              >
                Reload
              </Button>
            }
          />
        ) : null}

        <Form
          layout="vertical"
          className="product-form-surface grid w-full gap-1"
        >
          <div className="grid gap-x-5 md:grid-cols-2">
            <SectionHeader title="Basic Information" />

            <Controller
              control={control}
              name="title"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Content Title"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message ?? "Max 255 characters"}
                >
                  <Input
                    {...field}
                    disabled={formDisabled}
                    placeholder="e.g., Clinical Guidelines for Cardiovascular Intervention"
                  />
                </Form.Item>
              )}
            />

            <Controller
              control={control}
              name="type"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Content Type"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Radio.Group
                    disabled={formDisabled}
                    value={field.value}
                    onChange={(event) => changeContentType(event.target.value)}
                  >
                    <Radio value="ARTICLE">Article</Radio>
                    <Radio value="VIDEO">Video</Radio>
                  </Radio.Group>
                </Form.Item>
              )}
            />

            <Controller
              control={control}
              name="thumbnailUrl"
              render={({ field, fieldState }) => (
                <Form.Item
                  className="col-span-full"
                  label="Thumbnail"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  {field.value || pendingUpload ? (
                    <div className="relative max-w-[560px] overflow-hidden rounded-2xl border border-[#d9e2ea] bg-[#f8fafc]">
                      <img
                        className="aspect-[16/9] w-full object-cover"
                        src={pendingUpload?.objectUrl ?? field.value ?? ""}
                        alt="Premium content thumbnail"
                      />
                      <Button
                        variant="danger"
                        size="lg"
                        shape="circle"
                        className="font-sans !font-bold text-body-md disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !absolute !right-3 !top-3 !h-10 !w-10 !rounded-xl !bg-white"
                        icon={<DeleteOutlined />}
                        disabled={formDisabled && !pendingUpload}
                        onClick={removeThumbnail}
                        aria-label="Remove thumbnail"
                      />
                      {pendingUpload ? (
                        <div className="absolute inset-x-0 bottom-0 bg-white/95 px-4 py-3">
                          {pendingUpload.status === "uploading" ? (
                            <Progress
                              percent={pendingUpload.progress}
                              size="small"
                            />
                          ) : (
                            <Space>
                              <Text type="danger">
                                {pendingUpload.error?.message}
                              </Text>
                              <Button
                                variant="outline"
                                size="md"
                                shape="round"
                                className="font-sans !font-bold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                                onClick={retryUpload}
                              >
                                Retry
                              </Button>
                            </Space>
                          )}
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <FileUploadDropzone
                      accept="image/png,image/jpeg"
                      disabled={formDisabled}
                      minHeight={144}
                      title="Thumbnail / Cover Image"
                      hint="Supported: JPG, PNG (Max 5 MB) - Recommended: 1000 x 563 px"
                      onFilesSelected={([file]) => {
                        if (file) startUpload(file);
                      }}
                    />
                  )}
                </Form.Item>
              )}
            />

            <SectionHeader title="Content" />

            {contentType === "ARTICLE" ? (
              <>
                <Controller
                  control={control}
                  name="content"
                  render={({ field, fieldState }) => (
                    <Form.Item
                      className="col-span-full"
                      validateStatus={fieldState.error ? "error" : undefined}
                      help={fieldState.error?.message}
                    >
                      <RichTextEditor
                        value={field.value}
                        disabled={formDisabled}
                        placeholder="Write your premium article content here"
                        onBlur={field.onBlur}
                        onChange={field.onChange}
                      />
                    </Form.Item>
                  )}
                />
                <Controller
                  control={control}
                  name="readingTimeMinutes"
                  render={({ field, fieldState }) => (
                    <Form.Item
                      label="Estimated Reading Time"
                      required
                      validateStatus={fieldState.error ? "error" : undefined}
                      help={fieldState.error?.message}
                    >
                      <Input
                        {...field}
                        value={field.value ?? ""}
                        type="number"
                        min={1}
                        disabled={formDisabled}
                        suffix="Minute(s) read"
                        placeholder="0"
                      />
                    </Form.Item>
                  )}
                />
              </>
            ) : (
              <>
                <Controller
                  control={control}
                  name="videoUrl"
                  render={({ field, fieldState }) => (
                    <Form.Item
                      className="col-span-full"
                      label="Video URL"
                      required
                      validateStatus={fieldState.error ? "error" : undefined}
                      help={
                        fieldState.error?.message ??
                        "Paste a YouTube link or a Google Drive link shared as \"Anyone with the link\"."
                      }
                    >
                      <Input
                        {...field}
                        value={field.value ?? ""}
                        disabled={formDisabled}
                        prefix={
                          <VideoCameraOutlined className="text-[#c93531]" />
                        }
                        placeholder="https://www.youtube.com/watch?v=… or https://drive.google.com/file/d/…/view"
                      />
                      {field.value && !fieldState.error && parseVideoUrl(field.value) ? (
                        <div className="mt-3 max-w-[560px]">
                          <PremiumVideoPlayer
                            id="video-preview"
                            title="Video preview"
                            url={field.value}
                          />
                        </div>
                      ) : null}
                    </Form.Item>
                  )}
                />
                <Controller
                  control={control}
                  name="shortDescription"
                  render={({ field, fieldState }) => (
                    <Form.Item
                      label="Short Description"
                      required
                      validateStatus={fieldState.error ? "error" : undefined}
                      help={fieldState.error?.message}
                    >
                      <Input.TextArea
                        {...field}
                        value={field.value ?? ""}
                        disabled={formDisabled}
                        rows={4}
                        placeholder="Briefly describe what HCPs will learn from this content"
                      />
                    </Form.Item>
                  )}
                />
                <Controller
                  control={control}
                  name="durationMinutes"
                  render={({ field, fieldState }) => (
                    <Form.Item
                      label="Video Duration"
                      required
                      validateStatus={fieldState.error ? "error" : undefined}
                      help={fieldState.error?.message}
                    >
                      <Input
                        {...field}
                        value={field.value ?? ""}
                        type="number"
                        min={1}
                        disabled={formDisabled}
                        suffix="Minute(s)"
                        placeholder="Auto-filled or enter duration"
                      />
                    </Form.Item>
                  )}
                />
              </>
            )}

            <Controller
              control={control}
              name="information"
              render={({ field, fieldState }) => (
                <Form.Item
                  className="col-span-full"
                  label="Information"
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={
                    fieldState.error?.message ??
                    "Shown in the \"Information\" section of the content detail page."
                  }
                >
                  <Input.TextArea
                    {...field}
                    value={field.value ?? ""}
                    disabled={formDisabled}
                    rows={5}
                    maxLength={10000}
                    placeholder="Add further information HCPs should know about this content"
                  />
                </Form.Item>
              )}
            />

            <SectionHeader title="Specifications" />
            <Controller
              control={control}
              name="accessType"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Access Type"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Select
                    {...field}
                    allowClear
                    disabled={formDisabled}
                    placeholder="Select Access Type"
                    value={field.value ?? undefined}
                    onChange={(value) => field.onChange(value ?? null)}
                    options={[
                      { value: "HCP_ONLY", label: "HCP Only" },
                      { value: "SUBSCRIPTION", label: "Subscription" },
                      { value: "INVITED_HCP", label: "Invited HCP" },
                    ]}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="contentOwner"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Content Owner"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input
                    {...field}
                    value={field.value ?? ""}
                    disabled={formDisabled}
                    placeholder="e.g., Dexa Nigeria Medical Affairs"
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="copyrightStatus"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Copyright Status"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Select
                    {...field}
                    allowClear
                    disabled={formDisabled}
                    placeholder="Select copyright status"
                    value={field.value ?? undefined}
                    onChange={(value) => field.onChange(value ?? null)}
                    options={[
                      {
                        value: "CLEARED_FOR_PUBLICATION",
                        label: "Cleared for Publication",
                      },
                      { value: "LICENSED", label: "Licensed" },
                      {
                        value: "PERMISSION_GRANTED",
                        label: "Permission Granted",
                      },
                      {
                        value: "INTERNAL_USE_ONLY",
                        label: "Internal Use Only",
                      },
                    ]}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="lastReviewed"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Last Reviewed"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input
                    {...field}
                    value={field.value ?? ""}
                    type="date"
                    disabled={formDisabled}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="source"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Source"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input
                    {...field}
                    value={field.value ?? ""}
                    disabled={formDisabled}
                    prefix={<PictureOutlined className="hidden" />}
                    placeholder="e.g., Nigerian Cardiac Society Clinical Practice Guidelines 2025"
                  />
                </Form.Item>
              )}
            />
          </div>
        </Form>
      </div>
    </div>
  );
}
