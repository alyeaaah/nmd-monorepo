import { Button } from "@repo/ui/button";
import {
  DeleteOutlined,
  ExperimentOutlined,
  PlusOutlined,
} from "@ant-design/icons";
import { Alert, Divider, Form, Input, Modal, Progress, Select, message } from "antd";
import { useState } from "react";
import {
  DOSAGE_FORM_ICON_MAX_DIMENSION,
  DOSAGE_FORM_NAME_MAX_LENGTH,
  type DosageFormDto,
} from "@repo/shared-schema";
import { useConfirm } from "../../components/confirm/ConfirmProvider";
import { FileUploadDropzone } from "../../components/upload/FileUploadDropzone";
import {
  useCreateDosageForm,
  useDeleteDosageForm,
  useDosageForms,
} from "../../hooks/dosage-forms";
import {
  UploadImageFailure,
  uploadDosageFormIcon,
  validateDosageFormIcon,
} from "../../hooks/media";
import { toDashboardApiError } from "../../hooks/roles/apiError";

const ICON_MAX = DOSAGE_FORM_ICON_MAX_DIMENSION;

function DosageFormIcon({ iconUrl }: { iconUrl: string | null }) {
  return iconUrl ? (
    <img src={iconUrl} alt="" className="h-5 w-5 shrink-0 object-contain" />
  ) : (
    // Forms seeded before icons existed (Tablet, Syrup) have none.
    <ExperimentOutlined className="shrink-0 text-body-md text-gray-captionGray" />
  );
}

type DosageFormSelectProps = {
  value: string | null;
  disabled?: boolean;
  onChange: (id: string | null) => void;
};

/**
 * Dosage form picker backed by GET /admin/dosage-forms: each option shows its
 * icon, name and a delete action; the popup ends with "Add new dosage form".
 */
export function DosageFormSelect({
  value,
  disabled,
  onChange,
}: DosageFormSelectProps) {
  const confirm = useConfirm();
  const dosageForms = useDosageForms();
  const deleteDosageForm = useDeleteDosageForm();
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const rows = dosageForms.data?.data ?? [];
  const byId = new Map(rows.map((row) => [row.id, row]));

  const requestDelete = (dosageForm: DosageFormDto) => {
    setOpen(false);
    void confirm({
      intent: "delete",
      title: `Delete ${dosageForm.name}?`,
      description:
        "It will no longer be available for products. Dosage forms used by a product cannot be deleted.",
      confirmText: "Delete",
      onConfirm: async () => {
        try {
          await deleteDosageForm.mutateAsync(dosageForm.id);
        } catch (error) {
          message.error(toDashboardApiError(error).message);
          throw error;
        }
        if (value === dosageForm.id) onChange(null);
        message.success(`${dosageForm.name} deleted.`);
      },
    });
  };

  return (
    <>
      <Select
        value={value ?? undefined}
        placeholder="Select dosage form"
        disabled={disabled}
        loading={dosageForms.isLoading}
        open={open}
        onOpenChange={setOpen}
        onChange={(next) => onChange(next ?? null)}
        options={rows.map((row) => ({ value: row.id, label: row.name }))}
        notFoundContent={
          dosageForms.isError ? "Unable to load dosage forms." : "No dosage forms yet."
        }
        labelRender={({ value: selected, label }) => {
          const row = byId.get(String(selected));
          return (
            <span className="flex items-center gap-2">
              <DosageFormIcon iconUrl={row?.iconUrl ?? null} />
              <span className="truncate">{row?.name ?? label}</span>
            </span>
          );
        }}
        optionRender={(option) => {
          const row = byId.get(String(option.value));
          if (!row) return option.label;
          return (
            <div className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2">
                <DosageFormIcon iconUrl={row.iconUrl} />
                <span className="truncate">{row.name}</span>
              </span>
              <Button
                variant="text"
                size="sm"
                shape="circle"
                className="!text-red-600 hover:!bg-red-50"
                icon={<DeleteOutlined />}
                aria-label={`Delete ${row.name}`}
                // Keep the click from selecting the option underneath.
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => {
                  event.stopPropagation();
                  requestDelete(row);
                }}
              />
            </div>
          );
        }}
        popupRender={(menu) => (
          <>
            {menu}
            <Divider className="!my-1" />
            <Button
              variant="text"
              size="md"
              className="w-full !justify-start !font-sans !font-semibold text-brand-500"
              icon={<PlusOutlined />}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => {
                setOpen(false);
                setAdding(true);
              }}
            >
              Add new dosage form
            </Button>
          </>
        )}
      />
      {adding ? (
        <AddDosageFormModal
          onClose={() => setAdding(false)}
          onCreated={(dosageForm) => {
            onChange(dosageForm.id);
            setAdding(false);
          }}
        />
      ) : null}
    </>
  );
}

