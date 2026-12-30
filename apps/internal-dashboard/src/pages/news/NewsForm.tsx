import { Button } from "@repo/ui/button";
import {
  ArrowLeftOutlined,
  DeleteOutlined,
  PictureOutlined,
} from "@ant-design/icons";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert,
  Form,
  Input,
  Progress,
  Select,
  Space,
  Tag,
  Typography,
} from "antd";
import { useEffect, useMemo, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type { NewsCategoryOptionDto, NewsDto } from "@repo/shared-schema/v1";
import { RichTextEditor } from "../../components/RichTextEditor";
import { FileUploadDropzone } from "../../components/upload/FileUploadDropzone";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  toUploadImageError,
  uploadProductImage,
  validateImageFile,
  type UploadImageError,
} from "../../hooks/media";
import { useNewsCategoryOptions } from "../../hooks/news-categories";
import {
  createSlug,
  newsFormSchema,
  valuesFromNews,
  type NewsFormValues,
} from "./newsFormSchema";

export type NewsSubmitIntent = "draft" | "withdraw" | "publish";

export type NewsReviewAction = "submit" | "return" | "approve";

type NewsFormProps = {
  canReview?: boolean;
  onReview?: (action: NewsReviewAction, version: number, reason?: string) => Promise<void>;
  mode: "create" | "edit";
  title: string;
  initialNews?: NewsDto;
  isSubmitting: boolean;
  isPublishing?: boolean;
  canWithdraw?: boolean;
  submitError?: unknown;
  onBack: () => void;
  onCancel: () => void;
  onSubmit: (
    values: NewsFormValues,
    intent: NewsSubmitIntent,
    expectedRevisionVersion?: number,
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
    <div className="col-span-full mt-4 border-b border-[#d9e2ea] pb-2 mb-2 first:mt-0">
      <Text strong className="text-[14px] text-[#06396b]">
        {title}
      </Text>
    </div>
  );
}

