import { CategoryRetirementAlert, categoryRetirementConflict } from "./CategoryRetirementAlert";
import { Button } from "@repo/ui/button";
import { ArrowLeftOutlined, SaveOutlined } from "@ant-design/icons";
import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, Card, Form, Input, Space, Switch, Typography } from "antd";
import { useEffect, useRef } from "react";
import { Controller, useForm } from "react-hook-form";
import type { NewsCategoryDto } from "@repo/shared-schema";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  defaultNewsCategoryFormValues,
  newsCategoryFormSchema,
  valuesFromNewsCategory,
  type NewsCategoryFormValues,
} from "./newsCategoryFormSchema";

const { Text } = Typography;

type NewsCategoryFormProps = {
  mode: "create" | "edit";
  title: string;
  initialCategory?: NewsCategoryDto;
  returnPath: string;
  isSubmitting: boolean;
  submitError?: unknown;
  onBack: () => void;
  onCancel: () => void;
  onSubmit: (values: NewsCategoryFormValues) => Promise<void> | void;
};

export function NewsCategoryForm({
  mode,
  title,
  initialCategory,
  returnPath,
  isSubmitting,
  submitError,
  onBack,
  onCancel,
  onSubmit,
}: NewsCategoryFormProps) {
  const form = useForm<NewsCategoryFormValues>({
    resolver: zodResolver(newsCategoryFormSchema),
    defaultValues: valuesFromNewsCategory(initialCategory),
    mode: "onBlur",
    shouldFocusError: true,
  });
  const { control, formState, handleSubmit, reset } = form;
  const hydratedCategoryId = useRef<string | null>(null);
  const hydratedCategoryVersion = useRef<string | null>(null);
  const apiError = submitError ? toDashboardApiError(submitError) : null;
  const conflict = categoryRetirementConflict(submitError);
  const formDisabled = isSubmitting;

  useEffect(() => {
    if (!initialCategory) return;

    const categoryIdChanged = hydratedCategoryId.current !== initialCategory.id;
    const categoryVersionChanged =
      hydratedCategoryVersion.current !== initialCategory.updatedAt;

    if (categoryIdChanged) {
      reset(valuesFromNewsCategory(initialCategory));
      hydratedCategoryId.current = initialCategory.id;
      hydratedCategoryVersion.current = initialCategory.updatedAt;
      return;
    }

    if (!categoryVersionChanged) return;
    if (formState.isDirty) return;

    reset(valuesFromNewsCategory(initialCategory));
    hydratedCategoryVersion.current = initialCategory.updatedAt;
  }, [formState.isDirty, initialCategory, reset]);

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
      window.confirm("Discard unsaved category changes?")
    ) {
      next();
    }
  };

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(values);
    } catch {
      // Server/validation errors are surfaced via the submitError prop.
    }
  });

  return (
    <Card
      className="[&_.ant-card-head-wrapper]:flex-wrap [&_.ant-card-head-wrapper]:gap-3 [&_.ant-card-extra]:ml-0"
      title={
        <Space>
          <Button
            variant="outline"
            size="md"
            shape="circle"
            className="font-sans !font-semibold text-body-md text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
            icon={<ArrowLeftOutlined />}
            onClick={() => confirmIfDirty(onBack)}
          />
          <span>{title}</span>
        </Space>
      }
      extra={
        <Space>
          <Button
            variant="outline"
            size="md"
            shape="round"
            className="font-sans !font-semibold text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
            onClick={() => confirmIfDirty(onCancel)}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            size="md"
            shape="round"
            className="font-sans !font-semibold text-body-md !px-4 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
            icon={<SaveOutlined />}
            loading={isSubmitting}
            disabled={formDisabled}
            onClick={() => void submit()}
          >
            Save
          </Button>
        </Space>
      }
    >
      <div className="grid gap-6">
        {conflict ? <CategoryRetirementAlert conflict={conflict} /> : apiError ? (
          <Alert
            type="error"
            showIcon
            message={apiError.message}
            description={
              apiError.kind === "schema"
                ? "Please refresh and try again."
                : undefined
            }
          />
        ) : null}

        <Form layout="vertical" className="grid max-w-[920px] gap-1">
          <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_220px]">
            <Controller
              control={control}
              name="name"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Category Name"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input
                    {...field}
                    placeholder="Input category name"
                    disabled={formDisabled}
                  />
                </Form.Item>
              )}
            />

            <Controller
              control={control}
              name="status"
              render={({ field }) => (
                <Form.Item label="Status">
                  <Space>
                    <Switch
                      aria-label="Category status"
                      checked={field.value}
                      disabled={formDisabled}
                      onChange={(checked) => field.onChange(checked)}
                    />
                    <span>{field.value ? "Active" : "Inactive"}</span>
                  </Space>
                </Form.Item>
              )}
            />
          </div>

          <Controller
            control={control}
            name="description"
            render={({ field, fieldState }) => (
              <Form.Item
                label="Description"
                validateStatus={fieldState.error ? "error" : undefined}
                help={fieldState.error?.message}
              >
                <Input.TextArea
                  {...field}
                  rows={4}
                  maxLength={255}
                  showCount
                  placeholder="Describe this category..."
                  disabled={formDisabled}
                />
              </Form.Item>
            )}
          />
        </Form>

        {mode === "edit" ? (
          <Text type="secondary" className="text-xs">
            Saving will navigate back to the category list.
          </Text>
        ) : null}
      </div>
    </Card>
  );
}
