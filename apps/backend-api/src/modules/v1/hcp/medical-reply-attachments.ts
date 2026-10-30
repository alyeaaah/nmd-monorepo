import { prisma } from "../../../config/prisma";
import {
  createPrivateAttachmentService,
  type AttachmentStore,
} from "../media/private-attachments";

export const medicalReplyAttachmentStore: AttachmentStore = {
  countAttached(publicIds) {
    return prisma.safetyReportMedicalConversationAttachment.count({
      where: { storagePublicId: { in: publicIds } },
    });
  },
  async attachedIds(publicIds) {
    const rows = await prisma.safetyReportMedicalConversationAttachment.findMany({
      where: { storagePublicId: { in: publicIds } },
      select: { storagePublicId: true },
    });
    return new Set(rows.map((row) => row.storagePublicId));
  },
};

/** Private files HCPs attach to replies on their medical information requests. */
export const medicalReplyAttachmentService = createPrivateAttachmentService({
  folder: "medical-replies",
  tokenContext: "medical-reply-attachment-upload",
  store: medicalReplyAttachmentStore,
});
