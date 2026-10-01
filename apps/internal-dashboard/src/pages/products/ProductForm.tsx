import {
  ArrowLeftOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  PlusOutlined,
  SaveOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  Progress,
  Radio,
  Select,
  Space,
  Switch,
  Tag,
  Typography,
  Upload,
} from "antd";
import type { UploadProps } from "antd";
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
  dosageFormOptions,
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
    <div className="col-span-full mt-2 first:mt-0">
      <Text strong className="text-[#06396b]">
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
        images.append({
          ...emptyImageCard(
            response.data.url,
            images.fields.length,
            response.data.publicId,
          ),
          isPrimary: images.fields.length === 0,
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

  const imageUploadProps: UploadProps = {
    accept: "image/png,image/jpeg",
    multiple: true,
    disabled: formDisabled || images.fields.length >= MAX_IMAGES,
    fileList: [],
    showUploadList: false,
    beforeUpload: (file) => {
      startUpload(file);
      return Upload.LIST_IGNORE;
    },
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
    <Card
      title={
        <Space>
          <Button
            icon={<ArrowLeftOutlined />}
            onClick={() => confirmIfDirty(onBack)}
          />
          <span>{title}</span>
          {mode === "edit" && initialProduct ? (
            <Tag
              color={
                initialProduct.publicationStatus === "PUBLISHED"
                  ? "green"
                  : "default"
              }
            >
              {initialProduct.publicationStatus === "PUBLISHED"
                ? "Published"
                : "Draft"}
            </Tag>
          ) : null}
        </Space>
      }
      extra={
        <Space wrap>
          <Button onClick={() => confirmIfDirty(onCancel)}>Cancel</Button>
          <Button
            type="default"
            icon={<SaveOutlined />}
            loading={isSubmitting}
            disabled={saveDisabled}
            onClick={() => void submit("draft")}
          >
            Save As Draft
          </Button>
          <Button
            type="primary"
            icon={<CheckCircleOutlined />}
            loading={isPublishing}
            disabled={publishDisabled}
            onClick={() => void submit("publish")}
          >
            Save &amp; Publish
          </Button>
        </Space>
      }
    >
      <div className="grid gap-4">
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
                size="small"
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
              <Button size="small" onClick={reloadLatestProduct}>
                Reload
              </Button>
            }
          />
        ) : null}

        <Form layout="vertical" className="grid max-w-[920px] gap-1">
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
              name="categoryId"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Category"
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
              name="dosageForm"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Dosage Form"
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Select
                    value={field.value ?? undefined}
                    placeholder="Select dosage form"
                    disabled={formDisabled}
                    options={dosageFormOptions}
                    onChange={field.onChange}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="isActive"
              render={({ field }) => (
                <Form.Item label="Active">
                  <Switch
                    checked={field.value}
                    onChange={field.onChange}
                    disabled={formDisabled}
                  />
                </Form.Item>
              )}
            />

            <SectionHeader title="Product Details" />

            <Controller
              control={control}
              name="indication"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Indication"
                  className="col-span-full"
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input.TextArea
                    {...field}
                    value={field.value ?? ""}
                    rows={3}
                    placeholder="Input indication"
                    disabled={formDisabled}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="composition"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Composition"
                  className="col-span-full"
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input.TextArea
                    {...field}
                    value={field.value ?? ""}
                    rows={3}
                    placeholder="Input composition"
                    disabled={formDisabled}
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
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input
                    {...field}
                    value={field.value ?? ""}
                    placeholder="Input package"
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
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input
                    {...field}
                    value={field.value ?? ""}
                    placeholder="Input ATC classification"
                    disabled={formDisabled}
                  />
                </Form.Item>
              )}
            />
          </div>

          <SectionHeader title="Dosage" />

          <div className="grid gap-4">
            {dosages.fields.map((field, index) => (
              <Card
                key={field.key}
                size="small"
                title={`Dosage ${index + 1}`}
                extra={
                  <Button
                    type="text"
                    danger
                    icon={<DeleteOutlined />}
                    aria-label={`Remove dosage ${index + 1}`}
                    onClick={() => dosages.remove(index)}
                  />
                }
              >
                <div className="grid gap-x-5 md:grid-cols-2">
                  <Controller
                    control={control}
                    name={`dosages.${index}.labelTitle`}
                    render={({ field: labelField, fieldState }) => (
                      <Form.Item
                        label="Label Title"
                        validateStatus={fieldState.error ? "error" : undefined}
                        help={fieldState.error?.message}
                      >
                        <Input
                          {...labelField}
                          value={labelField.value ?? ""}
                          placeholder="Input dosage label title"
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
                        className="col-span-full"
                        validateStatus={fieldState.error ? "error" : undefined}
                        help={fieldState.error?.message}
                      >
                        <Input.TextArea
                          {...descriptionField}
                          value={descriptionField.value ?? ""}
                          rows={2}
                          placeholder="Input dosage description"
                          disabled={formDisabled}
                        />
                      </Form.Item>
                    )}
                  />
                </div>
              </Card>
            ))}
            <div>
              <Button
                type="dashed"
                block
                icon={<PlusOutlined />}
                disabled={formDisabled || dosages.fields.length >= MAX_DOSAGES}
                onClick={() => dosages.append(emptyDosageCard())}
              >
                Add Dosage
              </Button>
            </div>
          </div>

          <SectionHeader title="Warning" />

          <div className="grid gap-4">
            {warnings.fields.map((field, index) => (
              <Card
                key={field.key}
                size="small"
                title={`Warning ${index + 1}`}
                extra={
                  <Button
                    type="text"
                    danger
                    icon={<DeleteOutlined />}
                    aria-label={`Remove warning ${index + 1}`}
                    onClick={() => warnings.remove(index)}
                  />
                }
              >
                <div className="grid gap-x-5 md:grid-cols-2">
                  <Controller
                    control={control}
                    name={`warnings.${index}.labelTitle`}
                    render={({ field: labelField, fieldState }) => (
                      <Form.Item
                        label="Label Title"
                        validateStatus={fieldState.error ? "error" : undefined}
                        help={fieldState.error?.message}
                      >
                        <Input
                          {...labelField}
                          value={labelField.value ?? ""}
                          placeholder="Input warning label title"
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
                              label: "Consult Doctor",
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
                        className="col-span-full"
                        validateStatus={fieldState.error ? "error" : undefined}
                        help={fieldState.error?.message}
                      >
                        <Input.TextArea
                          {...descriptionField}
                          value={descriptionField.value ?? ""}
                          rows={2}
                          placeholder="Input warning description"
                          disabled={formDisabled}
                        />
                      </Form.Item>
                    )}
                  />
                </div>
              </Card>
            ))}
            <div>
              <Button
                type="dashed"
                block
                icon={<PlusOutlined />}
                disabled={
                  formDisabled || warnings.fields.length >= MAX_WARNINGS
                }
                onClick={() => warnings.append(emptyWarningCard())}
              >
                Add Warning
              </Button>
            </div>
          </div>

          <SectionHeader title="Product Images" />

          <div className="grid gap-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {images.fields.map((field, index) => {
                const image = imageValues[index] ?? field;
                return (
                  <Card
                    key={field.key}
                    size="small"
                    cover={
                      <div className="flex aspect-[4/3] items-center justify-center overflow-hidden bg-slate-100">
                        <img
                          src={image.imageUrl}
                          alt={`Product image ${index + 1}`}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    }
                    actions={[
                      <Button
                        key="primary"
                        type={image.isPrimary ? "primary" : "text"}
                        size="small"
                        disabled={formDisabled || image.isPrimary}
                        onClick={() => markPrimaryImage(index)}
                      >
                        {image.isPrimary ? "Primary" : "Make Primary"}
                      </Button>,
                      <Button
                        key="remove"
                        type="text"
                        danger
                        size="small"
                        icon={<DeleteOutlined />}
                        aria-label={`Remove image ${index + 1}`}
                        disabled={formDisabled}
                        onClick={() => removeImage(index)}
                      />,
                    ]}
                  >
                    <Text type="secondary">Image {index + 1}</Text>
                  </Card>
                );
              })}

              {pendingUploads.map((pending) => (
                <Card
                  key={pending.id}
                  size="small"
                  cover={
                    <div className="flex aspect-[4/3] items-center justify-center overflow-hidden bg-slate-100">
                      <img
                        src={pending.objectUrl}
                        alt="Pending upload"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  }
                  actions={[
                    pending.status === "uploading" ? (
                      <Text key="status" type="secondary">
                        Uploading…
                      </Text>
                    ) : (
                      <Button
                        key="retry"
                        type="primary"
                        size="small"
                        onClick={() => retryUpload(pending.id)}
                      >
                        Retry
                      </Button>
                    ),
                    <Button
                      key="remove"
                      type="text"
                      danger
                      size="small"
                      icon={<DeleteOutlined />}
                      aria-label="Remove pending upload"
                      disabled={pending.status === "uploading"}
                      onClick={() => removePendingUpload(pending.id)}
                    />,
                  ]}
                >
                  {pending.status === "uploading" ? (
                    <Progress percent={pending.progress} size="small" />
                  ) : (
                    <Text type="danger">{pending.error?.message}</Text>
                  )}
                </Card>
              ))}
            </div>

            <Upload.Dragger
              {...imageUploadProps}
              className="!rounded-md"
              disabled={
                formDisabled ||
                isAnyImageUploading ||
                images.fields.length >= MAX_IMAGES
              }
            >
              <p className="ant-upload-drag-icon">
                <UploadOutlined />
              </p>
              <p className="ant-upload-text">
                Click or drag images to this area to upload
              </p>
              <p className="ant-upload-hint">
                PNG or JPEG only, up to 5 files, 5MB each.
              </p>
            </Upload.Dragger>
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
            type="info"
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
    </Card>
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
      firstPath === "categoryId" ||
      firstPath === "dosageForm" ||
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
