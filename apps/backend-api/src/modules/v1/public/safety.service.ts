import { runInTransaction } from "../../../config/transaction";
import { prisma } from "../../../config/prisma";
import type { ClaimedAttachment } from "./safety-attachments.service";
import { safetyPatientGenderSchema } from "@repo/shared-schema";
import type {
  CreateSafetyMedicalRequest,
  CreateSafetyReportRequest,
  SafetyMedicalDto,
  SafetyReportDto,
  SafetyReportStatus,
  SafetyReportType,
} from "@repo/shared-schema";

type SafetyReportModel = Awaited<
  ReturnType<typeof prisma.safetyReport.findUniqueOrThrow>
>;

type SafetyMedicalModel = Awaited<
  ReturnType<typeof prisma.safetyReportMedical.findUniqueOrThrow>
>;

function reportTypeToPrisma(type: SafetyReportType) {
  return type === "side-effect" ? "side_effect" : "quality_issue";
}

function reportTypeFromPrisma(type: string): SafetyReportType {
  return type === "side_effect" ? "side-effect" : "quality-issue";
}

function reportStatusFromPrisma(status: string): SafetyReportStatus {
  return status === "in_progress"
    ? "in-progress"
    : (status as SafetyReportStatus);
}

function medicalStatusFromPrisma(status: string) {
  return status === "awaiting_response" ? "awaiting-response" : status;
}

function nullableText(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function safetyReportId(id: bigint | number | string) {
  return String(id);
}

export function toSafetyReportDto(report: SafetyReportModel): SafetyReportDto {
  return {
    id: safetyReportId(report.id),
    type: reportTypeFromPrisma(report.type),
    status: reportStatusFromPrisma(report.status),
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

export function toSafetyMedicalDto(
  report: SafetyMedicalModel,
): SafetyMedicalDto {
  return {
    id: safetyReportId(report.id),
    status: medicalStatusFromPrisma(
      report.status,
    ) as SafetyMedicalDto["status"],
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

export const publicSafetyService = {
  async createReport(
    payload: CreateSafetyReportRequest,
    attachments: ClaimedAttachment[] = [],
  ) {
    return runInTransaction(async (tx) => {
      const report = await tx.safetyReport.create({
        data: {
          type: reportTypeToPrisma(payload.type),
          status: "new",
          reporterType: payload.reporterType ?? null,
          fullName: payload.fullName,
          email: payload.email,
          phone: nullableText(payload.phone),
          productName: payload.productName,
          batchNumber: nullableText(payload.batchNumber),
          patientInitials: nullableText(payload.patientInitials),
          patientAge: payload.patientAge ?? null,
          patientGender: payload.patientGender ?? null,
          description: payload.description,
          consent: payload.consent,
        },
      });

      await tx.safetyReportLog.create({
        data: {
          safetyReportId: report.id,
          fromStatus: null,
          toStatus: "new",
          note: "Report submitted",
        },
      });

      // The unique storage id makes a concurrent replay of the same upload
      // token fail here, rolling back the whole report.
      if (attachments.length) {
        await tx.safetyReportAttachment.createMany({
          data: attachments.map((attachment) => ({
            safetyReportId: report.id,
            ...attachment,
          })),
        });
      }

      return report;
    });
  },

  async createMedical(payload: CreateSafetyMedicalRequest) {
    return prisma.safetyReportMedical.create({
      data: {
        status: "new",
        reporterType: payload.reporterType ?? null,
        fullName: payload.fullName,
        email: payload.email,
        phone: nullableText(payload.phone),
        productName: nullableText(payload.productName),
        question: payload.question,
        consent: payload.consent,
      },
    });
  },
};
