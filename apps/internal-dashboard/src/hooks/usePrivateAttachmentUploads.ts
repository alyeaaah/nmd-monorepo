import { useCallback, useState } from "react";
import {
  SAFETY_ATTACHMENT_EXTENSIONS,
  SAFETY_ATTACHMENT_MAX_BYTES,
  SAFETY_ATTACHMENT_MAX_FILES,
  type SafetyUploadDto,
} from "@repo/shared-schema";
import { toDashboardApiError } from "./roles/apiError";

export type PrivateUploadItem = {
  id: string;
  file: File;
  status: "uploading" | "done" | "error";
  progress: number;
  uploadToken?: string;
  error?: string;
};

export const PRIVATE_ATTACHMENT_ACCEPT =
  ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";

function fileProblem(file: File) {
  const extension = file.name.toLowerCase().split(".").pop() ?? "";
  if (
    !(SAFETY_ATTACHMENT_EXTENSIONS as readonly string[]).includes(extension)
  ) {
    return "Only PDF, JPG, JPEG and PNG files are allowed.";
  }
  if (file.size === 0) return "This file is empty.";
  if (file.size > SAFETY_ATTACHMENT_MAX_BYTES)
    return "Each file must be 5MB or smaller.";
  return null;
}

/** Browser -> storage upload with progress. No cookies: storage is another origin. */
function uploadToStorage(
  slot: SafetyUploadDto,
  file: File,
  onProgress: (percent: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const body = new FormData();
    for (const [key, value] of Object.entries(slot.fields))
      body.append(key, value);
    body.append("file", file);

    const request = new XMLHttpRequest();
    request.open("POST", slot.uploadUrl);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable)
        onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onload = () =>
      request.status >= 200 && request.status < 300
        ? resolve()
        : reject(new Error("Upload failed. Please try again."));
    request.onerror = () =>
      reject(new Error("Upload failed. Please check your connection."));
    request.send(body);
  });
}

/**
 * Private attachments (PDF/JPG/PNG, 5MB each, up to 3): each file asks the
 * API for a signed slot, uploads straight to storage, and keeps the returned
 * token. Submit `tokens` with the record; the API re-checks every file.
 */
export function usePrivateAttachmentUploads(
  requestSlot: (file: File) => Promise<SafetyUploadDto>,
) {
  const [items, setItems] = useState<PrivateUploadItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const update = useCallback(
    (id: string, patch: Partial<PrivateUploadItem>) => {
      setItems((current) =>
        current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      );
    },
    [],
  );

  const start = useCallback(
    async (item: PrivateUploadItem) => {
      try {
        const slot = await requestSlot(item.file);
        await uploadToStorage(slot, item.file, (progress) =>
          update(item.id, { progress }),
        );
        update(item.id, {
          status: "done",
          progress: 100,
          uploadToken: slot.uploadToken,
        });
      } catch (err) {
        const message =
          err instanceof Error && err.message.startsWith("Upload failed")
            ? err.message
            : (toDashboardApiError(err).message ??
              "Upload failed. Please try again.");
        update(item.id, { status: "error", error: message });
      }
    },
    [requestSlot, update],
  );

  const add = useCallback(
    (files: FileList | File[] | null) => {
      if (!files?.length) return;
      setError(null);
      const active = items.filter((item) => item.status !== "error").length;
      const room = SAFETY_ATTACHMENT_MAX_FILES - active;
      const picked = Array.from(files);
      if (picked.length > room) {
        setError(`You can attach up to ${SAFETY_ATTACHMENT_MAX_FILES} files.`);
      }

      const accepted: PrivateUploadItem[] = [];
      for (const file of picked.slice(0, Math.max(0, room))) {
        const problem = fileProblem(file);
        if (problem) {
          setError(`${file.name}: ${problem}`);
          continue;
        }
        accepted.push({
          id: crypto.randomUUID(),
          file,
          status: "uploading",
          progress: 0,
        });
      }
      setItems((current) => [...current, ...accepted]);
      accepted.forEach((item) => void start(item));
    },
    [items, start],
  );

  // A removed upload is never submitted; the API's daily cleanup deletes it.
  const remove = useCallback((id: string) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const reset = useCallback(() => {
    setItems([]);
    setError(null);
  }, []);

  return {
    items,
    error,
    add,
    remove,
    reset,
    uploading: items.some((item) => item.status === "uploading"),
    full:
      items.filter((item) => item.status !== "error").length >=
      SAFETY_ATTACHMENT_MAX_FILES,
    tokens: items.flatMap((item) =>
      item.status === "done" && item.uploadToken ? [item.uploadToken] : [],
    ),
  };
}
