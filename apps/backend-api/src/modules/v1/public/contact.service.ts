import { prisma } from "../../../config/prisma";
import type {
  ContactSubmissionDto,
  CreateContactSubmissionRequest,
} from "@repo/shared-schema";

type ContactSubmissionModel = Awaited<
  ReturnType<typeof prisma.contactSubmission.findUniqueOrThrow>
>;

function nullableText(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function contactSubmissionId(id: bigint | number | string) {
  return String(id);
}

export function toContactSubmissionDto(
  submission: ContactSubmissionModel,
): ContactSubmissionDto {
  return {
    id: contactSubmissionId(submission.id),
    fullName: submission.fullName,
    organization: submission.organization ?? null,
    topic: submission.topic,
    email: submission.email,
    message: submission.message,
    articleUrl: submission.articleUrl,
    createdAt: submission.createdAt.toISOString(),
    updatedAt: submission.updatedAt.toISOString(),
  };
}

export const publicContactService = {
  async create(payload: CreateContactSubmissionRequest) {
    const submission = await prisma.contactSubmission.create({
      data: {
        fullName: payload.fullName,
        organization: nullableText(payload.organization),
        topic: payload.topic,
        email: payload.email,
        message: payload.message,
        articleUrl: nullableText(payload.articleUrl),
      },
    });

    return submission;
  },
};
