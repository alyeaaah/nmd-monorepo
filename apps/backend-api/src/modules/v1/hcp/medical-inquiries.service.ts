import type {
  HcpMedicalInquiryListQuery,
  ReplyHcpMedicalInquiryRequest,
  SafetyMedicalDetailDto,
} from "@repo/shared-schema";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";
import { runInTransaction } from "../../../config/transaction";
import { medicalReplyAttachmentService } from "./medical-reply-attachments";
import type { AuthContext } from "../../../middlewares/require-auth";
import {
  medicalInclude,
  toSafetyMedicalDetailDto,
  toSafetyMedicalListItemDto,
  type SafetyMedicalDetailModel,
} from "../safety/safety.service";

type HcpUser = AuthContext["user"];

export class HcpMedicalInquiryError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * A request belongs to the signed-in HCP when it was submitted with the same
 * email address. Only a verified address counts: otherwise anyone could sign
 * up with someone else's email and read their medical questions.
 */
function ownedBy(user: HcpUser): Prisma.SafetyReportMedicalWhereInput | null {
  if (!user.emailVerifiedAt) return null;
  return { email: { equals: user.email, mode: "insensitive" } };
}

/**
 * What the HCP sees: their own data plus the conversation, without staff
 * email addresses or the internal closing note.
 */
export function toHcpMedicalInquiryDto(report: SafetyMedicalDetailModel): SafetyMedicalDetailDto {
  const dto = toSafetyMedicalDetailDto(report, "registered");
  return {
    ...dto,
    closure: null,
    conversations: dto.conversations.map((conversation) =>
      conversation.senderType === "admin" ? { ...conversation, senderEmail: null } : conversation,
    ),
  };
}

export const hcpMedicalInquiryService = {
  async findPage(user: HcpUser, query: HcpMedicalInquiryListQuery) {
    const owner = ownedBy(user);
    if (!owner) return { data: [], total: 0 };

    const where: Prisma.SafetyReportMedicalWhereInput = {
      ...owner,
      ...(query.status ? { status: query.status === "awaiting-response" ? "awaiting_response" : query.status } : {}),
      ...(query.q ? { productName: { contains: query.q, mode: "insensitive" } } : {}),
    };
    const [reports, total] = await prisma.$transaction([
      prisma.safetyReportMedical.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.safetyReportMedical.count({ where }),
    ]);
    return {
      data: reports.map((report) => toSafetyMedicalListItemDto(report, "registered")),
      total,
    };
  },

  /** Another user's request is reported as not found, never as forbidden. */
  async findOwned(user: HcpUser, id: string) {
    const owner = ownedBy(user);
    if (!owner) return null;
    return prisma.safetyReportMedical.findFirst({
      where: { id: BigInt(id), ...owner },
      include: medicalInclude,
    });
  },

  /**
   * The HCP may answer only when the representative spoke last ("responded").
   * The status check and the update are one conditional write, so two quick
   * submits cannot both get through.
   */
  async reply(user: HcpUser, report: SafetyMedicalDetailModel, payload: ReplyHcpMedicalInquiryRequest) {
    if (report.status === "closed") {
      throw new HcpMedicalInquiryError(409, "This request is closed and can no longer be answered.");
    }
    if (report.status !== "responded") {
      throw new HcpMedicalInquiryError(
        409,
        "You can reply once our medical representative has responded.",
      );
    }

    // Verified against storage before the transaction: it makes network calls,
    // and the transaction may be retried.
    const attachments = await medicalReplyAttachmentService.claim(payload.attachmentTokens);

    return runInTransaction(async (tx) => {
      const claimed = await tx.safetyReportMedical.updateMany({
        where: { id: report.id, status: "responded" },
        data: { status: "awaiting_response", updatedAt: new Date() },
      });
      if (claimed.count === 0) {
        throw new HcpMedicalInquiryError(409, "This request has changed. Please reload and try again.");
      }
      // The unique storage id makes a replayed upload token fail here and roll
      // the reply back.
      await tx.safetyReportMedicalConversation.create({
        data: {
          medicalReportId: report.id,
          senderType: "requester",
          senderName: user.name.slice(0, 255),
          senderEmail: user.email,
          message: payload.message,
          attachmentUrls: [],
          actorId: user.id,
          ...(attachments.length ? { attachments: { createMany: { data: attachments } } } : {}),
        },
      });
      return tx.safetyReportMedical.findUniqueOrThrow({
        where: { id: report.id },
        include: medicalInclude,
      });
    });
  },
};
