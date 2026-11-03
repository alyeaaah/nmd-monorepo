import { runInTransaction } from "../../../config/transaction";
import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../config/prisma";
import { safetyPatientGenderSchema } from "@repo/shared-schema";
import type {
  ChangeSafetyReportStatusRequest,
  SafetyAccountStatus,
  SafetyReportDetailDto,
  SafetyReportDto,
  SafetyReportListItemDto,
  SafetyReportListQuery,
  SafetyReportStatus,
  SafetyReportType,
  SafetyMedicalDto,
  SafetyMedicalDetailDto,
  SafetyMedicalListItemDto,
  SafetyMedicalListQuery,
  SafetyMedicalStatus,
  SendSafetyMedicalResponseRequest,
  CloseSafetyMedicalRequest,
  UpdateSafetyReportRequest,
  CreateSafetyReportLogCommentRequest,
} from "@repo/shared-schema";
import type { AuthContext } from "../../../middlewares/require-auth";

const reportInclude = {
  logs: {
    orderBy: { createdAt: "desc" },
    include: { comments: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } },
  },
  attachments: {
    orderBy: { id: "asc" },
  },
} satisfies Prisma.SafetyReportInclude;

export type SafetyReportModel = Prisma.SafetyReportGetPayload<{
  include: typeof reportInclude;
}>;

export type SafetyMedicalModel = Prisma.SafetyReportMedicalGetPayload<object>;

export const medicalInclude = {
  conversations: {
    orderBy: { createdAt: "asc" },
    include: { attachments: { orderBy: { id: "asc" } } },
  },
} satisfies Prisma.SafetyReportMedicalInclude;

export type SafetyMedicalDetailModel = Prisma.SafetyReportMedicalGetPayload<{
  include: typeof medicalInclude;
}>;

export class SafetyReportServiceError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function toPrismaType(type: SafetyReportType) {
  return type === "side-effect" ? "side_effect" : "quality_issue";
}

function fromPrismaType(type: string): SafetyReportType {
  return type === "side_effect" ? "side-effect" : "quality-issue";
}

function toPrismaStatus(status: SafetyReportStatus) {
  return status === "in-progress" ? "in_progress" : status;
}

function fromPrismaStatus(status: string): SafetyReportStatus {
  return status === "in_progress"
    ? "in-progress"
    : (status as SafetyReportStatus);
}

function toPrismaMedicalStatus(status: SafetyMedicalStatus) {
  return status === "awaiting-response" ? "awaiting_response" : status;
}

function fromPrismaMedicalStatus(status: string): SafetyMedicalStatus {
  return status === "awaiting_response"
    ? "awaiting-response"
    : (status as SafetyMedicalStatus);
}

function reportId(id: bigint | number | string) {
  return String(id);
}

function parseReportId(id: string) {
  try {
    return BigInt(id);
  } catch {
    throw new SafetyReportServiceError(400, "Invalid safety report id");
  }
}

