import { Button } from "@repo/ui/button";
import { ArrowLeftOutlined, SaveOutlined } from "@ant-design/icons";
import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, Card, Form, Input, Space, Switch, Typography } from "antd";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import type { ProductCategoryDto } from "@repo/shared-schema";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import {
  productCategoryFormSchema,
  valuesFromProductCategory,
  type ProductCategoryFormValues,
} from "./productCategoryFormSchema";

const { Text } = Typography;

type ProductCategoryFormProps = {
  mode: "create" | "edit";
  title: string;
  initialCategory?: ProductCategoryDto;
  available: boolean;
  fresh?: boolean;
  onReload?: () => Promise<ProductCategoryDto | undefined>;
  isSubmitting: boolean;
  submitError?: unknown;
  onBack: () => void;
  onCancel: () => void;
  onSubmit: (values: ProductCategoryFormValues, version: string | null) => Promise<void> | void;
};

export function ProductCategoryForm({
  mode,
  title,
  initialCategory,
  available,
  fresh = true,
  onReload,
  isSubmitting,
  submitError,
  onBack,
  onCancel,
  onSubmit,
}: ProductCategoryFormProps) {
  const form = useForm<ProductCategoryFormValues>({
    resolver: zodResolver(productCategoryFormSchema),
    defaultValues: valuesFromProductCategory(initialCategory),
    mode: "onBlur",
    shouldFocusError: true,
  });
  const { control, formState, handleSubmit, reset, getValues } = form;
  const hydratedCategoryVersion = useRef(initialCategory?.updatedAt ?? null);
  const [conflict, setConflict] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [reloadError, setReloadError] = useState<string | null>(null);
  const [showSubmitError, setShowSubmitError] = useState(true);
  const [submittedStatus, setSubmittedStatus] = useState(initialCategory?.status);
  const dirty = useRef(formState.isDirty);
  dirty.current = formState.isDirty;
  const availableRef = useRef(available);
  availableRef.current = available;
  const busy = useRef(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const apiError = submitError && showSubmitError ? toDashboardApiError(submitError) : null;
  const formDisabled = isSubmitting || reloading || !available || !fresh || conflict;
  const active = form.watch("status");

  function hydrate(row: ProductCategoryDto) {
    reset(valuesFromProductCategory(row));
    hydratedCategoryVersion.current = row.updatedAt;
    setSubmittedStatus(row.status);
    setConflict(false);
    setReloadError(null);
    setShowSubmitError(false);
  }

  useEffect(() => {
    if (!initialCategory || !available || !fresh || busy.current) return;
    if (hydratedCategoryVersion.current === initialCategory.updatedAt) return;
    if (dirty.current) setConflict(true);
    else hydrate(initialCategory);
  }, [initialCategory, available, fresh]);

  useEffect(() => {
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!dirty.current) return;
      event.preventDefault();
      event.returnValue = "";
    };
    const guardNavigation = (event: MouseEvent) => {
      if (!dirty.current) return;
      const target = event.target as HTMLElement | null;
      if (!target || wrapper.current?.contains(target) || !target.closest("a[href], [role=menuitem]")) return;
      if (!window.confirm("Discard unsaved category changes?")) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("click", guardNavigation, true);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("click", guardNavigation, true);
    };
  }, []);

  const confirmIfDirty = (next: () => void) => {
    if (!dirty.current || window.confirm("Discard unsaved category changes?")) next();
  };

  const submit = handleSubmit(async (values) => {
    if (busy.current || formDisabled || !availableRef.current) return;
    if (submittedStatus === true && !values.status && !window.confirm(
      "Deactivate this category? Assigned products keep their category but disappear from the public catalog until it is active again.",
    )) return;
    busy.current = true;
    setShowSubmitError(true);
    setReloadError(null);
    try {
      await onSubmit(values, hydratedCategoryVersion.current);
    } catch (error) {
      const api = toDashboardApiError(error);
      if (api.code === "CATEGORY_VERSION_CONFLICT") setConflict(true);
    } finally { busy.current = false; }
  });

  async function reload() {
    if (!availableRef.current || !onReload || busy.current) return;
    if (dirty.current && !window.confirm("Reload saved category and discard unsaved changes?")) return;
    busy.current = true;
    setReloading(true);
    try {
      const row = await onReload();
      if (!row || !availableRef.current) {
        setReloadError("Unable to reload the saved category. Your changes are retained.");
        return;
      }
      hydrate(row);
    } catch {
      setReloadError("Unable to reload the saved category. Your changes are retained.");
    } finally { busy.current = false; setReloading(false); }
  }

  return (
    <div ref={wrapper}>
    <Card
      className="[&_.ant-card-head-wrapper]:flex-wrap [&_.ant-card-head-wrapper]:gap-3 [&_.ant-card-extra]:ml-0 [&_.ant-card-head-title]:basis-full [&_.ant-card-head-title]:whitespace-normal sm:[&_.ant-card-head-title]:basis-auto"
      title={
        <Space>
          <Button
            variant="outline"
            size="md"
            shape="circle"
            className="font-sans !font-semibold text-body-md text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
            icon={<ArrowLeftOutlined />}
            aria-label="Back to categories"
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
        {!available && <Alert type="warning" showIcon message="Catalog unavailable" description="The catalog is hidden or unavailable. Your unsaved category changes are retained in this tab. Re-enable the catalog before saving." />}
        {available && !fresh && mode === "edit" && <Alert type="info" message="Checking the latest saved category before enabling edits." />}
        {conflict && <Alert type="warning" showIcon message="A newer saved category is available" description={<div className="grid gap-3"><p className="m-0">Your changes are retained. Copy your work or explicitly reload the saved version.</p><Button size="sm" variant="outline" className="w-fit max-w-full" disabled={!available || reloading || isSubmitting} onClick={() => void reload()}>Reload saved version</Button></div>} />}
        {reloadError && <Alert type="error" showIcon message={reloadError} />}
        <p role="status" className="m-0 text-sm text-slate-600">{formState.isDirty ? "Unsaved changes" : mode === "edit" ? "Saved category" : "New category"}</p>
        {apiError ? (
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
                  htmlFor="category-name"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input
                    {...field}
                    id="category-name"
                    maxLength={48}
                    aria-invalid={Boolean(fieldState.error)}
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
                      aria-label="Category active"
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
                htmlFor="category-description"
                validateStatus={fieldState.error ? "error" : undefined}
                help={fieldState.error?.message}
              >
                <Input.TextArea
                  {...field}
                  id="category-description"
                  aria-invalid={Boolean(fieldState.error)}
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

        {!active && <Alert type="info" message="Inactive categories are hidden from the public catalog." description="Assigned products keep their category. They become visible again only when the category is active and the product meets publication criteria." />}
        {formState.isDirty && <div className="grid gap-2"><Button variant="outline" className="w-fit" onClick={() => setCopyOpen(value => !value)}>{copyOpen ? "Hide unsaved values" : "Copy unsaved values"}</Button>{copyOpen && <Input.TextArea aria-label="Unsaved category values" readOnly autoSize value={JSON.stringify(getValues(), null, 2)} />}</div>}
        {mode === "edit" ? (
          <Text type="secondary" className="text-xs">
            Saving will navigate back to the category list.
          </Text>
        ) : null}
      </div>
    </Card>
    </div>
  );
}
