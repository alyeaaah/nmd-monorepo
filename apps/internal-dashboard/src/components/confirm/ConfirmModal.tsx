import { CloseOutlined } from "@ant-design/icons";
import { Button } from "@repo/ui/button";
import { Input, Modal } from "antd";
import { useEffect, useId, useState, type ReactNode } from "react";
import { toDashboardApiError } from "../../hooks/roles/apiError";
import { confirmIntentPresets, type ConfirmIntent } from "./confirmIntents";

export type ConfirmReasonOptions = {
  label?: string;
  placeholder?: string;
  /** Default true. */
  required?: boolean;
  maxLength?: number;
  initialValue?: string;
};

export type ConfirmOptions = {
  /** Picks default title, copy, icon and button colour. Default "default". */
  intent?: ConfirmIntent;
  title?: ReactNode;
  description?: ReactNode;
  confirmText?: string;
  cancelText?: string;
  /** Use cancel for irreversible decisions that must not be preselected. */
  initialFocus?: "confirm" | "cancel";
  /** Override the intent's colour (true = red confirm button). */
  danger?: boolean;
  /**
   * Ask for a reason (reject, remove, close...). The text is passed to
   * onConfirm and returned by useConfirm().
   */
  reason?: boolean | ConfirmReasonOptions;
  /**
   * Runs while the modal shows a loading state. Throw to keep the modal open
   * and show the error inline (the user can retry or cancel).
   */
  onConfirm?: (reason: string) => unknown | Promise<unknown>;
};

export type ConfirmModalProps = ConfirmOptions & {
  open: boolean;
  onCancel: () => void;
  /** Called after onConfirm resolved. */
  onConfirmed?: (reason: string) => void;
  /** External loading (when the parent runs the action itself). */
  loading?: boolean;
};

function reasonOptions(
  reason: ConfirmOptions["reason"],
): ConfirmReasonOptions | null {
  if (!reason) return null;
  return reason === true ? {} : reason;
}

/**
 * One confirmation dialog for every simple "are you sure?" in the dashboard:
 * delete, save, submit, send, approve, reject (with reason), discard...
 *
 * Declarative use:
 *   <ConfirmModal open={open} intent="delete" title="Delete sample item?"
 *     onConfirm={() => remove.mutateAsync()} onCancel={() => setOpen(false)}
 *     onConfirmed={() => setOpen(false)} />
 *
 * Imperative use (preferred): `const confirm = useConfirm();` — see ConfirmProvider.
 */
export function ConfirmModal({
  open,
  intent = "default",
  title,
  description,
  confirmText,
  cancelText = "Cancel",
  initialFocus = "confirm",
  danger,
  reason,
  onConfirm,
  onConfirmed,
  onCancel,
  loading: externalLoading = false,
}: ConfirmModalProps) {
  const preset = confirmIntentPresets[intent];
  const reasonConfig = reasonOptions(reason);
  const reasonRequired = reasonConfig ? reasonConfig.required !== false : false;
  const [reasonText, setReasonText] = useState(
    reasonConfig?.initialValue ?? "",
  );
  const [reasonTouched, setReasonTouched] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const titleId = useId();
  const descriptionId = useId();
  const reasonId = useId();

  // Fresh state every time the dialog opens.
  useEffect(() => {
    if (!open) return;
    setReasonText(reasonConfig?.initialValue ?? "");
    setReasonTouched(false);
    setError(null);
    setRunning(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const loading = running || externalLoading;
  const reasonMissing = reasonRequired && reasonText.trim().length === 0;

  const handleConfirm = async () => {
    if (reasonMissing) {
      setReasonTouched(true);
      return;
    }
    const value = reasonText.trim();
    setError(null);
    setRunning(true);
    try {
      await onConfirm?.(value);
      setRunning(false);
      onConfirmed?.(value);
    } catch (err) {
      setRunning(false);
      setError(toDashboardApiError(err).message);
    }
  };

  const isDanger = danger ?? preset.danger;

  return (
    <Modal
      open={open}
      onCancel={loading ? undefined : onCancel}
      maskClosable={!loading}
      keyboard={!loading}
      centered
      width={400}
      destroyOnHidden
      closable={false}
      footer={null}
      title={null}
      // The dialog draws its own header / body / footer (design: header band,
      // divided sections, pill buttons right-aligned).
      styles={{
        content: { padding: 0, overflow: "hidden", borderRadius: 12 },
        body: { padding: 0 },
      }}
      modalRender={(node) => (
        <div
          role="alertdialog"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
        >
          {node}
        </div>
      )}
    >
      <div className="flex items-center justify-between gap-3 bg-[#e6eef8] px-5 py-4">
        <h3
          id={titleId}
          className="m-0 font-display text-[15px] font-semibold leading-snug text-[#0d1b2f]"
        >
          {title ?? preset.title}
        </h3>
        <Button
          variant="text"
          size="sm"
          shape="circle"
          type="button"
          aria-label="Close"
          disabled={loading}
          onClick={onCancel}
          className="h-7 w-7 border-0 text-body-sm text-navy-900 disabled:opacity-40"
        >
          <CloseOutlined />
        </Button>
      </div>

      <div className="border-y border-[#e5e9f0] px-5 py-4">
        <div
          id={descriptionId}
          className="text-[13px] leading-relaxed text-[#6b7a8c]"
        >
          {description ?? preset.description}
        </div>
        {reasonConfig ? (
          <div className="mt-4">
            <label
              htmlFor={reasonId}
              className="mb-1 block text-[13px] font-medium text-[#0d1b2f]"
            >
              {reasonConfig.label ?? "Reason"}
              {reasonRequired ? (
                <span className="text-[#b82a24]"> *</span>
              ) : null}
            </label>
            <Input.TextArea
              id={reasonId}
              autoFocus
              rows={3}
              value={reasonText}
              placeholder={reasonConfig.placeholder}
              maxLength={reasonConfig.maxLength ?? 1000}
              showCount
              status={reasonTouched && reasonMissing ? "error" : undefined}
              disabled={loading}
              onChange={(event) => setReasonText(event.target.value)}
              onBlur={() => setReasonTouched(true)}
            />
            {reasonTouched && reasonMissing ? (
              <div role="alert" className="mt-1 text-[12px] text-[#b82a24]">
                Please enter a reason.
              </div>
            ) : null}
          </div>
        ) : null}
        {error ? (
          <div
            role="alert"
            className="mt-3 rounded-md bg-[#fdecea] px-3 py-2 text-[12px] text-[#b82a24]"
          >
            {error}
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap justify-end gap-2.5 px-5 py-3.5">
        <Button
          variant="outline"
          size="sm"
          shape="round"
          type="button"
          onClick={onCancel}
          autoFocus={!reasonConfig && initialFocus === "cancel"}
          disabled={loading}
          className="h-8 min-w-[92px] border-brand-500 px-5 font-sans text-caption text-brand-500 hover:border-brand-600 hover:bg-brand-50 hover:text-brand-600"
        >
          {cancelText}
        </Button>
        <Button
          variant="primary"
          size="sm"
          shape="round"
          type="button"
          autoFocus={!reasonConfig && initialFocus === "confirm"}
          aria-busy={loading}
          loading={loading}
          data-danger={isDanger || undefined}
          disabled={loading || (reasonTouched && reasonMissing)}
          onClick={() => void handleConfirm()}
          className="h-8 min-w-[92px] gap-2 px-5 font-sans text-caption disabled:opacity-60"
        >
          {confirmText ?? preset.confirmText}
        </Button>
      </div>
    </Modal>
  );
}
