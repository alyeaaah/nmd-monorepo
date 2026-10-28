import { Button } from "@repo/ui/button";
import {
  ArrowLeftOutlined,
  DeleteOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, Form, Input, Select, Space, Typography } from "antd";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import type { JournalDto } from "@repo/shared-schema/v1";
import { RichTextEditor } from "../../components/RichTextEditor";
import { FileUploadDropzone } from "../../components/upload/FileUploadDropzone";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { useJournalCategoryOptions } from "../../hooks/journal-categories";
import {
  defaultJournalFormValues,
  journalFormSchema,
  valuesFromJournal,
  type JournalFormValues,
} from "./journalFormSchema";

export type JournalSubmitIntent = "draft" | "publish";

type JournalFormProps = {
  mode: "create" | "edit";
  title: string;
  initialJournal?: JournalDto;
  isSubmitting: boolean;
  isPublishing?: boolean;
  submitError?: unknown;
  onBack: () => void;
  onCancel: () => void;
  onSubmit: (
    values: JournalFormValues,
    intent: JournalSubmitIntent,
  ) => Promise<void> | void;
};

const { Text } = Typography;

function SectionHeader({ title }: { title: string }) {
  return (
    <div className="col-span-full mt-5 border-b border-[#d9e2ea] pb-3 first:mt-0">
      <Text strong className="text-[16px] text-[#06396b]">
        {title}
      </Text>
    </div>
  );
}