export function NewsForm({
  mode,
  title,
  initialNews,
  isSubmitting,
  canWithdraw = false,
  canReview = false,
  onReview,
  submitError,
  onBack,
  onCancel,
  onSubmit,
}: NewsFormProps) {
  const categoryOptions = useNewsCategoryOptions(100);
  const form = useForm<NewsFormValues>({
    resolver: zodResolver(newsFormSchema),
    defaultValues: valuesFromNews(initialNews),
    mode: "onBlur",
    shouldFocusError: true,
  });
  const { control, formState, handleSubmit, reset, setValue, watch } = form;
  const [returnReason, setReturnReason] = useState("");
  const workingVersion = useRef(initialNews?.revisionVersion);
  const displayedReviewState = useRef(initialNews?.reviewState);
  const hydratedNewsId = useRef<string | null>(null);
  const [newerDataAvailable, setNewerDataAvailable] = useState(false);
  const [pendingUpload, setPendingUpload] = useState<PendingUpload | null>(
    null,
  );
  const pendingUploadRef = useRef<PendingUpload | null>(null);
  const apiError = submitError ? toDashboardApiError(submitError) : null;
  const categoryApiError = categoryOptions.error
    ? toDashboardApiError(categoryOptions.error)
    : null;
  const categoryItems = categoryOptions.data?.data ?? [];
  const categoryIds = useMemo(
    () => new Set(categoryItems.map((category) => category.id)),
    [categoryItems],
  );
  const currentCategoryId = initialNews?.categoryId ?? null;
  const missingCurrentCategory =
    mode === "edit" &&
    currentCategoryId &&
    categoryOptions.data &&
    !categoryIds.has(currentCategoryId);
  const hasUnsafeCategoryState = Boolean(missingCurrentCategory);
  const isUploading = pendingUpload?.status === "uploading";
  const formDisabled =
    isSubmitting ||
    isUploading ||
    categoryOptions.isLoading ||
    hasUnsafeCategoryState;
  const saveDisabled =
    isSubmitting ||
    isUploading ||
    categoryOptions.isLoading ||
    categoryOptions.isError ||
    hasUnsafeCategoryState;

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
    if (!initialNews) return;

    const newsIdChanged = hydratedNewsId.current !== initialNews.id;
    const newsVersionChanged =
      workingVersion.current !== initialNews.revisionVersion;

    if (newsIdChanged) {
      workingVersion.current = initialNews.revisionVersion;
      displayedReviewState.current = initialNews.reviewState;
      reset(valuesFromNews(initialNews));
      hydratedNewsId.current = initialNews.id;
      setNewerDataAvailable(false);
      return;
    }

    if (!newsVersionChanged) {
      displayedReviewState.current = initialNews.reviewState;
      return;
    }
    if (formState.isDirty || (canReview && displayedReviewState.current === "SUBMITTED")) {
      setNewerDataAvailable(true);
      return;
    }

    workingVersion.current = initialNews.revisionVersion;
    displayedReviewState.current = initialNews.reviewState;
    reset(valuesFromNews(initialNews));
    setNewerDataAvailable(false);
  }, [canReview, formState.isDirty, initialNews, reset]);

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
    if (!formState.isDirty || window.confirm("Discard unsaved news changes?")) {
      next();
    }
  };

  const reloadLatestNews = () => {
    if (!initialNews) return;
    workingVersion.current = initialNews.revisionVersion;
    displayedReviewState.current = initialNews.reviewState;
    reset(valuesFromNews(initialNews));
    hydratedNewsId.current = initialNews.id;
    setNewerDataAvailable(false);
  };

  const reviewDisabled = formState.isDirty || isSubmitting || newerDataAvailable ||
    workingVersion.current !== initialNews?.revisionVersion || !initialNews?.revisionVersion;

  const confirmUnpublish = () => {
    if (
      mode === "edit" &&
      initialNews?.publicationStatus === "PUBLISHED" &&
      !window.confirm(
        "This news item is currently published. Withdraw the public copy? Your unsaved edits will not be applied.",
      )
    ) {
      return false;
    }
    return true;
  };

  const submit = (intent: NewsSubmitIntent) =>
    handleSubmit(async (values) => {
      if (intent === "withdraw" && !confirmUnpublish()) return;
      await onSubmit(values, intent, workingVersion.current);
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

  const categorySelectOptions = (categoryItems as NewsCategoryOptionDto[]).map(
    (category) => ({
      value: category.id,
      label: category.status ? category.name : `${category.name} (Inactive)`,
      disabled: !category.status && category.id !== currentCategoryId,
    }),
  );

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
            {mode === "edit" && initialNews ? (
              <Tag className="!m-0 !rounded-full !border-0 !bg-[#f0f2f5] !px-3 !py-0.5 !text-xs !font-semibold !text-[#7a8190]">
                {initialNews.publicationStatus === "PUBLISHED"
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
            disabled={saveDisabled}
            onClick={() => void submit("draft")}
          >
            Save As Draft
          </Button>
          {initialNews?.publicationStatus === "PUBLISHED" && canWithdraw ? (
            <Button
              variant="outline"
              disabled={isSubmitting}
              onClick={() => {
                if (confirmUnpublish()) {
                  void Promise.resolve(onSubmit(valuesFromNews(initialNews), "withdraw", workingVersion.current))
                    .catch(() => { /* The form displays the mutation error. */ });
                }
              }}
            >
              Withdraw
            </Button>
          ) : null}
        </div>
      </div>

      {initialNews?.reviewState && onReview ? (
        <div className="grid gap-3 rounded-lg bg-white p-5">
          <Text strong>Revision {initialNews.revisionVersion} · {initialNews.reviewState.toLowerCase()}</Text>
          {initialNews.reviewReason ? <Text>{initialNews.reviewReason}</Text> : null}
          {initialNews.gallery?.map((photo, index) => (
            <a key={index} href={photo.url} target="_blank" rel="noreferrer">
              {photo.altText} · {photo.caption} · {photo.credit}
            </a>
          ))}
          {newerDataAvailable ? <Text>Reload the current revision before reviewing it.</Text> : null}
          {formState.isDirty ? <Text>Save your edits before submitting or reviewing this revision.</Text> : null}
          {initialNews.reviewState === "DRAFT" ? (
            <Button disabled={reviewDisabled}
              onClick={() => void onReview("submit", initialNews.revisionVersion!)}>
              Submit for review
            </Button>
          ) : null}
          {initialNews.reviewState === "SUBMITTED" && canReview ? (
            <>
              <Input.TextArea aria-label="Return explanation" maxLength={2000}
                value={returnReason} onChange={event => setReturnReason(event.target.value)} />
              <div className="flex flex-wrap gap-2">
                <Button variant="outline"
                  disabled={reviewDisabled || !returnReason.trim()}
                  onClick={() => void onReview("return", initialNews.revisionVersion!, returnReason.trim())}>
                  Return for changes
                </Button>
                <Button disabled={reviewDisabled}
                  onClick={() => {
                    if (window.confirm(`Approve and publish revision ${initialNews.revisionVersion}?`)) {
                      void onReview("approve", initialNews.revisionVersion!);
                    }
                  }}>
                  Approve and publish
                </Button>
              </div>
            </>
          ) : null}
        </div>
      ) : null}
      <div className="grid gap-4 rounded-lg bg-white px-5 py-5 md:px-6">
        {apiError ? (
          <Alert type="error" showIcon message={apiError.message} />
        ) : null}
        {categoryOptions.isError ? (
          <Alert
            type="error"
            showIcon
            message={
              categoryApiError?.message ?? "Unable to load news categories."
            }
            action={
              <Button
                variant="outline"
                size="md"
                shape="round"
                className="font-sans !font-bold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                onClick={() => void categoryOptions.refetch()}
              >
                Retry
              </Button>
            }
          />
        ) : null}
        {hasUnsafeCategoryState ? (
          <Alert
            type="warning"
            showIcon
            message="This news item cannot be safely edited"
            description="Its current category is no longer available in the category lookup."
          />
        ) : null}
        {newerDataAvailable ? (
          <Alert
            type="info"
            showIcon
            message="Newer news data is available"
            description="Your unsaved changes were preserved."
            action={
              <Button
                variant="outline"
                size="md"
                shape="round"
                className="font-sans !font-bold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                onClick={reloadLatestNews}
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
            <SectionHeader
              title={mode === "edit" ? "Article Details" : "Basic Information"}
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
                    <div className="relative overflow-hidden rounded-2xl border border-[#d9e2ea] bg-[#f8fafc]">
                      <img
                        className="h-[220px] w-full object-cover md:h-[340px]"
                        src={pendingUpload?.objectUrl ?? field.value ?? ""}
                        alt="News thumbnail"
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
                      hint="PNG, JPG up to 5MB"
                      onFilesSelected={([file]) => {
                        if (file) startUpload(file);
                      }}
                    />
                  )}
                </Form.Item>
              )}
            />

            <Controller
              control={control}
              name="categoryId"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Category"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Select
                    {...field}
                    allowClear
                    loading={categoryOptions.isLoading}
                    disabled={formDisabled}
                    options={categorySelectOptions}
                    placeholder="Select categories"
                    value={field.value ?? undefined}
                    onChange={(value) => field.onChange(value ?? null)}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="title"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Title"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input
                    {...field}
                    disabled={formDisabled}
                    placeholder="Input news title"
                    onChange={(event) => {
                      field.onChange(event);
                      setValue("slug", createSlug(event.target.value), {
                        shouldDirty: true,
                        shouldValidate: true,
                      });
                    }}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="author"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Author"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input
                    {...field}
                    value={field.value ?? ""}
                    disabled={formDisabled}
                    placeholder="Input author name"
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="thumbnailAltText"
              render={({ field, fieldState }) => (
                <Form.Item label="Cover image alt text" help={fieldState.error?.message}
                  validateStatus={fieldState.error ? "error" : undefined}>
                  <Input {...field} value={field.value ?? ""} maxLength={300} disabled={formDisabled} />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="metaDescription"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Meta Description"
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input.TextArea
                    {...field}
                    value={field.value ?? ""}
                    disabled={formDisabled}
                    rows={3}
                    maxLength={300}
                    showCount
                    placeholder="Short description used for search engines and social sharing"
                  />
                </Form.Item>
              )}
            />

            <SectionHeader title="Content" />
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
                    placeholder="Write your news and insight content here"
                    onBlur={field.onBlur}
                    onChange={field.onChange}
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