type UploadedIcon = { url: string; publicId: string };

function AddDosageFormModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (dosageForm: DosageFormDto) => void;
}) {
  const [form] = Form.useForm<{ name: string }>();
  const createDosageForm = useCreateDosageForm();
  const [icon, setIcon] = useState<UploadedIcon | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [iconError, setIconError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const uploading = progress !== null;
  const saving = createDosageForm.isLoading;
  const busy = uploading || saving;

  const pickIcon = async (file: File | undefined) => {
    if (!file) return;
    setIconError(null);
    const invalid = await validateDosageFormIcon(file);
    if (invalid) {
      setIconError(invalid.message);
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setPreview(objectUrl);
    setIcon(null);
    setProgress(0);
    try {
      const { data } = await uploadDosageFormIcon(file, setProgress);
      setIcon({ url: data.url, publicId: data.publicId });
    } catch (uploadError) {
      URL.revokeObjectURL(objectUrl);
      setPreview(null);
      setIconError(
        uploadError instanceof UploadImageFailure
          ? uploadError.details.message
          : toDashboardApiError(uploadError).message,
      );
    } finally {
      setProgress(null);
    }
  };

  const removeIcon = () => {
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    setIcon(null);
    setIconError(null);
  };

  const save = async ({ name }: { name: string }) => {
    if (!icon) {
      setIconError("Upload an icon.");
      return;
    }
    setError(null);
    try {
      const created = await createDosageForm.mutateAsync({
        name: name.trim(),
        iconUrl: icon.url,
        iconPublicId: icon.publicId,
      });
      if (preview) URL.revokeObjectURL(preview);
      message.success(`${created.name} added.`);
      onCreated(created);
    } catch (saveError) {
      setError(toDashboardApiError(saveError).message);
    }
  };

  return (
    <Modal
      open
      centered
      title="Add New Dosage Form"
      maskClosable={!busy}
      closable={!busy}
      onCancel={() => {
        if (!busy) onClose();
      }}
      footer={
        <div className="flex justify-end gap-3">
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={saving}
            disabled={uploading}
            onClick={() => form.submit()}
          >
            Save
          </Button>
        </div>
      }
    >
      {error ? (
        <Alert className="!mb-4" type="error" showIcon message={error} />
      ) : null}
      <Form form={form} layout="vertical" onFinish={save} disabled={saving}>
        <Form.Item
          label="Icon"
          required
          validateStatus={iconError ? "error" : undefined}
          help={iconError ?? `PNG or JPG, at most ${ICON_MAX}x${ICON_MAX} px.`}
        >
          {preview ? (
            <div className="flex items-center gap-4">
              <div className="grid h-16 w-16 place-items-center overflow-hidden rounded-lg border border-slate-200 bg-white p-2">
                <img
                  src={icon?.url ?? preview}
                  alt="Dosage form icon"
                  className="h-full w-full object-contain"
                />
              </div>
              {uploading ? (
                <Progress className="!mb-0 flex-1" percent={progress} size="small" />
              ) : (
                <Button
                  variant="danger"
                  size="sm"
                  icon={<DeleteOutlined />}
                  disabled={saving}
                  onClick={removeIcon}
                >
                  Remove
                </Button>
              )}
            </div>
          ) : (
            <FileUploadDropzone
              accept="image/png,image/jpeg"
              disabled={saving}
              minHeight={112}
              title="Upload icon"
              hint={`PNG, JPG up to ${ICON_MAX}x${ICON_MAX} px`}
              onFilesSelected={([file]) => void pickIcon(file)}
            />
          )}
        </Form.Item>
        <Form.Item
          name="name"
          label="Name"
          rules={[
            { required: true, whitespace: true, message: "Input dosage form name" },
            { max: DOSAGE_FORM_NAME_MAX_LENGTH },
          ]}
        >
          <Input
            placeholder="e.g., Capsule"
            maxLength={DOSAGE_FORM_NAME_MAX_LENGTH}
            autoFocus
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
