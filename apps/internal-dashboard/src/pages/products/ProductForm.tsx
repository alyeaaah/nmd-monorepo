import {
  ArrowLeftOutlined,
  DeleteOutlined,
  PlusOutlined,
  SaveOutlined,
} from "@ant-design/icons";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  Alert,
  Button,
  Card,
  Form,
  Input,
  Radio,
  Select,
  Space,
  Switch,
  Typography,
} from "antd";
import { useEffect, useMemo, useRef, useState } from "react";
import { Controller, useFieldArray, useForm, type Path } from "react-hook-form";
import type {
  ProductCategoryOptionDto,
  ProductDto,
} from "@repo/shared-schema/v1";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { useProductCategoryOptions } from "../../hooks/products";
import {
  defaultProductFormValues,
  dosageFormOptions,
  emptyDosageCard,
  emptyWarningCard,
  MAX_DOSAGES,
  MAX_WARNINGS,
  productFormSchema,
  valuesFromProduct,
  type ProductFormValues,
} from "./productFormSchema";

type ProductFormProps = {
  mode: "create" | "edit";
  title: string;
  initialProduct?: ProductDto;
  isSubmitting: boolean;
  submitError?: unknown;
  onBack: () => void;
  onCancel: () => void;
  onSubmit: (values: ProductFormValues) => Promise<void> | void;
};

const { Paragraph, Text } = Typography;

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
  const { control, formState, handleSubmit, reset, setError } = form;
  const dosages = useFieldArray({ control, name: "dosages" });
  const warnings = useFieldArray({ control, name: "warnings" });
  const hydratedProductId = useRef<string | null>(null);
  const hydratedProductVersion = useRef<string | null>(null);
  const [newerDataAvailable, setNewerDataAvailable] = useState(false);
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
  const formDisabled =
    isSubmitting || categoryOptions.isLoading || hasUnsafeCategoryState;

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

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(values);
    } catch (error) {
      const mappedError = toDashboardApiError(error);
      if (mappedError.kind === "validation") {
        applyServerValidationErrors(mappedError.issues, setError);
      }
    }
  });

  const categorySelectOptions = categoryItems.map((category) => ({
    value: category.id,
    label: category.status ? category.name : `${category.name} (Inactive)`,
    disabled: !category.status && category.id !== currentCategoryId,
  }));

  return (
    <Card
      title={
        <Space>
          <Button
            icon={<ArrowLeftOutlined />}
            onClick={() => confirmIfDirty(onBack)}
          />
          <span>{title}</span>
        </Space>
      }
      extra={
        <Space>
          <Button onClick={() => confirmIfDirty(onCancel)}>Cancel</Button>
          <Button
            type="primary"
            icon={<SaveOutlined />}
            loading={isSubmitting}
            disabled={saveDisabled}
            onClick={() => void submit()}
          >
            Save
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
        </Form>

        <Paragraph className="!mb-0 text-slate-500">
          Drafts may omit category, dosage form, and detail fields. Published
          products require category, dosage form, indication, composition,
          package, and ATC classification.
        </Paragraph>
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
