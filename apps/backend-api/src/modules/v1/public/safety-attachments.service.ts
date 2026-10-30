import { prisma } from "../../../config/prisma";
import {
  createPrivateAttachmentService,
  type AttachmentStore,
} from "../media/private-attachments";

export {
  PrivateAttachmentError as SafetyAttachmentError,
  safeAttachmentName,
  sniffAttachmentFormat,
  type ClaimedAttachment,
} from "../media/private-attachments";

/** Database lookups, kept separate so tests can stub them. */
export const attachmentStore: AttachmentStore = {
  countAttached(publicIds) {
    return prisma.safetyReportAttachment.count({
      where: { storagePublicId: { in: publicIds } },
    });
  },
  async attachedIds(publicIds) {
    const rows = await prisma.safetyReportAttachment.findMany({
      where: { storagePublicId: { in: publicIds } },
      select: { storagePublicId: true },
    });
    return new Set(rows.map((row) => row.storagePublicId));
  },
};

/** Supporting files on public safety reports (side effect, quality issue). */
export const safetyAttachmentService = createPrivateAttachmentService({
  folder: "safety-reports",
  tokenContext: "safety-attachment-upload",
  store: attachmentStore,
});

export const { signUploadToken, verifyUploadToken } = safetyAttachmentService;
