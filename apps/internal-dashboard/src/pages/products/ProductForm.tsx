import { Button } from "@repo/ui/button";
import {
  ArrowLeftOutlined,
  DeleteOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert,
  Form,
  Input,
  Progress,
  Radio,
  Select,
  Switch,
  Tag,
  Typography,
} from "antd";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
  type Path,
} from "react-hook-form";
import type {
  ProductCategoryOptionDto,
  ProductDto,
} from "@repo/shared-schema/v1";
import { PRODUCT_ATC_CLASSIFICATION_MAX_LENGTH } from "@repo/shared-schema";
import { RichTextEditor } from "../../components/RichTextEditor";
import { DosageFormSelect } from "./DosageFormSelect";
import { FileUploadDropzone } from "../../components/upload/FileUploadDropzone";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  toUploadImageError,
  uploadProductImage,
  validateImageFile,
  type UploadImageError,
} from "../../hooks/media";
import { useProductCategoryOptions } from "../../hooks/products";
import {
  defaultProductFormValues,
  productTypeOptions,
  emptyDosageCard,
  emptyImageCard,
  emptyWarningCard,
  MAX_IMAGES,
  MAX_DOSAGES,
  MAX_WARNINGS,
  productFormSchema,
  valuesFromProduct,
  assessPublishReadiness,
  type ProductFormValues,
} from "./productFormSchema";

export type ProductSubmitIntent = "draft" | "publish";

type ProductFormProps = {
  mode: "create" | "edit";
  title: string;
  initialProduct?: ProductDto;
  isSubmitting: boolean;
  isPublishing?: boolean;
  submitError?: unknown;
  onBack: () => void;
  onCancel: () => void;
  onSubmit: (
    values: ProductFormValues,
    intent: ProductSubmitIntent,
  ) => Promise<void> | void;
};

const { Paragraph, Text } = Typography;

type PendingUpload = {
  id: string;
  file: File;
  objectUrl: string;
  status: "uploading" | "error";
  progress: number;
  error: UploadImageError | null;
};

function SectionHeader({ title }: { title: string }) {
  return (
    <div className="col-span-full mt-8 border-b border-[#d9e2ea] pb-2 mb-2 first:mt-0">
      <Text strong className="text-[16px] text-[#06396b]">
        {title}
      </Text>
    </div>
  );
}