export function JournalForm({
  mode,
  title,
  initialJournal,
  isSubmitting,
  isPublishing = false,
  submitError,
  onBack,
  onCancel,
  onSubmit,
}: JournalFormProps) {
  const form = useForm<JournalFormValues>({
    resolver: zodResolver(journalFormSchema),
    defaultValues: initialJournal
      ? valuesFromJournal(initialJournal)
      : defaultJournalFormValues,
    mode: "onBlur",
  });
  const { control, formState, handleSubmit, setValue, watch } = form;
  const attachments = watch("attachments");
  const formDisabled = isSubmitting || isPublishing;
  const keyPoints = useFieldArray({ control, name: "keyPoints" });
  const categoryOptions = useJournalCategoryOptions();

  const submit = (intent: JournalSubmitIntent) =>
    handleSubmit(async (values) => {
      await onSubmit(values, intent);
    })();

  const formSubmitError = submitError ? toDashboardApiError(submitError) : null;

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="mb-1 text-[28px] font-semibold text-[#06396b]">
          Journal Library
        </h1>
        <p className="m-0 text-[15px] text-slate-500">
          Create, edit, and publish clinical journals, case reports, review
          articles, and conference papers with structured metadata.
        </p>
      </div>

      {formSubmitError ? (
        <Alert
          type="error"
          showIcon
          message={formSubmitError.message}
          className="!rounded-2xl"
        />
      ) : null}

      <div className="flex min-h-[58px] flex-col items-stretch justify-between gap-4 rounded-2xl bg-white px-5 py-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <Button
            variant="outline"
            size="lg"
            shape="circle"
            className="font-sans !font-bold text-body-md text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !h-9 !w-9 !rounded !border-0 !bg-[#b82a24] !text-white"
            icon={<ArrowLeftOutlined />}
            onClick={onBack}
          />
          <h2 className="m-0 text-[18px] font-semibold text-[#4b5563]">
            {title}
          </h2>
        </div>
        <div className="grid gap-3 sm:flex sm:flex-wrap sm:justify-end">
          <Button
            variant="outline"
            size="lg"
            shape="round"
            className="font-sans text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !h-9 !min-w-[110px] !rounded-full !border-[#b82a24] !font-semibold !text-[#b82a24]"
            onClick={onCancel}
          >
            Cancel
          </Button>
          <Button
            variant="outline"
            size="lg"
            shape="round"
            className="font-sans text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !h-9 !min-w-[120px] !rounded-full !border-[#06396b] !bg-[#06396b] !font-semibold !text-white disabled:!border-[#d7dde5] disabled:!bg-[#d7dde5]"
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
            className="font-sans text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !h-9 !min-w-[124px] !rounded-full !border-[#b82a24] !bg-[#b82a24] !font-semibold !text-white disabled:!border-[#d7dde5] disabled:!bg-[#d7dde5]"
            loading={isPublishing}
            disabled={formDisabled || !formState.isValid}
            onClick={() => void submit("publish")}
          >
            Save &amp; Publish
          </Button>
        </div>
      </div>

      <div className="rounded-lg bg-white px-5 py-5 md:px-6">
        <Form layout="vertical" className="grid gap-1">
          <div className="grid gap-x-5 md:grid-cols-2">
            <SectionHeader title="Basic Information" />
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
                    disabled={formDisabled}
                    placeholder="Select category"
                    loading={categoryOptions.isLoading}
                    value={field.value ?? undefined}
                    options={(categoryOptions.data?.data ?? []).map(
                      (category) => ({
                        value: category.id,
                        label: category.name,
                      }),
                    )}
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
                    placeholder="Input journal title"
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="sourceUrl"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Source/URL"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input
                    {...field}
                    disabled={formDisabled}
                    placeholder="Input source URL"
                  />
                </Form.Item>
              )}
            />

            <Controller
              control={control}
              name="attachments"
              render={({ fieldState }) => (
                <Form.Item
                  className="col-span-full"
                  label="Attachments"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <FileUploadDropzone
                    accept=".doc,.docx,.pdf,application/pdf"
                    multiple
                    disabled={formDisabled || attachments.length >= 5}
                    hint="Doc, PDF up to 5MB (max 5 files)"
                    onFilesSelected={(files) => {
                      setValue(
                        "attachments",
                        [
                          ...attachments,
                          ...files.map((file) => ({
                            name: file.name,
                            mimeType: file.type,
                            sizeBytes: file.size,
                          })),
                        ].slice(0, 5),
                        { shouldDirty: true, shouldValidate: true },
                      );
                    }}
                  />
                  {attachments.length ? (
                    <Space className="mt-3 flex-wrap">
                      {attachments.map((attachment, index) => (
                        <Button
                          variant="outline"
                          size="md"
                          shape="round"
                          className="font-sans !font-bold text-body-sm !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100"
                          key={`${attachment.name}-${index}`}
                          onClick={() =>
                            setValue(
                              "attachments",
                              attachments.filter(
                                (_, itemIndex) => itemIndex !== index,
                              ),
                              { shouldDirty: true, shouldValidate: true },
                            )
                          }
                        >
                          {attachment.name}
                        </Button>
                      ))}
                    </Space>
                  ) : null}
                </Form.Item>
              )}
            />

            <SectionHeader title="Evidence Highlight & Summary" />
            <Controller
              control={control}
              name="evidenceSummary"
              render={({ field, fieldState }) => (
                <Form.Item
                  className="col-span-full"
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <RichTextEditor
                    value={field.value}
                    disabled={formDisabled}
                    placeholder="Write your evidence highlight & summary here"
                    minHeight={260}
                    onBlur={field.onBlur}
                    onChange={field.onChange}
                  />
                </Form.Item>
              )}
            />

            <SectionHeader title="Abstract" />
            <Controller
              control={control}
              name="abstract"
              render={({ field, fieldState }) => (
                <Form.Item
                  className="col-span-full"
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <RichTextEditor
                    value={field.value}
                    disabled={formDisabled}
                    placeholder="Write your abstract here"
                    minHeight={260}
                    onBlur={field.onBlur}
                    onChange={field.onChange}
                  />
                </Form.Item>
              )}
            />

            <SectionHeader title="Key Points" />
            <div className="col-span-full grid gap-4 md:grid-cols-2">
              {keyPoints.fields.map((item, index) => (
                <Controller
                  key={item.id}
                  control={control}
                  name={`keyPoints.${index}.value`}
                  render={({ field, fieldState }) => (
                    <Form.Item
                      label={`Key Point ${index + 1}`}
                      required
                      validateStatus={fieldState.error ? "error" : undefined}
                      help={fieldState.error?.message}
                      className="rounded-lg border border-[#b7d8fb] px-4 py-2 mt-2"
                    >
                      <div className="flex gap-2">
                        <Input
                          {...field}
                          disabled={formDisabled}
                          placeholder="Input key point"
                        />
                        {keyPoints.fields.length > 1 ? (
                          <Button
                            variant="danger"
                            size="md"
                            shape="circle"
                            className="font-sans !font-bold text-body-sm disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 rounded-full aspect-square"
                            icon={<DeleteOutlined />}
                            onClick={() => keyPoints.remove(index)}
                          />
                        ) : null}
                      </div>
                    </Form.Item>
                  )}
                />
              ))}
            </div>
            <div className="col-span-full">
              <Button
                variant="outline"
                size="lg"
                shape="round"
                className="font-sans text-body-md !px-4 text-gray-darkCharcoal hover:border-brand-500 hover:text-brand-500 disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:opacity-100 !rounded-full !border-[#06396b] !bg-[#06396b] !font-semibold !text-white"
                icon={<PlusOutlined />}
                onClick={() => keyPoints.append({ value: "" })}
              >
                Add Key Point
              </Button>
            </div>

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
                    value={field.value ?? undefined}
                    placeholder="Select access type"
                    options={[
                      { value: "OPEN_ACCESS", label: "Open Access" },
                      { value: "HCP_ONLY", label: "HCP Only" },
                      { value: "SUBSCRIPTION", label: "Subscription" },
                      {
                        value: "METADATA_SUMMARY",
                        label: "Metadata and editorial summary",
                      },
                    ]}
                    onChange={(value) => field.onChange(value ?? null)}
                  />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="authorName"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Author Name"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input {...field} placeholder="Input author name" />
                </Form.Item>
              )}
            />
            <Controller
              control={control}
              name="publisher"
              render={({ field, fieldState }) => (
                <Form.Item
                  label="Publisher"
                  required
                  validateStatus={fieldState.error ? "error" : undefined}
                  help={fieldState.error?.message}
                >
                  <Input {...field} placeholder="Input publisher" />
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
                    value={field.value ?? undefined}
                    placeholder="Select copyright status"
                    options={[
                      { value: "COPYRIGHTED", label: "Copyrighted" },
                      { value: "LICENSED", label: "Licensed" },
                      { value: "PUBLIC_DOMAIN", label: "Public Domain" },
                      {
                        value: "PERMISSION_GRANTED",
                        label: "Permission Granted",
                      },
                    ]}
                    onChange={(value) => field.onChange(value ?? null)}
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
                  <Input {...field} type="date" />
                </Form.Item>
              )}
            />
          </div>
        </Form>
      </div>
    </div>
  );
}