function nullableText(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function normalizedEmail(value: string) {
  return value.trim().toLowerCase();
}

async function registeredEmailSet(emails: string[]) {
  const normalizedEmails = Array.from(
    new Set(emails.map(normalizedEmail).filter(Boolean)),
  );
  if (!normalizedEmails.length) return new Set<string>();

  const users = await prisma.user.findMany({
    where: {
      OR: normalizedEmails.map((email) => ({
        email: { equals: email, mode: "insensitive" as const },
      })),
    },
    select: { email: true },
  });

  return new Set(users.map((user) => normalizedEmail(user.email)));
}

function accountStatusFor(
  report: { email: string },
  registeredEmails: Set<string>,
): SafetyAccountStatus {
  return registeredEmails.has(normalizedEmail(report.email))
    ? "registered"
    : "not-registered";
}

function listWhere(
  query: SafetyReportListQuery,
): Prisma.SafetyReportWhereInput {
  const search = query.q?.trim();
  return {
    type: toPrismaType(query.type),
    ...(query.status ? { status: toPrismaStatus(query.status) } : {}),
    ...(query.createdFrom
      ? { createdAt: { gte: new Date(query.createdFrom) } }
      : {}),
    ...(search
      ? {
          OR: [
            { fullName: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
            { productName: { contains: search, mode: "insensitive" } },
            { batchNumber: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };
}

function medicalListWhere(
  query: SafetyMedicalListQuery,
): Prisma.SafetyReportMedicalWhereInput {
  const search = query.q?.trim();
  return {
    ...(query.status ? { status: toPrismaMedicalStatus(query.status) } : {}),
    ...(query.createdFrom
      ? { createdAt: { gte: new Date(query.createdFrom) } }
      : {}),
    ...(search
      ? {
          OR: [
            { fullName: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
            { productName: { contains: search, mode: "insensitive" } },
          ],
        }
      : {}),
  };
}

export function toSafetyReportDto(report: SafetyReportModel): SafetyReportDto {
  return {
    id: reportId(report.id),
    type: fromPrismaType(report.type),
    status: fromPrismaStatus(report.status),
    reporterType: report.reporterType ?? null,
    fullName: report.fullName,
    email: report.email,
    phone: report.phone ?? null,
    productName: report.productName,
    batchNumber: report.batchNumber ?? null,
    patientInitials: report.patientInitials ?? null,
    patientAge: report.patientAge ?? null,
    patientGender: safetyPatientGenderSchema.safeParse(report.patientGender).data ?? null,
    description: report.description,
    consent: report.consent,
    createdAt: report.createdAt.toISOString(),
    updatedAt: report.updatedAt.toISOString(),
  };
}

export function toSafetyReportListItemDto(
  report: SafetyReportModel,
  accountStatus: SafetyAccountStatus = "not-registered",
): SafetyReportListItemDto {
  const dto = toSafetyReportDto(report);
  return {
    id: dto.id,
    type: dto.type,
    status: dto.status,
    reporterType: dto.reporterType,
    fullName: dto.fullName,
    email: dto.email,
    productName: dto.productName,
    batchNumber: dto.batchNumber,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
    accountStatus,
  };
}

/**
 * `includeComments` must only be true for callers who can update the report
 * type: comments are an internal discussion for people handling the report.
 */
export function toSafetyReportDetailDto(
  report: SafetyReportModel,
  options: { includeComments: boolean },
): SafetyReportDetailDto {
  return {
    ...toSafetyReportDto(report),
    logs: report.logs.map((log) => ({
      id: reportId(log.id),
      fromStatus: log.fromStatus ? fromPrismaStatus(log.fromStatus) : null,
      toStatus: fromPrismaStatus(log.toStatus),
      note: log.note ?? null,
      actorName: log.actorName ?? null,
      createdAt: log.createdAt.toISOString(),
      comments: options.includeComments
        ? log.comments.map((comment) => ({
            id: reportId(comment.id),
            body: comment.body,
            authorId: comment.authorId ?? null,
            authorName: comment.authorName ?? null,
            createdAt: comment.createdAt.toISOString(),
          }))
        : [],
    })),
    attachments: report.attachments.map((attachment) => ({
      id: reportId(attachment.id),
      fileName: attachment.fileName,
      format: attachment.format,
      bytes: attachment.bytes,
      createdAt: attachment.createdAt.toISOString(),
    })),
  };
}

export function toSafetyMedicalDto(
  report: SafetyMedicalModel,
): SafetyMedicalDto {
  return {
    id: reportId(report.id),
    status: fromPrismaMedicalStatus(report.status),
    reporterType: report.reporterType ?? null,
    fullName: report.fullName,
    email: report.email,
    phone: report.phone ?? null,
    productName: report.productName ?? null,
    question: report.question,
    consent: report.consent,
    createdAt: report.createdAt.toISOString(),
    updatedAt: report.updatedAt.toISOString(),
  };
}

export function toSafetyMedicalListItemDto(
  report: SafetyMedicalModel,
  accountStatus: SafetyAccountStatus = "not-registered",
): SafetyMedicalListItemDto {
  const dto = toSafetyMedicalDto(report);
  return {
    id: dto.id,
    status: dto.status,
    reporterType: dto.reporterType,
    fullName: dto.fullName,
    email: dto.email,
    productName: dto.productName,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
    accountStatus,
  };
}

function conversationAttachmentUrls(value: Prisma.JsonValue) {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

export function toSafetyMedicalDetailDto(
  report: SafetyMedicalDetailModel,
  accountStatus: SafetyAccountStatus = "not-registered",
): SafetyMedicalDetailDto {
  return {
    ...toSafetyMedicalDto(report),
    closure:
      report.status === "closed" && report.closeNote && report.closedAt
        ? {
            note: report.closeNote,
            closedAt: report.closedAt.toISOString(),
            closedByName: report.closedByName ?? null,
          }
        : null,
    conversations: report.conversations.map((conversation) => ({
      id: reportId(conversation.id),
      senderType:
        conversation.senderType === "requester" ? "requester" : "admin",
      senderName: conversation.senderName,
      senderEmail: conversation.senderEmail ?? null,
      message: conversation.message,
      attachmentUrls: conversationAttachmentUrls(conversation.attachmentUrls),
      attachments: conversation.attachments.map((attachment) => ({
        id: reportId(attachment.id),
        fileName: attachment.fileName,
        format: attachment.format,
        bytes: attachment.bytes,
        createdAt: attachment.createdAt.toISOString(),
      })),
      createdAt: conversation.createdAt.toISOString(),
    })),
    accountStatus,
  };
}

export async function accountStatusForMedical(
  report: SafetyMedicalDetailModel,
): Promise<SafetyAccountStatus> {
  const registeredEmails = await registeredEmailSet([report.email]);
  return accountStatusFor(report, registeredEmails);
}

async function reloadReport(
  id: bigint,
  tx: Prisma.TransactionClient | typeof prisma = prisma,
) {
  return tx.safetyReport.findUniqueOrThrow({
    where: { id },
    include: reportInclude,
  });
}

function actorFields(authContext?: AuthContext) {
  return {
    actorId: authContext?.user.id ?? null,
    actorName: authContext?.user.name ?? null,
  };
}

async function reloadMedicalReport(
  id: bigint,
  tx: Prisma.TransactionClient | typeof prisma = prisma,
) {
  return tx.safetyReportMedical.findUniqueOrThrow({
    where: { id },
    include: medicalInclude,
  });
}

/** Closed side-effect / quality reports are view only (TC-SIDEFX-04). */
function assertReportOpen(existing: SafetyReportModel) {
  if (existing.status === "closed") {
    throw new SafetyReportServiceError(409, "Closed reports are view only.");
  }
}

export const safetyReportService = {
  async findPage(query: SafetyReportListQuery) {
    const where = listWhere(query);
    const orderBy = {
      [query.sortBy]: query.sortOrder,
    } satisfies Prisma.SafetyReportOrderByWithRelationInput;
    const skip = (query.page - 1) * query.pageSize;

    const [reports, total] = await prisma.$transaction([
      prisma.safetyReport.findMany({
        where,
        include: reportInclude,
        orderBy,
        skip,
        take: query.pageSize,
      }),
      prisma.safetyReport.count({ where }),
    ]);

    const registeredEmails = await registeredEmailSet(
      reports.map((report) => report.email),
    );
    const listItems = reports.map((report) =>
      toSafetyReportListItemDto(
        report,
        accountStatusFor(report, registeredEmails),
      ),
    );

    return { reports, listItems, total };
  },

  async findById(id: string) {
    return prisma.safetyReport.findUnique({
      where: { id: parseReportId(id) },
      include: reportInclude,
    });
  },

  async update(
    existing: SafetyReportModel,
    payload: UpdateSafetyReportRequest,
    authContext?: AuthContext,
  ) {
    // Pharmacovigilance integrity: a closed report is a final record.
    assertReportOpen(existing);

    return runInTransaction(async (tx) => {
      await tx.safetyReport.update({
        where: { id: existing.id },
        data: {
          ...(payload.reporterType !== undefined
            ? { reporterType: nullableText(payload.reporterType) }
            : {}),
          ...(payload.fullName !== undefined
            ? { fullName: payload.fullName }
            : {}),
          ...(payload.email !== undefined ? { email: payload.email } : {}),
          ...(payload.phone !== undefined
            ? { phone: nullableText(payload.phone) }
            : {}),
          ...(payload.productName !== undefined
            ? { productName: payload.productName }
            : {}),
          ...(payload.batchNumber !== undefined
            ? { batchNumber: nullableText(payload.batchNumber) }
            : {}),
          ...(payload.patientInitials !== undefined
            ? { patientInitials: nullableText(payload.patientInitials) }
            : {}),
          ...(payload.patientAge !== undefined
            ? { patientAge: payload.patientAge }
            : {}),
          ...(payload.patientGender !== undefined
            ? { patientGender: payload.patientGender }
            : {}),
          ...(payload.description !== undefined
            ? { description: payload.description }
            : {}),
          updatedAt: new Date(),
        },
      });

      if (nullableText(payload.adminNote)) {
        await tx.safetyReportLog.create({
          data: {
            safetyReportId: existing.id,
            fromStatus: existing.status,
            toStatus: existing.status,
            note: nullableText(payload.adminNote),
            ...actorFields(authContext),
          },
        });
      }

      return reloadReport(existing.id, tx);
    });
  },

  /**
   * Adds a comment under a status change. The "report submitted" entry has
   * no previous status and takes no comments. Closed reports still accept
   * them: closing is itself a status change people may need to discuss.
   */
  async addLogComment(
    existing: SafetyReportModel,
    logIdValue: string,
    payload: CreateSafetyReportLogCommentRequest,
    authContext?: AuthContext,
  ) {
    const log = existing.logs.find((item) => reportId(item.id) === logIdValue);
    if (!log) {
      throw new SafetyReportServiceError(404, "Status history entry not found");
    }
    if (!log.fromStatus) {
      throw new SafetyReportServiceError(
        400,
        "Comments are only available on status changes",
      );
    }

    await prisma.safetyReportLogComment.create({
      data: {
        logId: log.id,
        body: payload.body.trim(),
        authorId: authContext?.user.id ?? null,
        authorName: authContext?.user.name ?? null,
      },
    });
    return reloadReport(existing.id);
  },

  async changeStatus(
    existing: SafetyReportModel,
    payload: ChangeSafetyReportStatusRequest,
    authContext?: AuthContext,
  ) {
    assertReportOpen(existing);
    const nextStatus = toPrismaStatus(payload.status);

    return runInTransaction(async (tx) => {
      await tx.safetyReport.update({
        where: { id: existing.id },
        data: {
          status: nextStatus,
          updatedAt: new Date(),
        },
      });

      await tx.safetyReportLog.create({
        data: {
          safetyReportId: existing.id,
          fromStatus: existing.status,
          toStatus: nextStatus,
          note: nullableText(payload.note),
          ...actorFields(authContext),
        },
      });

      return reloadReport(existing.id, tx);
    });
  },
};

export const safetyMedicalService = {
  async findPage(query: SafetyMedicalListQuery) {
    const where = medicalListWhere(query);
    const orderBy = {
      [query.sortBy]: query.sortOrder,
    } satisfies Prisma.SafetyReportMedicalOrderByWithRelationInput;
    const skip = (query.page - 1) * query.pageSize;

    const [reports, total] = await prisma.$transaction([
      prisma.safetyReportMedical.findMany({
        where,
        orderBy,
        skip,
        take: query.pageSize,
      }),
      prisma.safetyReportMedical.count({ where }),
    ]);

    const registeredEmails = await registeredEmailSet(
      reports.map((report) => report.email),
    );
    const listItems = reports.map((report) =>
      toSafetyMedicalListItemDto(
        report,
        accountStatusFor(report, registeredEmails),
      ),
    );

    return { reports, listItems, total };
  },

  async findById(id: string) {
    return prisma.safetyReportMedical.findUnique({
      where: { id: parseReportId(id) },
      include: medicalInclude,
    });
  },

  async respond(
    existing: SafetyMedicalDetailModel,
    payload: SendSafetyMedicalResponseRequest,
    authContext?: AuthContext,
  ) {
    if (existing.status === "closed") {
      throw new SafetyReportServiceError(409, "This ticket is closed.");
    }
    return runInTransaction(async (tx) => {
      await tx.safetyReportMedicalConversation.create({
        data: {
          medicalReportId: existing.id,
          senderType: "admin",
          senderName: authContext?.user.name ?? "Medical Representative",
          senderEmail: authContext?.user.email ?? null,
          message: payload.message,
          attachmentUrls: payload.attachmentUrls,
          actorId: authContext?.user.id ?? null,
        },
      });

      await tx.safetyReportMedical.update({
        where: { id: existing.id },
        data: {
          // An admin reply means Dexa has answered; "awaiting_response" is for
          // when the ball is back in the admin's court (TC-CRMI-02, TC-RMI-04).
          status: "responded",
          updatedAt: new Date(),
        },
      });

      return reloadMedicalReport(existing.id, tx);
    });
  },

  async close(
    existing: SafetyMedicalDetailModel,
    payload: CloseSafetyMedicalRequest,
    authContext?: AuthContext,
  ) {
    if (existing.status === "closed") {
      throw new SafetyReportServiceError(409, "This ticket is already closed.");
    }
    return runInTransaction(async (tx) => {
      await tx.safetyReportMedical.update({
        where: { id: existing.id },
        data: {
          status: "closed",
          closeNote: payload.note,
          closedAt: new Date(),
          closedById: authContext?.user.id ?? null,
          closedByName: authContext?.user.name ?? null,
          updatedAt: new Date(),
        },
      });
      return reloadMedicalReport(existing.id, tx);
    });
  },

};