export function ProductForm({
  mode,
  title,
  initialProduct,
  isSubmitting,
  isPublishing = false,
  submitError,
  onBack,
  onCancel,
  onSubmit,
}: ProductFormProps) {
  const categoryOptions = useProductCategoryOptions(100);
  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: valuesFromProduct(initialProduct),
    mode: "onBlur",
    shouldFocusError: true,
  });
  const { control, formState, handleSubmit, reset, setError, watch } = form;
  const dosages = useFieldArray({ control, name: "dosages" });
  const warnings = useFieldArray({ control, name: "warnings" });
  const images = useFieldArray({ control, name: "images" });
  const imageValues = useWatch({ control, name: "images" });
  const watchedValues = watch();
  const hydratedProductId = useRef<string | null>(null);
  const hydratedProductVersion = useRef<string | null>(null);
  const [newerDataAvailable, setNewerDataAvailable] = useState(false);
  const [pendingUploads, setPendingUploads] = useState<PendingUpload[]>([]);
  const pendingUploadsRef = useRef<PendingUpload[]>([]);
  const reservedSlotsRef = useRef(0);
  const apiError = submitError ? toDashboardApiError(submitError) : null;
  const categoryApiError = categoryOptions.error
    ? toDashboardApiError(categoryOptions.error)
    : null;
  const categoryItems = categoryOptions.data?.data ?? [];
  const categoryIds = useMemo(
    () => new Set(categoryItems.map((category) => category.id)),
    [categoryItems],
  );
  const currentCategoryId = initialProduct?.categoryId ?? null;
  const missingCurrentCategory =
    mode === "edit" &&
    currentCategoryId &&
    categoryOptions.data &&
    !categoryIds.has(currentCategoryId);
  const hasUnsafeCategoryState = Boolean(missingCurrentCategory);
  const saveDisabled =
    isSubmitting ||
    categoryOptions.isLoading ||
    categoryOptions.isError ||
    hasUnsafeCategoryState;
  const isAnyImageUploading = pendingUploads.some(
    (pending) => pending.status === "uploading",
  );
  const formDisabled =
    isSubmitting ||
    isAnyImageUploading ||
    categoryOptions.isLoading ||
    hasUnsafeCategoryState;
  const publishReadiness = assessPublishReadiness(watchedValues);
  const publishDisabled =
    isSubmitting ||
    isPublishing ||
    isAnyImageUploading ||
    categoryOptions.isLoading ||
    categoryOptions.isError ||
    hasUnsafeCategoryState ||
    !publishReadiness.ready;

  // Keep a ref in sync so async upload callbacks always read the latest list
  // and never close over a stale `pendingUploads` snapshot.
  useEffect(() => {
    pendingUploadsRef.current = pendingUploads;
  }, [pendingUploads]);

  // Revoke any lingering object URLs when the component unmounts so no stale
  // previews or browser-held blobs leak.
  useEffect(() => {
    return () => {
      pendingUploadsRef.current.forEach((pending) =>
        URL.revokeObjectURL(pending.objectUrl),
      );
    };
  }, []);

  useEffect(() => {
    if (!initialProduct) return;

    const productIdChanged = hydratedProductId.current !== initialProduct.id;
    const productVersionChanged =
      hydratedProductVersion.current !== initialProduct.updatedAt;

    if (productIdChanged) {
      reset(valuesFromProduct(initialProduct));
      hydratedProductId.current = initialProduct.id;
      hydratedProductVersion.current = initialProduct.updatedAt;
      setNewerDataAvailable(false);
      return;
    }

    if (!productVersionChanged) return;
    if (formState.isDirty) {
      setNewerDataAvailable(true);
      return;
    }

    reset(valuesFromProduct(initialProduct));
    hydratedProductVersion.current = initialProduct.updatedAt;
    setNewerDataAvailable(false);
  }, [formState.isDirty, initialProduct, reset]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!formState.isDirty || isSubmitting) return;
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [formState.isDirty, isSubmitting]);

  const reloadLatestProduct = () => {
    if (!initialProduct) return;
    reset(valuesFromProduct(initialProduct));
    hydratedProductId.current = initialProduct.id;
    hydratedProductVersion.current = initialProduct.updatedAt;
    setNewerDataAvailable(false);
  };

  const confirmIfDirty = (next: () => void) => {
    if (
      !formState.isDirty ||
      window.confirm("Discard unsaved product changes?")
    ) {
      next();
    }
  };

  const confirmUnpublish = (): boolean => {
    if (
      mode === "edit" &&
      initialProduct?.publicationStatus === "PUBLISHED" &&
      !window.confirm(
        "This product is currently published. Saving as a draft will unpublish it. Continue?",
      )
    ) {
      return false;
    }
    return true;
  };

  const submit = (intent: ProductSubmitIntent) =>
    handleSubmit(async (values) => {
      if (intent === "draft" && !confirmUnpublish()) return;
      try {
        await onSubmit(values, intent);
      } catch (error) {
        const mappedError = toDashboardApiError(error);
        if (mappedError.kind === "validation") {
          applyServerValidationErrors(mappedError.issues, setError);
        }
      }
    })();

  const categorySelectOptions = categoryItems.map((category) => ({
    value: category.id,
    label: category.status ? category.name : `${category.name} (Inactive)`,
    disabled: !category.status && category.id !== currentCategoryId,
  }));
  const startUpload = (file: File) => {
    // Reserve a slot synchronously so a multi-file drop cannot exceed the cap.
    if (images.fields.length + reservedSlotsRef.current >= MAX_IMAGES) return;

    const validationError = validateImageFile(file);
    if (validationError) {
      const rejected: PendingUpload = {
        id: crypto.randomUUID(),
        file,
        objectUrl: URL.createObjectURL(file),
        status: "error",
        progress: 0,
        error: validationError,
      };
      reservedSlotsRef.current += 1;
      setPendingUploads((current) => [...current, rejected]);
      return;
    }

    const id = crypto.randomUUID();
    const pending: PendingUpload = {
      id,
      file,
      objectUrl: URL.createObjectURL(file),
      status: "uploading",
      progress: 0,
      error: null,
    };
    reservedSlotsRef.current += 1;
    setPendingUploads((current) => [...current, pending]);

    uploadProductImage(file, (percent) => {
      setPendingUploads((current) =>
        current.map((item) =>
          item.id === id ? { ...item, progress: percent } : item,
        ),
      );
    })
      .then((response) => {
        URL.revokeObjectURL(pending.objectUrl);
        reservedSlotsRef.current -= 1;
        setPendingUploads((current) =>
          current.filter((item) => item.id !== id),
        );
        // Read the live list: with a multi-file pick every upload started in
        // the same render, so `images.fields` here is stale (still empty) and
        // would mark each finished upload as primary.
        const current = form.getValues("images");
        images.append({
          ...emptyImageCard(
            response.data.url,
            current.length,
            response.data.publicId,
          ),
          isPrimary: !current.some((image) => image.isPrimary),
        });
      })
      .catch((error) => {
        setPendingUploads((current) =>
          current.map((item) =>
            item.id === id
              ? {
                ...item,
                status: "error",
                error: toUploadImageError(error),
              }
              : item,
          ),
        );
      });
  };

  const retryUpload = (id: string) => {
    const target = pendingUploadsRef.current.find((item) => item.id === id);
    if (!target) return;

    URL.revokeObjectURL(target.objectUrl);
    reservedSlotsRef.current -= 1;
    setPendingUploads((current) => current.filter((item) => item.id !== id));
    startUpload(target.file);
  };

  const removePendingUpload = (id: string) => {
    const pending = pendingUploadsRef.current.find((item) => item.id === id);
    if (pending) {
      URL.revokeObjectURL(pending.objectUrl);
      reservedSlotsRef.current -= 1;
    }
    setPendingUploads((current) => current.filter((item) => item.id !== id));
  };

  const removeImage = (index: number) => {
    const nextImages = form
      .getValues("images")
      .filter((_, candidateIndex) => candidateIndex !== index)
      .map((image, candidateIndex) => ({
        ...image,
        sortOrder: candidateIndex,
      }));

    if (nextImages.length > 0 && !nextImages.some((image) => image.isPrimary)) {
      nextImages[0] = { ...nextImages[0], isPrimary: true };
    }

    form.setValue("images", nextImages, {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  const markPrimaryImage = (index: number) => {
    form.setValue(
      "images",
      form.getValues("images").map((image, candidateIndex) => ({
        ...image,
        isPrimary: candidateIndex === index,
        sortOrder: candidateIndex,
      })),
      { shouldDirty: true, shouldValidate: true },
    );
  };

  return (
    <div className="grid gap-6">
      <div className="flex min-h-[52px] flex-col items-stretch justify-between gap-4 rounded-xl bg-white px-5 py-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 items-center gap-4">
          <Button
            variant="outline"
            size="lg"
            shape="circle"
            className="font-sans !font-semibold text-body-md text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !h-9 !w-9 !rounded !border-0 !bg-[#b82a24] !text-white"
            icon={<ArrowLeftOutlined />}
            onClick={() => confirmIfDirty(onBack)}
          />
          <div className="flex min-w-0 items-center gap-3">
            <h2 className="m-0 truncate text-[20px] font-semibold text-[#4b5563]">
              {title}
            </h2>
            {mode === "edit" && initialProduct ? (
              <Tag className="!m-0 !rounded-full !border-0 !bg-[#f0f2f5] !px-3 !py-0.5 !text-xs !font-semibold !text-[#7a8190]">
                {initialProduct.publicationStatus === "PUBLISHED"
                  ? "Published"
                  : "Draft"}
              </Tag>
            ) : null}
          </div>
        </div>
        <div className="grid gap-3 sm:flex sm:flex-wrap sm:justify-end">
          <Button
            variant="outline"
            size="md"
            shape="round"
            className="font-sans text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !h-9 !min-w-[110px] !rounded-full !border-[#b82a24] !font-semibold !text-[#b82a24]"
            onClick={() => confirmIfDirty(onCancel)}
          >
            Cancel
          </Button>
          <Button
            variant="outline"
            size="md"
            shape="round"
            className="font-sans text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !h-9 !min-w-[120px] !rounded-full !border-[#06396b] !bg-[#06396b] !font-semibold !text-white disabled:!border-[#d7dde5] disabled:!bg-[#d7dde5] disabled:!text-white"
            loading={isSubmitting}
            disabled={saveDisabled}
            onClick={() => void submit("draft")}
          >
            Save As Draft
          </Button>
          <Button
            variant="outline"
            size="md"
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
        {categoryOptions.isError ? (
          <Alert
            type="error"
            showIcon
            message={
              categoryApiError?.message ?? "Unable to load product categories."
            }
            action={
              <Button
                variant="outline"
                size="md"
                shape="round"
                className="font-sans !font-semibold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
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
            message="This product cannot be safely edited"
            description="Its current category is no longer available in the category lookup."
          />
        ) : null}
        {newerDataAvailable ? (
          <Alert
            type="info"
            showIcon
            message="Newer product data is available"
            description="Your unsaved changes were preserved."
            action={
              <Button
                variant="outline"
                size="md"
                shape="round"
                className="font-sans !font-semibold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                onClick={reloadLatestProduct}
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
              name="name"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Product Name"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input
                    {...field}
                    placeholder="Input product name"
                    disabled={formDisabled}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="type"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Type"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Select
                    value={field.value}
                    placeholder="Select type"
                    disabled={formDisabled}
                    options={productTypeOptions}
                    onChange={field.onChange}
                  />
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
                    value={field.value ?? undefined}
                    loading={categoryOptions.isLoading}
                    placeholder="Select category"
                    disabled={formDisabled}
                    options={categorySelectOptions}
                    onChange={field.onChange}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="dosageFormId"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Dosage Form"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <DosageFormSelect
                    value={field.value ?? null}
                    disabled={formDisabled}
                    onChange={(id) =>
                      form.setValue("dosageFormId", id, {
                        shouldDirty: true,
                        shouldValidate: true,
                      })
                    }
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="isActive"
              render={({ field }) => (
                <Form.Item label=" ">
                  <div className="flex h-10 items-center gap-3">
                    <Switch
                      checked={field.value}
                      onChange={field.onChange}
                      disabled={formDisabled}
                    />
                    <Text className="font-medium text-[#1f2937]">Active</Text>
                  </div>
                </Form.Item>
              )}
            />

            <div className="col-span-full">
              <Form.Item label="Product Images" required>
                <div className="flex flex-wrap gap-3">
                  {images.fields.map((field, index) => {
                    const image = imageValues[index] ?? field;
                    return (
                      <div
                        key={field.key}
                        className="relative h-28 aspect-square overflow-hidden rounded-lg border border-[#f1a6a1] bg-white p-2"
                      >
                        <img
                          src={image.imageUrl}
                          alt={`Product image ${index + 1}`}
                          className="h-full w-full object-contain"
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          shape="circle"
                          className="font-sans !font-semibold text-body-md text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !absolute !right-2 !top-2 !h-7 !w-7 !rounded-md !border-0 !bg-[#ffe4e2] !text-[#e23d3a]"
                          icon={<DeleteOutlined />}
                          aria-label={`Remove image ${index + 1}`}
                          disabled={formDisabled}
                          onClick={() => removeImage(index)}
                        />
                        {!image.isPrimary ? (
                          <Button
                            variant="outline"
                            size="sm"
                            shape="round"
                            className="font-sans text-body-md px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !absolute !bottom-2 !left-1 !right-1 !h-6 !whitespace-nowrap !rounded-full !border-[#06396b] !px-1 !text-[11px] !font-semibold !text-[#06396b]"
                            disabled={formDisabled}
                            onClick={() => markPrimaryImage(index)}
                          >
                            Make Primary
                          </Button>
                        ) : null}
                      </div>
                    );
                  })}

                  {pendingUploads.map((pending) => (
                    <div
                      key={pending.id}
                      className="relative h-28 aspect-square overflow-hidden rounded-lg border border-[#f1a6a1] bg-white p-2"
                    >
                      <img
                        src={pending.objectUrl}
                        alt="Pending upload"
                        className="h-full w-full object-contain"
                      />
                      {pending.status === "uploading" ? (
                        <Progress
                          className="!absolute !bottom-2 !left-2 !right-2"
                          percent={pending.progress}
                          showInfo={false}
                          size="small"
                        />
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          shape="round"
                          className="font-sans text-body-md px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !absolute !bottom-2 !left-2 !right-2 !h-6 !rounded-full !border-[#06396b] !px-2 !text-[11px] !font-semibold !text-[#06396b]"
                          onClick={() => retryUpload(pending.id)}
                        >
                          Retry
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        shape="circle"
                        className="font-sans !font-semibold text-body-md text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !absolute !right-2 !top-2 !h-7 !w-7 !rounded-md !border-0 !bg-[#ffe4e2] !text-[#e23d3a]"
                        icon={<DeleteOutlined />}
                        aria-label="Remove pending upload"
                        disabled={pending.status === "uploading"}
                        onClick={() => removePendingUpload(pending.id)}
                      />
                    </div>
                  ))}

                  <FileUploadDropzone
                    accept="image/png,image/jpeg"
                    multiple
                    compact={Boolean(
                      images.fields.length || pendingUploads.length,
                    )}
                    disabled={
                      formDisabled ||
                      isAnyImageUploading ||
                      images.fields.length >= MAX_IMAGES
                    }
                    minHeight={104}
                    hint="PNG, JPG up to 5MB (max 5 images)"
                    onFilesSelected={(files) => {
                      files.forEach((file) => startUpload(file));
                    }}
                  />
                </div>
              </Form.Item>
            </div>

            <SectionHeader title="Product Details" />

            <Controller
              control={control}
              name="indication"
              render={({ field, fieldState }) => (
                <Form.Item
                  className="col-span-full"
                  label="Indication"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <RichTextEditor
                    value={field.value}
                    minHeight={140}
                    placeholder="Input product indication"
                    disabled={formDisabled}
                    onBlur={field.onBlur}
                    onChange={field.onChange}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="composition"
              render={({ field, fieldState }) => (
                <Form.Item
                  className="col-span-full"
                  label="Composition"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <RichTextEditor
                    value={field.value}
                    minHeight={140}
                    placeholder="Input product composition"
                    disabled={formDisabled}
                    onBlur={field.onBlur}
                    onChange={field.onChange}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="package"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Package"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input
                    {...field}
                    value={field.value ?? ""}
                    placeholder="Input package details"
                    disabled={formDisabled}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="flavour"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Flavour"
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input
                    {...field}
                    value={field.value ?? ""}
                    placeholder="Input flavour"
                    disabled={formDisabled}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="atcClassification"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="ATC Classification"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input
                    {...field}
                    value={field.value ?? ""}
                    maxLength={PRODUCT_ATC_CLASSIFICATION_MAX_LENGTH}
                    showCount
                    placeholder="Input ATC code"
                    disabled={formDisabled}
                  />
                </Form.Item>
              )}
            />
          </div>

          <SectionHeader title="Dosage" />

          <div className="grid gap-5 md:grid-cols-2">
            {dosages.fields.map((field, index) => (
              <div
                key={field.key}
                className="relative rounded-lg border border-[#8fc4ff] bg-white p-5"
              >
                <div className="mb-5 flex items-center justify-between gap-3">
                  <Text strong className="text-[14px] text-[#1f2937]">
                    Dosage {index + 1}
                  </Text>
                  {index > 0 ? (
                    <Button
                      variant="outline"
                      size="lg"
                      shape="circle"
                      className="font-sans !font-semibold text-body-md text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !h-8 !w-8 !rounded-md !border-0 !bg-[#ffe4e2] !text-[#e23d3a]"
                      icon={<DeleteOutlined />}
                      aria-label={`Remove dosage ${index + 1}`}
                      disabled={formDisabled}
                      onClick={() => dosages.remove(index)}
                    />
                  ) : null}
                </div>
                <div className="grid">
                  <Controller
                    control={control}
                    name={`dosages.${index}.labelTitle`}
                    render={({ field: labelField, fieldState }) => (
                      <Form.Item
                        label="Label Title"
                        required
                        validateStatus={fieldState.error ? "error" : undefined}
                        help={fieldState.error?.message}
                      >
                        <Input
                          {...labelField}
                          value={labelField.value ?? ""}
                          placeholder={
                            index === 0
                              ? "e.g. 0 to 12 Years Old"
                              : "e.g. 18 Years Old and Above"
                          }
                          disabled={formDisabled}
                        />
                      </Form.Item>
                    )}
                  />
                  <Controller
                    control={control}
                    name={`dosages.${index}.description`}
                    render={({ field: descriptionField, fieldState }) => (
                      <Form.Item
                        label="Description"
                        validateStatus={fieldState.error ? "error" : undefined}
                        help={fieldState.error?.message}
                      >
                        <Input.TextArea
                          {...descriptionField}
                          value={descriptionField.value ?? ""}
                          rows={4}
                          placeholder="Input dosage description"
                          disabled={formDisabled}
                        />
                      </Form.Item>
                    )}
                  />
                </div>
              </div>
            ))}
            <div className="col-span-full flex items-center gap-3">
              <Button
                variant="outline"
                size="lg"
                shape="round"
                className="font-sans text-body-md px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !h-9 !rounded-full !border-[#06396b] !bg-[#06396b] !px-4 !text-xs !font-semibold !text-white"
                icon={<PlusOutlined />}
                disabled={formDisabled || dosages.fields.length >= MAX_DOSAGES}
                onClick={() => dosages.append(emptyDosageCard())}
              >
                Add Dosage Card
              </Button>
              <Text className="text-xs text-[#7a8190]">
                Maximum {MAX_DOSAGES} cards
              </Text>
            </div>
          </div>

          <SectionHeader title="Warning" />

          <div className="grid gap-5 md:grid-cols-2">
            {warnings.fields.map((field, index) => (
              <div
                key={field.key}
                className="relative rounded-lg border border-[#8fc4ff] bg-white p-5"
              >
                <div className="mb-5 flex items-center justify-between gap-3">
                  <Text strong className="text-[14px] text-[#1f2937]">
                    Warning {index + 1}
                  </Text>
                  {index > 0 ? (
                    <Button
                      variant="outline"
                      size="lg"
                      shape="circle"
                      className="font-sans !font-semibold text-body-md text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !h-8 !w-8 !rounded-md !border-0 !bg-[#ffe4e2] !text-[#e23d3a]"
                      icon={<DeleteOutlined />}
                      aria-label={`Remove warning ${index + 1}`}
                      disabled={formDisabled}
                      onClick={() => warnings.remove(index)}
                    />
                  ) : null}
                </div>
                <div className="grid">
                  <Controller
                    control={control}
                    name={`warnings.${index}.labelTitle`}
                    render={({ field: labelField, fieldState }) => (
                      <Form.Item
                        label="Label Title"
                        required
                        validateStatus={fieldState.error ? "error" : undefined}
                        help={fieldState.error?.message}
                      >
                        <Input
                          {...labelField}
                          value={labelField.value ?? ""}
                          placeholder={
                            index === 0
                              ? "e.g. Alcohol"
                              : index === 1
                                ? "e.g. Machinery"
                                : index === 2
                                  ? "e.g. Pregnancy"
                                  : "e.g. Lactation"
                          }
                          disabled={formDisabled}
                        />
                      </Form.Item>
                    )}
                  />
                  <Controller
                    control={control}
                    name={`warnings.${index}.status`}
                    render={({ field: statusField, fieldState }) => (
                      <Form.Item
                        label="Status"
                        required
                        validateStatus={fieldState.error ? "error" : undefined}
                        help={fieldState.error?.message}
                      >
                        <Radio.Group
                          value={statusField.value ?? undefined}
                          onChange={statusField.onChange}
                          disabled={formDisabled}
                          options={[
                            {
                              value: "CONSULT_DOCTOR",
                              label: "Consult Your Doctor",
                            },
                            {
                              value: "NOT_RECOMMENDED",
                              label: "Not Recommended",
                            },
                          ]}
                        />
                      </Form.Item>
                    )}
                  />
                  <Controller
                    control={control}
                    name={`warnings.${index}.description`}
                    render={({ field: descriptionField, fieldState }) => (
                      <Form.Item
                        label="Description"
                        required
                        validateStatus={fieldState.error ? "error" : undefined}
                        help={fieldState.error?.message}
                      >
                        <Input.TextArea
                          {...descriptionField}
                          value={descriptionField.value ?? ""}
                          rows={4}
                          placeholder="Input warning description"
                          disabled={formDisabled}
                        />
                      </Form.Item>
                    )}
                  />
                </div>
              </div>
            ))}
            <div className="col-span-full flex items-center gap-3">
              <Button
                variant="outline"
                size="lg"
                shape="round"
                className="font-sans text-body-md px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !h-9 !rounded-full !border-[#06396b] !bg-[#06396b] !px-4 !text-xs !font-semibold !text-white"
                icon={<PlusOutlined />}
                disabled={
                  formDisabled || warnings.fields.length >= MAX_WARNINGS
                }
                onClick={() => warnings.append(emptyWarningCard())}
              >
                Add Warning Card
              </Button>
              <Text className="text-xs text-[#7a8190]">Maximum 6 cards</Text>
            </div>
          </div>
        </Form>

        <Paragraph className="!mb-0 text-slate-500">
          Drafts may omit category, dosage form, and detail fields. Published
          products require category, dosage form, indication, composition,
          package, ATC classification, at least one dosage and one primary
          image.
        </Paragraph>
        {!publishReadiness.ready ? (
          <Alert
            type="warning"
            showIcon
            message="Complete these fields to enable Save & Publish"
            description={
              <ul className="!mb-0 list-inside list-disc">
                {publishReadiness.missing.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            }
          />
        ) : null}
      </div>
    </div>
  );
}

function applyServerValidationErrors(
  issues: unknown,
  setError: ReturnType<typeof useForm<ProductFormValues>>["setError"],
) {
  if (!Array.isArray(issues)) return;

  issues.forEach((issue) => {
    if (!issue || typeof issue !== "object") return;
    const candidate = issue as { path?: unknown[]; message?: unknown };
    const path = candidate.path ?? [];
    const firstPath = path[0];
    const message =
      typeof candidate.message === "string"
        ? candidate.message
        : "Invalid value.";

    const isFieldArrayEntry =
      (firstPath === "dosages" || firstPath === "warnings") &&
      typeof path[1] === "number" &&
      (path[2] === "labelTitle" ||
        path[2] === "description" ||
        path[2] === "status");

    const isScalarField =
      firstPath === "name" ||
      firstPath === "type" ||
      firstPath === "categoryId" ||
      firstPath === "dosageFormId" ||
      firstPath === "isActive" ||
      firstPath === "indication" ||
      firstPath === "composition" ||
      firstPath === "package" ||
      firstPath === "flavour" ||
      firstPath === "atcClassification";

    if (!isFieldArrayEntry && !isScalarField) return;

    setError(
      (isFieldArrayEntry
        ? path
        : [firstPath]) as unknown as Path<ProductFormValues>,
      { type: "server", message },
      { shouldFocus: true },
    );
  });
}
