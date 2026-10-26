export type ConfirmIntent =
  | "delete"
  | "save"
  | "submit"
  | "send"
  | "approve"
  | "reject"
  | "discard"
  | "warning"
  | "default";

export type ConfirmIntentPreset = {
  title: string;
  description: string;
  confirmText: string;
  /** Destructive action (also exposed to assistive tech in the dialog). */
  danger: boolean;
};

/** Default copy per kind of confirmation; every field is overridable per call. */
export const confirmIntentPresets: Record<ConfirmIntent, ConfirmIntentPreset> = {
  delete: {
    title: "Confirmation Delete?",
    description: "Are you sure you want to delete this item?",
    confirmText: "Yes, Delete",
    danger: true,
  },
  save: {
    title: "Confirmation Save?",
    description: "Are you sure you want to save these changes?",
    confirmText: "Yes, Save",
    danger: false,
  },
  submit: {
    title: "Confirmation Submit?",
    description: "Are you sure you want to submit?",
    confirmText: "Yes, Submit",
    danger: false,
  },
  send: {
    title: "Confirm Send",
    description:
      "Are you sure you want to send this message? Sent messages cannot be undone.",
    confirmText: "Yes, Sure",
    danger: false,
  },
  approve: {
    title: "Confirmation Approve?",
    description: "Are you sure you want to approve this request?",
    confirmText: "Yes, Approve",
    danger: false,
  },
  reject: {
    title: "Confirmation Reject?",
    description: "Are you sure you want to reject this request?",
    confirmText: "Yes, Reject",
    danger: true,
  },
  discard: {
    title: "Discard Changes?",
    description: "Your unsaved changes will be lost. Are you sure?",
    confirmText: "Yes, Discard",
    danger: true,
  },
  warning: {
    title: "Are you sure?",
    description: "Please confirm to continue.",
    confirmText: "Yes, Continue",
    danger: false,
  },
  default: {
    title: "Confirmation",
    description: "Are you sure you want to continue?",
    confirmText: "Yes, Confirm",
    danger: false,
  },
};
