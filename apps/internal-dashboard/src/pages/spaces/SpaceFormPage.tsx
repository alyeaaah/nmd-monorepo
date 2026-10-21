import {
  ArrowLeftOutlined,
  DeleteOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import {
  Alert,
  Card,
  Form,
  Input,
  Progress,
  Select,
  Spin,
  Switch,
  Typography,
  message,
} from "antd";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { spaceInputSchema, type SpaceInput } from "@repo/shared-schema";
import { Button } from "@repo/ui";
import { uploadSpaceThumbnail, toUploadImageError } from "../../hooks/media";
import { useCreateSpace, useSpace, useUpdateSpace } from "../../hooks/spaces";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { slugifySpaceName } from "./spaceHelpers";

const { Paragraph, Title } = Typography;

type FormValues = SpaceInput;

function returnPath(params: URLSearchParams) {
  const value = params.get("returnTo");
  return value?.startsWith("/spaces") ? value : "/spaces";
}

export function SpaceFormPage({ mode }: { mode: "create" | "edit" }) {
  const { id } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [form] = Form.useForm<FormValues>();
  const detail = useSpace(mode === "edit" ? id : undefined);
  const create = useCreateSpace();
  const update = useUpdateSpace(id ?? "00000000-0000-0000-0000-000000000000");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const previousNameRef = useRef("");
  const thumbnailUrl = Form.useWatch("thumbnailUrl", form);
  const isSaving = create.isLoading || update.isLoading;

  useEffect(() => {
    if (mode === "create") {
      previousNameRef.current = "";
      form.setFieldsValue({ status: "active", accessType: "request-to-join" });
      return;
    }
    if (detail.data?.data) {
      previousNameRef.current = detail.data.data.name;
      form.setFieldsValue(detail.data.data);
    }
  }, [detail.data, form, mode]);

  const upload = async (file: File) => {
    setSubmitError(null);
    setUploading(true);
    setUploadProgress(0);
    try {
      const response = await uploadSpaceThumbnail(file, setUploadProgress);
      form.setFieldsValue({
        thumbnailUrl: response.data.url,
        thumbnailPublicId: response.data.publicId,
      });
    } catch (error) {
      setSubmitError(toUploadImageError(error).message);
    } finally {
      setUploading(false);
    }
  };

  const submit = async (values: FormValues) => {
    setSubmitError(null);
    const parsed = spaceInputSchema.safeParse(values);
    if (!parsed.success) {
      setSubmitError(parsed.error.issues[0]?.message ?? "Invalid space data");
      return;
    }
    try {
      if (mode === "create") await create.submit(parsed.data);
      else await update.submit(parsed.data);
      message.success(
        mode === "create"
          ? "Space created successfully"
          : "Space updated successfully",
      );
      navigate(returnPath(params));
    } catch (error) {
      setSubmitError(toDashboardApiError(error).message);
    }
  };

  if (mode === "edit" && detail.isLoading && !detail.data) {
    return (
      <div className="grid min-h-64 place-items-center">
        <Spin />
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <div>
        <Title level={2} className="!mb-1 !text-[#06396b]">
          Space Management
        </Title>
        <Paragraph className="!mb-0 text-slate-500">
          Manage community spaces for healthcare professional discussions.
        </Paragraph>
      </div>
      <Card className="!border-0" styles={{ body: { padding: 12 } }}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Button
              size="sm"
              aria-label="Back"
              onClick={() => navigate(returnPath(params))}
            >
              <ArrowLeftOutlined />
            </Button>
            <span className="font-display font-bold">
              {mode === "create" ? "Add Space" : "Edit Space"}
            </span>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => navigate(returnPath(params))}
            >
              Cancel
            </Button>
            <Button
              disabled={isSaving || uploading}
              onClick={() => form.submit()}
            >
              {isSaving ? "Saving..." : "Save"}
            </Button>
          </div>
        </div>
      </Card>
      <Card className="!border-0">
        {submitError ? (
          <Alert
            className="!mb-4"
            type="error"
            showIcon
            message={submitError}
          />
        ) : null}
        <Form
          form={form}
          layout="vertical"
          onFinish={(values) => void submit(values)}
          requiredMark="optional"
        >
          <div className="grid gap-x-5 md:grid-cols-2">
            <Form.Item
              name="name"
              label="Space Name"
              rules={[{ required: true }, { max: 160 }]}
            >
              <Input
                placeholder="Input space name"
                onChange={(event) => {
                  const previousName = previousNameRef.current;
                  const nextName = event.target.value;
                  const currentSlug = form.getFieldValue("slug") ?? "";
                  previousNameRef.current = nextName;
                  if (
                    !currentSlug ||
                    currentSlug === slugifySpaceName(previousName)
                  ) {
                    const nextSlug = slugifySpaceName(nextName);
                    queueMicrotask(() => form.setFieldValue("slug", nextSlug));
                  }
                }}
              />
            </Form.Item>
            <Form.Item
              name="status"
              label="Status"
              valuePropName="checked"
              getValueProps={(value) => ({ checked: value === "active" })}
              getValueFromEvent={(checked) => (checked ? "active" : "inactive")}
            >
              <Switch checkedChildren="Active" unCheckedChildren="Inactive" />
            </Form.Item>
            <Form.Item
              name="slug"
              label="URL Slug"
              extra="Lowercase letters, numbers and hyphens."
              rules={[
                { required: true },
                { pattern: /^[a-z0-9]+(?:-[a-z0-9]+)*$/ },
              ]}
            >
              <Input placeholder="space-url-slug" />
            </Form.Item>
            <Form.Item
              name="accessType"
              label="Access Type"
              rules={[{ required: true }]}
            >
              <Select
                options={[
                  { value: "request-to-join", label: "Request to join" },
                  { value: "invitation-only", label: "Invitation only" },
                  { value: "open", label: "Open" },
                ]}
              />
            </Form.Item>
            <Form.Item
              className="md:col-span-2"
              name="description"
              label="Description"
              rules={[{ required: true }, { max: 3000 }]}
            >
              <Input.TextArea
                rows={4}
                showCount
                maxLength={3000}
                placeholder="Input a brief explanation about this space"
              />
            </Form.Item>
            <Form.Item name="thumbnailUrl" hidden rules={[{ required: true }]}>
              <Input />
            </Form.Item>
            <Form.Item name="thumbnailPublicId" hidden>
              <Input />
            </Form.Item>
            <div className="md:col-span-2">
              <label className="mb-2 block font-sans text-sm font-medium">
                Thumbnail <span className="text-red-500">*</span>
              </label>
              {thumbnailUrl ? (
                <div className="relative w-full max-w-2xl overflow-hidden rounded-md border border-slate-200">
                  <img
                    src={thumbnailUrl}
                    alt="Space thumbnail"
                    className="aspect-[16/9] w-full object-cover"
                  />
                  <Button
                    className="absolute right-3 top-3"
                    size="sm"
                    variant="danger"
                    aria-label="Remove thumbnail"
                    onClick={() =>
                      form.setFieldsValue({
                        thumbnailUrl: undefined,
                        thumbnailPublicId: null,
                      })
                    }
                  >
                    <DeleteOutlined />
                  </Button>
                </div>
              ) : (
                <label className="grid min-h-40 cursor-pointer place-items-center rounded-md border border-dashed border-red-300 bg-red-50/40 p-6 text-center text-red-700">
                  <span>
                    <UploadOutlined className="mb-2 text-2xl" />
                    <span className="block font-display font-semibold">
                      Thumbnail / Cover Image
                    </span>
                    <span className="block text-xs text-slate-500">
                      Supported JPG, PNG (Max 5 MB)
                    </span>
                  </span>
                  <input
                    className="hidden"
                    type="file"
                    accept="image/png,image/jpeg"
                    disabled={uploading}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void upload(file);
                      event.target.value = "";
                    }}
                  />
                </label>
              )}
              {uploading ? (
                <Progress className="mt-2 max-w-2xl" percent={uploadProgress} />
              ) : null}
            </div>
          </div>
        </Form>
      </Card>
    </div>
  );
}
